/* Timetable Office — online library, public viewing and admin editing.

   • Anyone can open the portal and read the published timetable. No sign-in.
   • An administrator signs in (username + password, or the school's Google account)
     to change it. Changes save online by themselves and are written to the change history.
   • Every timetable is a card. A new timetable is made in its own card and takes over
     from the date it is put in use; the earlier one stays complete.

   The timetable data itself (window.S) is owned by the portal script in index.html.
   This module never changes its shape. */
import { describeChanges } from "./change-summary.js";
import { firebaseConfigured, createFirebaseBackend } from "./backend-firebase.js";
import { createDemoBackend } from "./backend-demo.js";
import * as ui from "./portal-ui.js";

const params = new URLSearchParams(location.search);
const demoParam = params.get("demo");
const useDemo = !firebaseConfigured || (import.meta.env.DEV && demoParam !== null);
const platform = window.PortalPlatform || {};
const CLOUD_VIEWS = ["home", "cloud", "history", "access"];
const BURST_GAP = 10 * 60 * 1000;      // edits closer together than this share one history entry
const BURST_LENGTH = 40 * 60 * 1000;   // …but an entry never stays open longer than this

let backend = null;
const P = {
  user: null, role: "viewer", roleKey: "", authKnown: false,
  config: null, configKnown: false, access: null,
  library: [], libraryKnown: false, cache: {},
  activeId: null, activeName: "", baseVersion: 0, lastSaved: null, pick: null,
  busy: false, error: "", loadState: "loading", loadMessage: "",
  remoteUpdate: null, syncConflict: false, burst: null, preview: null,
  pendingFingerprint: "", pendingSince: 0, savedAt: null,
  history: { forId: null, items: [], cursorRaw: null, cursor: false, loading: false, error: "", filter: "all" },
  login: { busy: false, error: "", name: "" },
  stopActive: null, stopLibrary: null,
};

/* ------------------------------------------------------------ small helpers */
const esc = ui.esc;
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function pad(n) { return String(n).padStart(2, "0"); }
function todayIso() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function dayBefore(iso) { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function isoFromWef(text) {
  const value = String(text || "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (m) return value;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(value);
  return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : "";
}
function wefFromIso(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; }
function toast(message) { window.toast?.(message); }
function isAdmin() { return P.role === "admin" || P.role === "owner"; }
function canEdit() { return isAdmin() && !!P.activeId && !P.preview && P.loadState === "ready"; }
/* Who made a change. Names go only into the change history, which administrators alone can read;
   the records everybody can read (the published timetable and portal/config) carry no names. */
function who() { return P.user ? { uid: P.user.uid, name: P.user.name || P.user.login || "Administrator" } : null; }
function libraryUid() { return P.config?.libraryUid || backend?.libraryUid || null; }

function friendlyError(error) {
  const code = error?.code || "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "Sign-in was cancelled.";
  if (code === "auth/popup-blocked") return "Your browser blocked the sign-in window. Allow pop-ups and try again.";
  if (code === "auth/unauthorized-domain") return "This website address is not allowed to sign in yet. Add it under Firebase Authentication → Authorized domains.";
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email", "auth/invalid-login-credentials"].includes(code)) return "Wrong username or password.";
  if (code === "auth/too-many-requests") return "Too many attempts. Wait a few minutes and try again.";
  if (code === "auth/operation-not-allowed") return "Username and password sign-in is not switched on for this portal yet. Use the school’s Google account for now.";
  if (code === "auth/weak-password") return "Choose a longer password (at least 8 characters).";
  if (code === "auth/requires-recent-login") return "Please sign out, sign in again and retry.";
  if (code === "auth/network-request-failed" || code === "unavailable") return "No connection to the server. Check the internet and try again.";
  if (code === "permission-denied") return "You do not have permission to do that. Sign in as an administrator.";
  return error?.message || "That could not be completed. Please try again.";
}

/* ------------------------------------------------------ timetable state care */
function currentState() {
  if (!window.S || !Array.isArray(window.S.classes) || !Array.isArray(window.S.teachers)) throw new Error("The timetable is not ready yet.");
  return clone(window.S);
}
function normalizeState(value) {
  const state = clone(value);
  state.meta ||= {}; state.tt ||= {}; state.locks ||= {}; state.planLocks ||= {};
  state.leave ||= {}; state.cover ||= {}; state.coverExcluded ||= {};
  state.rules ||= { maxConsecutive: 0, defaultMax: 8 };
  state.rules.maxConsecutive = 0;
  if (!state.plan && typeof window.planFrom === "function") state.plan = window.planFrom(state);
  if (typeof window.ensureCatalogSync === "function") window.ensureCatalogSync(state);
  if (typeof window.ensureTeacherOrder === "function") window.ensureTeacherOrder(state);
  if (typeof window.ensureClassOrder === "function") window.ensureClassOrder(state);
  if (typeof window.ensureCoverCredits === "function") window.ensureCoverCredits(state);
  return state;
}
function defaultName(state = window.S || {}) {
  const school = state.meta?.school || "School timetable";
  return `${school}${state.meta?.wef ? ` — ${state.meta.wef}` : ""}`;
}
function cleanName(value) {
  const name = String(value || "").trim().replace(/\s+/g, " ");
  if (!name) throw new Error("Please enter a name for this timetable.");
  return name.slice(0, 100);
}

/* ------------------------------------------------------------------- cards */
function cardsMap() { return P.config?.cards || {}; }
function publicCards() { return Object.keys(cardsMap()).filter((id) => cardsMap()[id]?.public).map((id) => ({ id, ...cardsMap()[id] })); }
function byStart(a, b) { return String(a.startsOn || "").localeCompare(String(b.startsOn || "")) || Number(a.publishedAt || 0) - Number(b.publishedAt || 0); }
function inUseId() {
  const today = todayIso();
  const cards = publicCards();
  const started = cards.filter((c) => !c.startsOn || c.startsOn <= today).sort(byStart);
  if (started.length) return started[started.length - 1].id;
  return cards.sort(byStart)[0]?.id || "";
}
function statusOf(id) {
  const card = cardsMap()[id];
  if (!card || !card.public) return "private";
  if (id === inUseId()) return "inuse";
  return card.startsOn && card.startsOn > todayIso() ? "upcoming" : "earlier";
}
function periodLabel(id) {
  const card = cardsMap()[id];
  if (!card || !card.public) return "";
  const status = statusOf(id);
  if (status === "upcoming") return `starts ${ui.niceDate(card.startsOn)}`;
  const later = publicCards().filter((c) => c.id !== id && String(c.startsOn || "") > String(card.startsOn || "")).sort(byStart)[0];
  const until = later ? ui.niceDate(dayBefore(later.startsOn)) : "";
  if (status === "inuse") return card.startsOn ? `since ${ui.niceDate(card.startsOn)}${until ? ` · until ${until}` : ""}` : "";
  return card.startsOn ? `${ui.niceDate(card.startsOn)}${until ? ` – ${until}` : ""}` : "";
}
function cardFromRecord(record) {
  return {
    id: record.id, name: record.name || "Untitled timetable", wef: record.effectiveFrom || "",
    status: statusOf(record.id), periodLabel: periodLabel(record.id), isOpen: record.id === P.activeId,
    startsOn: cardsMap()[record.id]?.startsOn || "", updatedAt: record.updatedAt || null,
    updatedBy: record.updatedBy?.name || "", lastChange: record.lastChange || "", versionCount: Number(record.versionCount || 1),
    counts: record.state ? { classes: (record.state.classes || []).length, teachers: (record.state.teachers || []).length } : null,
  };
}
function cardList() {
  let cards;
  if (isAdmin() && P.libraryKnown) cards = P.library.map(cardFromRecord);
  else cards = publicCards().map((card) => (P.cache[card.id]
    ? { ...cardFromRecord(P.cache[card.id]), name: P.cache[card.id].name || card.name }
    : { id: card.id, name: card.name || "Timetable", wef: card.wef || "", status: statusOf(card.id), periodLabel: periodLabel(card.id), isOpen: card.id === P.activeId, startsOn: card.startsOn || "", updatedAt: null, counts: null }));
  const rank = { inuse: 0, upcoming: 1, private: 2, earlier: 3 };
  const time = (c) => (ui.toDate(c.updatedAt)?.getTime() || 0);
  return cards.sort((a, b) => rank[a.status] - rank[b.status]
    || (a.status === "upcoming" ? String(a.startsOn).localeCompare(String(b.startsOn)) : 0)
    || (a.status === "earlier" ? String(b.startsOn).localeCompare(String(a.startsOn)) : 0)
    || time(b) - time(a));
}
function activeCard() {
  if (!P.activeId) return null;
  return cardList().find((c) => c.id === P.activeId) || { id: P.activeId, name: P.activeName, status: statusOf(P.activeId), periodLabel: periodLabel(P.activeId), isOpen: true };
}
function initialConfig(uid, records) {
  const first = records[0];
  const cards = {};
  if (first) {
    const from = isoFromWef(first.effectiveFrom);
    cards[first.id] = { public: true, startsOn: from && from <= todayIso() ? from : todayIso(), name: first.name || "", wef: first.effectiveFrom || "", publishedAt: Date.now() };
  }
  return { schema: 1, libraryUid: uid, school: first?.school || "", cards, publicIds: Object.keys(cards) };
}
async function changeConfig(change) {
  return backend.saveConfig((current) => {
    const next = clone(current || { schema: 1, libraryUid: libraryUid(), school: window.S?.meta?.school || "", cards: {}, publicIds: [] });
    delete next.updatedAt; delete next.updatedBy;
    next.cards ||= {};
    change(next);
    next.publicIds = Object.keys(next.cards).filter((id) => next.cards[id]?.public);
    return next;
  }, null);
}

/* ----------------------------------------------------------- status & chrome */
function statusInfo() {
  if (P.loadState === "loading") return { kind: "busy", text: "Opening…" };
  if (P.preview) return { kind: "warn", text: "Earlier version" };
  if (!isAdmin()) return navigator.onLine === false ? { kind: "warn", text: "Offline" } : { kind: "live", text: useDemo ? "Practice copy" : "Live" };
  if (P.syncConflict) return { kind: "bad", text: "Needs attention" };
  if (P.busy) return { kind: "busy", text: "Saving…" };
  if (P.error && window.DIRTY) return { kind: "bad", text: "Not saved" };
  if (window.DIRTY) return { kind: "warn", text: "Saving soon…" };
  return { kind: "ok", text: "All changes saved" };
}
function saveLine() {
  if (!P.activeId) return "";
  if (P.busy) return "Saving your changes online…";
  if (window.DIRTY) return "Changes are waiting — they save by themselves a few seconds after you stop.";
  return P.savedAt ? `Every change is saved online. Last saved ${ui.ago(P.savedAt)}.` : "Every change is saved online by itself.";
}
function context() {
  const state = window.S || {};
  const views = window.PortalViews || {};
  const ready = P.loadState === "ready";
  return {
    role: P.role, canManage: isAdmin(), canEdit: canEdit(), user: P.user, demo: useDemo, busy: P.busy, error: P.error,
    state: P.loadState, message: P.loadMessage, cards: cardList(), active: activeCard(), preview: P.preview,
    school: ready ? state.meta?.school : (P.config?.school || ""), head: ready ? state.meta?.head : "",
    dateLine: new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()),
    nowHtml: ready && views.nowCard ? views.nowCard() : "", todayHtml: ready && views.todayPanel ? views.todayPanel() : "",
    finderHtml: ready && views.finder ? views.finder() : "",
    dirty: !!window.DIRTY, saveLine: saveLine(), history: P.history, access: P.access,
  };
}
function refresh() {
  window.CAN_EDIT = canEdit();
  window.PORTAL_READY = P.loadState === "ready";
  document.body.dataset.role = P.role;
  document.body.classList.toggle("can-edit", window.CAN_EDIT);
  document.body.classList.toggle("is-preview", !!P.preview);
  window.PortalShell?.sync?.();
  if (CLOUD_VIEWS.includes(window.VIEW)) window.render?.();
}
function refreshChrome() {
  window.CAN_EDIT = canEdit();
  window.PortalShell?.sync?.({ chromeOnly: true });
}

async function perform(action, { successMessage = "", silent = false } = {}) {
  if (P.busy) return false;
  P.busy = true; P.error = "";
  refreshChrome();
  try {
    await action();
    if (successMessage && !silent) toast(successMessage);
    return true;
  } catch (error) {
    console.error(error);
    P.error = friendlyError(error);
    if (!silent) toast(P.error);
    return false;
  } finally {
    P.busy = false;
    refresh();
  }
}

/* -------------------------------------------------------------- live updates */
function syncBanner() {
  let banner = document.getElementById("liveSyncNotice");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "liveSyncNotice"; banner.className = "floating-note"; banner.setAttribute("role", "status");
    document.body.appendChild(banner);
  }
  banner.hidden = !P.syncConflict;
  if (!P.syncConflict) { banner.innerHTML = ""; return; }
  banner.innerHTML = `<div><b>Someone else saved a newer version.</b><span>Your edits are still here. Keep them as a separate timetable, or open the latest version.</span></div>
    <div class="floating-actions"><button class="btn" data-act="keep-copy">Keep my edits as a copy</button><button class="btn pri" data-act="load-remote">Open the latest</button></div>`;
}
function previewBanner() {
  let banner = document.getElementById("previewNotice");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "previewNotice"; banner.className = "floating-note preview"; banner.setAttribute("role", "status");
    document.body.appendChild(banner);
  }
  banner.hidden = !P.preview;
  if (!P.preview) { banner.innerHTML = ""; return; }
  const entry = P.preview.entry;
  banner.innerHTML = `<div><b>You are looking at the version saved ${esc(ui.dateTime(entry.createdAt))}.</b><span>${esc(P.preview.compare)} Nothing can be changed while you look.</span></div>
    <div class="floating-actions"><button class="btn" data-act="close-preview">Back to the current timetable</button>${P.preview.isCurrent ? "" : '<button class="btn pri" data-act="restore-preview">Restore this version</button>'}</div>`;
}
function flushRemoteUpdate() {
  if (!P.remoteUpdate || P.busy || P.preview) return;
  if (Number(P.remoteUpdate.versionCount || 1) <= P.baseVersion) { P.remoteUpdate = null; return; }
  if (canEdit() && window.DIRTY) { P.syncConflict = true; syncBanner(); refreshChrome(); return; }
  // Keep form fields stable until the person finishes with an open editor.
  if (document.getElementById("scrim")?.classList.contains("on") || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || "")) return;
  const item = P.remoteUpdate;
  applyTimetable(item, window.VIEW, { quiet: true });
  toast(isAdmin() ? "Updated from another device" : "Timetable updated");
}
function watchActive() {
  P.stopActive?.(); P.stopActive = null;
  if (!P.activeId || !libraryUid()) return;
  const watchingId = P.activeId;
  P.stopActive = backend.watchTimetable(libraryUid(), watchingId, (item) => {
    if (watchingId !== P.activeId) return;
    if (!item) {
      P.stopActive?.(); P.stopActive = null; justCreated.delete(watchingId);
      if (isAdmin()) { P.activeId = null; P.baseVersion = 0; P.remoteUpdate = null; P.syncConflict = false; syncBanner(); toast("This timetable was deleted on another device."); }
      settle(); return;
    }
    P.cache[item.id] = item;
    if (Number(item.versionCount || 1) > P.baseVersion) { P.remoteUpdate = item; flushRemoteUpdate(); }
  }, () => { settle(); });
}
setInterval(flushRemoteUpdate, 700);

/* ------------------------------------------------------------ open / apply */
function applyTimetable(item, destination, { quiet = false } = {}) {
  if (!item?.state) throw new Error("This saved timetable does not contain timetable data.");
  const normalized = normalizeState(item.state);
  const upgraded = JSON.stringify(normalized) !== JSON.stringify(item.state);
  const changedTimetable = P.activeId !== item.id;
  window.S = normalized;
  P.activeId = item.id;
  P.activeName = item.name || defaultName(normalized);
  P.baseVersion = Number(item.versionCount || 1);
  P.lastSaved = clone(item.state);
  P.cache[item.id] = item;
  P.remoteUpdate = null; P.syncConflict = false; syncBanner();
  if (changedTimetable) P.burst = null;
  P.loadState = "ready"; P.loadMessage = "";
  window.DIRTY = isAdmin() && upgraded;
  P.pendingFingerprint = JSON.stringify(window.S);
  P.pendingSince = window.DIRTY ? Date.now() : 0;
  P.savedAt = ui.toDate(item.updatedAt) || P.savedAt;
  if (isAdmin() && P.user) { try { localStorage.setItem(`timetable.active.${P.user.uid}`, item.id); } catch { /* private mode */ } }
  if (destination) window.VIEW = destination;
  window.PORTAL_READY = true;
  window.CAN_EDIT = canEdit();
  if (!quiet || !CLOUD_VIEWS.includes(window.VIEW)) { window.PortalShell?.sync?.(); window.render?.(); }
  else refresh();
}
async function openTimetable(id, { destination = null } = {}) {
  if (!id) return;
  if (isAdmin() && window.DIRTY && P.activeId && P.activeId !== id && !P.preview) {
    const saved = await commitNow({ automatic: true });
    if (!saved && !(await ask("Your last edits were not saved", "They could not be saved online. Open the other timetable anyway and lose them?", { ok: "Open anyway", danger: true }))) return;
  }
  const local = isAdmin() ? P.library.find((entry) => entry.id === id) : null;
  const item = local || await backend.getTimetable(libraryUid(), id);
  if (!item) throw new Error("That timetable no longer exists.");
  applyTimetable(item, destination);
  watchActive();
}
const justCreated = new Set();
function desiredId() {
  const exists = (id) => !!id && (isAdmin() ? (!P.libraryKnown || justCreated.has(id) || P.library.some((entry) => entry.id === id)) : publicCards().some((c) => c.id === id));
  if (exists(P.pick)) return P.pick;
  if (isAdmin() && P.user) {
    let remembered = "";
    try { remembered = localStorage.getItem(`timetable.active.${P.user.uid}`) || ""; } catch { /* private mode */ }
    if (exists(remembered)) return remembered;
  }
  if (exists(P.activeId) && isAdmin()) return P.activeId;
  const live = inUseId();
  if (exists(live)) return live;
  return isAdmin() && P.libraryKnown ? (P.library[0]?.id || "") : "";
}

/* ------------------------------------------------------ who is signed in */
async function resolveRole() {
  P.access = null;
  if (!P.user) { P.role = "viewer"; P.roleKey = ""; return; }
  const key = `${P.user.uid}|${libraryUid() || ""}`;
  try {
    P.access = await backend.getAccess();
    P.role = P.user.uid === libraryUid() ? "owner" : ((P.access.adminUids || []).includes(P.user.uid) ? "admin" : "viewer");
  } catch (error) {
    if (error?.code !== "permission-denied") console.warn(error);
    P.role = "viewer";
  }
  P.roleKey = key;
}
let settling = Promise.resolve();
function settle() {
  settling = settling.then(doSettle).catch((error) => {
    console.error(error);
    if (P.loadState !== "ready") { P.loadState = "error"; P.loadMessage = friendlyError(error); }
    refresh();
  });
  return settling;
}
async function doSettle() {
  if (!P.authKnown || !P.configKnown) { refresh(); return; }
  // First run by the school account: describe the library so everyone else can read it.
  if (!P.config && P.user) {
    try {
      const records = await backend.listLibrary(P.user.uid);
      const made = await backend.saveConfig((current) => current || initialConfig(P.user.uid, records), null);
      if (made) P.config = made;
    } catch (error) { if (error?.code !== "permission-denied") console.warn(error); }
  }
  if (P.user && P.roleKey !== `${P.user.uid}|${libraryUid() || ""}`) await resolveRole();
  if (!P.user) { P.role = "viewer"; P.access = null; }

  if (isAdmin()) {
    if (!P.stopLibrary) {
      P.stopLibrary = backend.watchLibrary(libraryUid(), (records) => {
        const first = !P.libraryKnown;
        P.library = records; P.libraryKnown = true;
        records.forEach((record) => { P.cache[record.id] = record; justCreated.delete(record.id); });
        const open = records.find((record) => record.id === P.activeId);
        if (open && open.name) P.activeName = open.name;
        if (first) settle(); else if (CLOUD_VIEWS.includes(window.VIEW)) refresh();
      }, (error) => { P.error = friendlyError(error); refresh(); });
    }
  } else if (P.stopLibrary) { P.stopLibrary(); P.stopLibrary = null; P.library = []; P.libraryKnown = false; }

  if (!P.config) {
    P.loadState = "empty";
    P.loadMessage = P.user ? "This account cannot set up the portal. Sign in with the school account." : "The timetable has not been published yet. An administrator needs to sign in once.";
    refresh(); return;
  }
  const want = desiredId();
  if (!want) {
    if (isAdmin() && !P.libraryKnown) { refresh(); return; }
    P.stopActive?.(); P.stopActive = null; P.activeId = null;
    P.loadState = "empty"; P.loadMessage = isAdmin() ? "There is no timetable yet. Create one under Timetables." : "No timetable has been published yet.";
    refresh(); return;
  }
  if (want !== P.activeId || P.loadState !== "ready") {
    if (P.loadState !== "ready") P.loadState = "loading";
    try { await openTimetable(want); }
    catch (error) {
      console.error(error);
      P.loadState = "error";
      P.loadMessage = error?.code === "permission-denied" ? "This timetable is not published. Ask the administrator, or sign in." : friendlyError(error);
    }
  }
  refresh();
}

/* ------------------------------------------------------------------ saving */
function continuingBurst(kind, id) {
  const b = P.burst;
  return kind === "auto" && !!b && b.id === id && !!b.versionId && Date.now() - b.lastAt < BURST_GAP && Date.now() - b.startedAt < BURST_LENGTH;
}
async function commit(id, name, state, options = {}) {
  try { return await commitOnce(id, name, state, options); }
  catch (error) {
    /* The history entry that was still open could not take this edit (it was closed or removed meanwhile):
       write the edit as a new entry instead of failing the save. */
    if (!continuingBurst(options.kind || "auto", id) || error?.code === "portal/conflict" || error?.code === "portal/missing") throw error;
    P.burst = null;
    return commitOnce(id, name, state, options);
  }
}
async function commitOnce(id, name, state, { kind = "auto", reason = "", label = "" } = {}) {
  const uid = libraryUid();
  const extend = continuingBurst(kind, id);
  const base = extend ? P.burst.base : (id === P.activeId ? P.lastSaved : null);
  const diff = describeChanges(base || state, state);
  const by = who();
  const expected = id === P.activeId ? P.baseVersion : null;
  const result = await backend.saveTimetable(uid, id, expected, (current, nextVersion) => {
    const parent = { name, school: state.meta?.school || "", effectiveFrom: state.meta?.wef || "", state, ownerUid: uid, schemaVersion: 11 };
    if (!diff.empty) parent.lastChange = diff.summary;
    let version = null;
    if (extend) {
      version = { id: P.burst.versionId, update: { state, summary: diff.summary, changes: diff.items, more: diff.more, throughVersion: nextVersion, saves: P.burst.saves + 1, ownerUid: uid } };
    } else if (kind !== "auto" || !diff.empty) {
      version = { create: { state, versionNumber: nextVersion, reason: reason || (kind === "auto" ? "Automatic save" : "Saved"), kind, summary: diff.summary, changes: diff.items, more: diff.more, saves: 1, ownerUid: uid, school: state.meta?.school || "", effectiveFrom: state.meta?.wef || "", by, ...(label ? { label } : {}) } };
    }
    return { parent, version };
  });
  if (id === P.activeId) {
    if (extend) { P.burst.lastAt = Date.now(); P.burst.saves += 1; }
    else if (kind === "auto" && result.versionId) P.burst = { id, versionId: result.versionId, startedAt: Date.now(), lastAt: Date.now(), base: clone(P.lastSaved || state), saves: 1 };
    else if (kind !== "auto") P.burst = null;
    P.baseVersion = result.version;
    P.lastSaved = clone(state);
    P.savedAt = new Date();
  }
  return result;
}
/* Saves the open timetable. Returns true when it is safely online. */
async function commitNow({ automatic = false, reason = "", label = "", kind = "" } = {}) {
  if (!canEdit() || P.syncConflict) return false;
  const state = currentState();
  const name = cleanName(P.activeName || defaultName(state));
  try {
    await commit(P.activeId, name, state, { kind: kind || (automatic ? "auto" : "manual"), reason, label });
    window.DIRTY = JSON.stringify(window.S) !== JSON.stringify(state);
    P.pendingFingerprint = JSON.stringify(state);
    P.pendingSince = window.DIRTY ? Date.now() : 0;
    P.error = "";
    return true;
  } catch (error) {
    if (error?.code === "portal/conflict") {
      P.remoteUpdate = error.remote; P.syncConflict = true; syncBanner();
      P.error = "Another device saved a newer version. Choose what to do in the notice at the bottom.";
    } else { console.error(error); P.error = friendlyError(error); }
    return false;
  }
}
async function saveChanges(options = {}) {
  if (!canEdit() || P.syncConflict || P.busy) return false;
  P.busy = true; refreshChrome();
  const ok = await commitNow(options);
  P.busy = false;
  if (ok && !options.automatic) toast(options.label ? "Version saved with its name" : "Saved online");
  if (!ok && !options.automatic) toast(P.error);
  refresh();
  return ok;
}
setInterval(() => {
  if (!isAdmin()) { if (window.DIRTY && !P.preview) window.DIRTY = false; return; }
  if (!canEdit() || P.busy || P.syncConflict || !window.DIRTY || !window.S) return;
  const fingerprint = JSON.stringify(window.S);
  if (fingerprint !== P.pendingFingerprint) {
    P.pendingFingerprint = fingerprint; P.pendingSince = Date.now();
    refreshChrome(); return;
  }
  if (!P.pendingSince) P.pendingSince = Date.now();
  if (Date.now() - P.pendingSince >= 2500) saveChanges({ automatic: true });
}, 800);

/* ----------------------------------------------------------- card actions */
async function createTimetable(name, state, reason) {
  const uid = libraryUid();
  const by = who();
  const record = { name, school: state.meta?.school || "", effectiveFrom: state.meta?.wef || "", state, ownerUid: uid, schemaVersion: 11, lastChange: reason };
  const version = { state, reason, kind: "create", summary: reason, changes: [], more: 0, ownerUid: uid, school: record.school, effectiveFrom: record.effectiveFrom, by };
  const id = await backend.createTimetable(uid, record, version);
  /* The list of timetables arrives a moment later; until then this card counts as existing. */
  justCreated.add(id);
  return id;
}
function dialog({ title, body, foot }) { window.openDlg(title, body, foot); }
/* Yes/no questions use the portal's own dialog: the browser's grey confirm box looks out of place,
   and the Android app and some in-app browsers do not show it at all. */
let askResolve = null;
function ask(title, message, { ok = "Yes", cancel = "Cancel", danger = false } = {}) {
  return new Promise((resolve) => {
    if (askResolve) { const earlier = askResolve; askResolve = null; earlier(false); }
    const text = String(message).split("\n\n").map((part) => `<p style="margin:0">${ui.esc(part).replace(/\n/g, "<br>")}</p>`).join("");
    dialog({ title: ui.esc(title), body: text, foot: `<button class="btn ghost" data-act="ask-no">${ui.esc(cancel)}</button><button class="btn ${danger ? "warn" : "pri"}" data-act="ask-yes">${ui.esc(ok)}</button>` });
    askResolve = resolve;
    document.querySelector('#dlg [data-act="ask-yes"]')?.focus();
  });
}
function answer(value) { const resolve = askResolve; askResolve = null; window.closeDlg(); resolve?.(value); }
const coreCloseDlg = window.closeDlg;
window.closeDlg = function () { coreCloseDlg.apply(this, arguments); if (askResolve) { const resolve = askResolve; askResolve = null; resolve(false); } };
function field(id) { return document.getElementById(id); }

function newTimetableDialog() {
  const source = activeCard();
  const school = window.S?.meta?.school || P.config?.school || "School";
  dialog({
    title: "New timetable",
    body: `<p class="muted" style="margin:0">The new timetable gets its own card. Nobody else sees it until you put it in use, and the timetable in use now is not touched.</p>
      <label class="fld">Name<input type="text" id="ntName" maxlength="100" value="${esc(`${school} — timetable from `)}"></label>
      <label class="fld">Effective from <span class="muted">(printed on every sheet)</span><input type="date" id="ntFrom" value="${todayIso()}"></label>
      <div class="choices">
        <label class="choice"><input type="radio" name="ntBase" value="copy" checked><span><b>Start from a copy of “${esc(source?.name || "the open timetable")}”</b><small>All lessons, teachers and timings — ready to adjust.</small></span></label>
        <label class="choice"><input type="radio" name="ntBase" value="setup"><span><b>Same teachers, classes and timings — empty lessons</b><small>Fill the periods yourself or with Auto-build.</small></span></label>
      </div>`,
    foot: `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn pri" data-act="create-timetable">Create in a new card</button>`,
  });
  const from = field("ntFrom"); const name = field("ntName");
  const sync = () => { if (/timetable from\s*\S*$/.test(name.value)) name.value = `${school} — timetable from ${wefFromIso(from.value) || ""}`; };
  from.oninput = sync; sync();
}
async function createFromDialog() {
  const basis = document.querySelector('input[name="ntBase"]:checked')?.value || "copy";
  const from = field("ntFrom")?.value || "";
  let name;
  try { name = cleanName(field("ntName")?.value); } catch (error) { toast(error.message); return; }
  if (window.DIRTY) await commitNow({ automatic: true });
  const next = normalizeState(currentState());
  if (basis === "setup") {
    next.tt = {}; next.locks = {}; next.planLocks = {}; next.leave = {}; next.cover = {}; next.coverExcluded = {};
    next.plan = {}; next.planCatalogVersion = 2;
    next.classes.forEach((schoolClass) => { next.plan[schoolClass.id] = []; });
  }
  next.meta.wef = wefFromIso(from) || next.meta.wef || "";
  window.closeDlg();
  await perform(async () => {
    const id = await createTimetable(name, next, basis === "setup" ? "Created from the school setup with empty lessons" : `Created as a copy of “${P.activeName}”`);
    P.pick = id;
    applyTimetable({ id, name, state: next, versionCount: 1, updatedAt: new Date().toISOString() }, "grid");
    watchActive();
  }, { successMessage: "New timetable created in its own card" });
}
function publishDialog(id) {
  const card = cardList().find((c) => c.id === id);
  if (!card) return;
  const live = cardList().find((c) => c.status === "inuse" && c.id !== id);
  const current = cardsMap()[id]?.startsOn || "";
  const future = current && current > todayIso();
  dialog({
    title: `Put “${esc(card.name)}” in use`,
    body: `<p class="muted" style="margin:0">Everyone who opens the portal or the app sees the timetable that is in use — no sign-in needed.</p>
      <div class="choices">
        <label class="choice"><input type="radio" name="pubWhen" value="today" ${future ? "" : "checked"}><span><b>From today</b><small>It replaces the timetable in use straight away.</small></span></label>
        <label class="choice"><input type="radio" name="pubWhen" value="date" ${future ? "checked" : ""}><span><b>From a date</b><small>It shows as “Upcoming” and takes over by itself on that day.</small><input type="date" id="pubDate" value="${future ? current : ""}" min="${todayIso()}"></span></label>
      </div>
      ${live ? `<div class="banner ok" style="margin:0">“${esc(live.name)}” stays complete and moves to <b>Earlier timetables</b> when this one starts.</div>` : ""}`,
    foot: `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn pri" data-act="confirm-publish" data-id="${esc(id)}">Put in use</button>`,
  });
  const date = field("pubDate");
  if (date) date.onfocus = () => { const radio = document.querySelector('input[name="pubWhen"][value="date"]'); if (radio) radio.checked = true; };
}
async function confirmPublish(id) {
  const when = document.querySelector('input[name="pubWhen"]:checked')?.value || "today";
  const startsOn = when === "date" ? (field("pubDate")?.value || "") : todayIso();
  if (!startsOn) { toast("Choose the first day of this timetable."); return; }
  const record = P.library.find((entry) => entry.id === id) || P.cache[id] || {};
  window.closeDlg();
  if (id === P.activeId && window.DIRTY) await commitNow({ automatic: true });
  await perform(async () => {
    await changeConfig((config) => {
      config.cards[id] = { ...(config.cards[id] || {}), public: true, startsOn, name: record.name || "", wef: record.effectiveFrom || "", publishedAt: Date.now() };
      if (!config.school && record.school) config.school = record.school;
    });
  }, { successMessage: startsOn > todayIso() ? `It will take over on ${ui.niceDate(startsOn)}` : "This timetable is now in use for everyone" });
}
async function unpublish(id) {
  const card = cardList().find((c) => c.id === id);
  const warn = card?.status === "inuse" ? "This is the timetable in use. Visitors will see the one before it, or none at all." : "Visitors will no longer see this timetable.";
  if (!(await ask("Stop showing it to everyone?", `“${card?.name || "This timetable"}”\n\n${warn}\n\nNothing is deleted — you can put it in use again.`, { ok: "Stop showing", danger: true }))) return;
  await perform(async () => { await changeConfig((config) => { if (config.cards[id]) config.cards[id].public = false; }); }, { successMessage: "Only admins can see it now" });
}
function renameDialog(id) {
  const card = cardList().find((c) => c.id === id);
  if (!card) return;
  dialog({
    title: "Rename timetable",
    body: `<label class="fld">Name<input type="text" id="rnName" maxlength="100" value="${esc(card.name)}"></label>`,
    foot: `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn pri" data-act="confirm-rename" data-id="${esc(id)}">Save name</button>`,
  });
  field("rnName")?.select();
}
async function confirmRename(id) {
  let name;
  try { name = cleanName(field("rnName")?.value); } catch (error) { toast(error.message); return; }
  window.closeDlg();
  await perform(async () => {
    await backend.renameTimetable(libraryUid(), id, name);
    if (id === P.activeId) P.activeName = name;
    if (cardsMap()[id]) await changeConfig((config) => { if (config.cards[id]) config.cards[id].name = name; });
  }, { successMessage: "Renamed" });
}
async function duplicate(id) {
  const source = P.library.find((entry) => entry.id === id);
  if (!source) return;
  await perform(async () => {
    const name = cleanName(`Copy of ${source.name || "timetable"}`);
    await createTimetable(name, normalizeState(source.state), `Created as a copy of “${source.name || "timetable"}”`);
  }, { successMessage: "Copy created in a new card" });
}
async function removeTimetable(id) {
  const card = cardList().find((c) => c.id === id);
  if (!card) return;
  if (card.status !== "private") { toast("Stop showing it to everyone first, then delete it."); return; }
  if (!(await ask("Delete this timetable for good?", `“${card.name}”\n\nIts lessons, leave and cover records and its whole change history will be removed. This cannot be undone.`, { ok: "Delete for good", danger: true }))) return;
  await perform(async () => {
    await backend.deleteTimetable(libraryUid(), id);
    if (cardsMap()[id]) await changeConfig((config) => { delete config.cards[id]; });
    delete P.cache[id];
    if (P.activeId === id) { P.stopActive?.(); P.stopActive = null; P.activeId = null; P.pick = null; window.DIRTY = false; }
    if (P.history.forId === id) P.history = { ...P.history, forId: null, items: [] };
  }, { successMessage: "Timetable deleted" });
  settle();
}

/* ---------------------------------------------------------------- history */
function emptyCounts() { return { lessons: 0, teachers: 0, classes: 0, subjects: 0, timing: 0, leave: 0, cover: 0, plan: 0, settings: 0 }; }
function decorateHistory() {
  const h = P.history;
  h.items.forEach((entry, index) => {
    const older = h.items[index + 1];
    if (Array.isArray(entry.changes) && entry.summary) {
      const counts = emptyCounts();
      entry.changes.forEach((line) => { if (counts[line.area] !== undefined) counts[line.area] += 1; });
      entry.diff = { summary: entry.summary, items: entry.changes, more: entry.more || 0, total: entry.changes.length + (entry.more || 0), counts };
    } else if (older) entry.diff = describeChanges(older.state, entry.state, { limit: 40 });
    else if (!h.cursor) entry.diff = { summary: entry.reason || "First saved version", items: [], more: 0, total: 0, counts: emptyCounts() };
    else entry.diff = null;
  });
  markCurrent();
}
/* The newest entry is "Now" when it is what the timetable holds at this moment. */
function markCurrent() {
  const h = P.history;
  const top = h.items[0];
  h.items.forEach((entry) => { entry.isCurrent = false; });
  if (!top) return;
  const record = P.library.find((entry) => entry.id === h.forId) || P.cache[h.forId];
  const open = h.forId === P.activeId && !P.preview;
  const version = open && P.baseVersion ? P.baseVersion : record?.versionCount;
  const state = open ? window.S : record?.state;
  top.isCurrent = Number(top.throughVersion || top.versionNumber) === Number(version) || (!!state && JSON.stringify(top.state) === JSON.stringify(state));
}
async function loadHistory(reset) {
  const h = P.history;
  if (!h.forId) h.forId = P.activeId || P.library[0]?.id || null;
  if (!h.forId || h.loading) return;
  if (reset) { h.items = []; h.cursorRaw = null; h.cursor = false; }
  h.loading = true; h.error = ""; h.loadedFor = h.forId;
  if (window.VIEW === "history") window.render?.();
  try {
    const page = await backend.listVersions(libraryUid(), h.forId, { pageSize: 20, after: h.cursorRaw });
    const known = new Set(h.items.map((entry) => entry.id));
    page.items.forEach((entry) => { if (!known.has(entry.id)) h.items.push(entry); });
    h.cursorRaw = page.cursor; h.cursor = !!page.cursor;
    decorateHistory();
  } catch (error) { console.error(error); h.error = friendlyError(error); }
  h.loading = false;
  if (window.VIEW === "history") window.render?.();
}
async function previewVersion(versionId) {
  const entry = P.history.items.find((item) => item.id === versionId);
  if (!entry) return;
  if (canEdit() && window.DIRTY) { const ok = await commitNow({ automatic: true }); if (!ok) { toast("Save your edits first."); return; } }
  const parent = P.library.find((record) => record.id === P.history.forId);
  const compare = describeChanges(entry.state, parent?.state || entry.state, { limit: 1 });
  P.preview = {
    entry, isCurrent: !!entry.isCurrent,
    compare: compare.empty ? "It is the same as the timetable now." : `Since then: ${compare.summary}.`,
    back: { state: clone(window.S), view: "history" },
  };
  window.S = normalizeState(entry.state);
  window.DIRTY = false;
  previewBanner();
  window.CAN_EDIT = false;
  refresh();
  window.go("grid");
}
function closePreview({ silent = false } = {}) {
  if (!P.preview) return;
  const back = P.preview.back;
  P.preview = null;
  window.S = back.state; window.DIRTY = false;
  P.pendingFingerprint = JSON.stringify(window.S); P.pendingSince = 0;
  previewBanner();
  refresh();
  if (!silent) window.go(back.view);
}
async function restoreVersion(versionId) {
  const entry = P.history.items.find((item) => item.id === versionId) || (P.preview?.entry?.id === versionId ? P.preview.entry : null);
  const parentId = P.history.forId;
  if (!entry || !parentId) return;
  if (!(await ask("Restore this version?", `The timetable goes back to how it was saved on ${ui.dateTime(entry.createdAt)}.\n\nThe timetable as it is now stays in the change history, so you can come back to it.`, { ok: "Restore" }))) return;
  closePreview({ silent: true });
  await perform(async () => {
    if (parentId !== P.activeId) { P.pick = parentId; await openTimetable(parentId); }
    const restored = normalizeState(entry.state);
    await commit(P.activeId, P.activeName, restored, { kind: "restore", reason: `Restored the version of ${ui.dateTime(entry.createdAt)}` });
    window.S = restored; window.DIRTY = false;
    P.pendingFingerprint = JSON.stringify(window.S); P.pendingSince = 0;
  }, { successMessage: "Version restored and saved online" });
  await loadHistory(true);
  window.go("history");
}
function labelDialog(versionId) {
  const entry = P.history.items.find((item) => item.id === versionId);
  if (!entry) return;
  dialog({
    title: "Name this version",
    body: `<p class="muted" style="margin:0">A name makes an important version easy to find later, for example “Final timetable after winter break”.</p>
      <label class="fld">Name<input type="text" id="lvName" maxlength="80" value="${esc(entry.label || "")}"></label>`,
    foot: `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn pri" data-act="confirm-label" data-id="${esc(versionId)}">Save name</button>`,
  });
  field("lvName")?.focus();
}
async function confirmLabel(versionId) {
  const label = String(field("lvName")?.value || "").trim().slice(0, 80);
  window.closeDlg();
  await perform(async () => {
    await backend.labelVersion(libraryUid(), P.history.forId, versionId, label, who());
    const entry = P.history.items.find((item) => item.id === versionId);
    if (entry) entry.label = label;
  }, { successMessage: label ? "Version named" : "Name removed" });
}
function checkpointDialog() {
  if (!canEdit()) { toast("Open a timetable for editing first."); return; }
  dialog({
    title: "Save a named version",
    body: `<p class="muted" style="margin:0">Your work already saves by itself. A named version marks this exact state so you can find and restore it later.</p>
      <label class="fld">Name of this version<input type="text" id="cpName" maxlength="80" placeholder="e.g. Approved by headmaster"></label>`,
    foot: `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn pri" data-act="confirm-checkpoint">Save version</button>`,
  });
  field("cpName")?.focus();
}
async function confirmCheckpoint() {
  const label = String(field("cpName")?.value || "").trim().slice(0, 80);
  if (!label) { toast("Give the version a name."); return; }
  window.closeDlg();
  await saveChanges({ label, reason: label, kind: "manual" });
  if (window.VIEW === "history") loadHistory(true);
}

/* ------------------------------------------------------------ sign-in etc. */
function openLogin() {
  dialog(ui.loginDialog({ ...P.login, demo: useDemo, login: P.login.name }));
  const name = field("loginName"); const password = field("loginPassword");
  if (name && !name.value) name.focus(); else password?.focus();
  const submit = (event) => { if (event.key === "Enter") { event.preventDefault(); signInPassword(); } };
  name?.addEventListener("keydown", submit); password?.addEventListener("keydown", submit);
}
async function afterSignIn(message) {
  // onAuth settles the role; wait for it, then confirm this account may edit.
  await new Promise((resolve) => setTimeout(resolve, 50));
  await settle();
  if (!isAdmin()) {
    await backend.signOut().catch(() => {});
    P.login.error = message;
    return false;
  }
  return true;
}
async function signInPassword() {
  if (P.login.busy) return;
  const name = String(field("loginName")?.value || "").trim();
  const password = String(field("loginPassword")?.value || "");
  P.login.name = name;
  if (!name || !password) { P.login.error = "Enter your username and password."; openLogin(); return; }
  P.login.busy = true; P.login.error = ""; openLogin();
  let ok = false;
  try { await backend.signInPassword(name, password); ok = await afterSignIn("This login is no longer an administrator of this portal."); }
  catch (error) { console.warn(error); P.login.error = friendlyError(error); }
  P.login.busy = false;
  if (ok) { window.closeDlg(); toast("Signed in — you can change the timetable now"); refresh(); window.render?.(); }
  else openLogin();
}
async function signInGoogle() {
  if (P.login.busy) return;
  P.login.busy = true; P.login.error = ""; openLogin();
  let ok = false;
  try { await backend.signInGoogle(); ok = await afterSignIn("That Google account is not the school account of this portal. Use an admin username and password instead."); }
  catch (error) { console.warn(error); P.login.error = friendlyError(error); }
  P.login.busy = false;
  if (ok) { window.closeDlg(); toast("Signed in — you can change the timetable now"); refresh(); window.render?.(); }
  else openLogin();
}
async function logOut() {
  if (window.DIRTY && canEdit()) { const ok = await commitNow({ automatic: true }); if (!ok && !(await ask("Your last edits were not saved", "They could not be saved online. Sign out anyway?", { ok: "Sign out anyway", danger: true }))) return; }
  closePreview({ silent: true });
  window.closeDlg();
  P.pick = null; P.burst = null;
  await backend.signOut().catch((error) => console.warn(error));
  toast("Signed out");
}
function addAdminDialog(error = "", values = {}) {
  dialog({
    title: "Add admin login",
    body: `<p class="muted" style="margin:0">This person will be able to change the timetable with the username and password you set here. Share them privately.</p>
      ${error ? `<div class="banner bad" style="margin:0">${esc(error)}</div>` : ""}
      <label class="fld">Full name<input type="text" id="adName" maxlength="60" value="${esc(values.name || "")}" autocomplete="off"></label>
      <label class="fld">Username <span class="muted">(3–30 letters, digits, dot, dash)</span><input type="text" id="adLogin" maxlength="30" value="${esc(values.login || "")}" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
      <label class="fld">Password <span class="muted">(at least 8 characters)</span><input type="password" id="adPass" autocomplete="new-password"></label>
      <label class="fld">Password again<input type="password" id="adPass2" autocomplete="new-password"></label>`,
    foot: `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn pri" data-act="confirm-add-admin">Add login</button>`,
  });
  field(values.name ? "adLogin" : "adName")?.focus();
}
async function confirmAddAdmin() {
  const name = String(field("adName")?.value || "").trim();
  const login = String(field("adLogin")?.value || "").trim().toLowerCase();
  const pass = String(field("adPass")?.value || "");
  const again = String(field("adPass2")?.value || "");
  const fail = (message) => addAdminDialog(message, { name, login });
  if (!name) return fail("Enter the person’s name.");
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) return fail("The username may hold 3–30 letters, digits, dots, dashes or underscores.");
  if (pass.length < 8) return fail("The password needs at least 8 characters.");
  if (pass !== again) return fail("The two passwords are not the same.");
  if (Object.values(P.access?.admins || {}).some((a) => a.login === login && (P.access.adminUids || []).includes(a.uid))) return fail("That username is already an admin login.");
  window.closeDlg();
  const ok = await perform(async () => {
    const made = await backend.createAdminLogin(login, pass, name);
    P.access = await backend.saveAccess((access) => {
      const next = { adminUids: Array.from(new Set([...(access.adminUids || []), made.uid])), admins: { ...(access.admins || {}) } };
      next.admins[made.uid] = { uid: made.uid, login, name, addedAt: Date.now() };
      return next;
    }, who());
  }, { successMessage: `Admin login “${login}” added` });
  if (!ok) addAdminDialog(P.error, { name, login });
}
async function removeAdmin(uid) {
  const admin = P.access?.admins?.[uid];
  if (!(await ask("Remove this admin login?", `“${admin?.login || "This login"}” will no longer be able to change the timetable.`, { ok: "Remove login", danger: true }))) return;
  await perform(async () => {
    P.access = await backend.saveAccess((access) => {
      const admins = { ...(access.admins || {}) }; delete admins[uid];
      return { adminUids: (access.adminUids || []).filter((value) => value !== uid), admins };
    }, who());
  }, { successMessage: "Admin login removed" });
}
function passwordDialog(error = "") {
  dialog({
    title: "Change password",
    body: `${error ? `<div class="banner bad" style="margin:0">${esc(error)}</div>` : ""}
      <label class="fld">Current password<input type="password" id="pwOld" autocomplete="current-password"></label>
      <label class="fld">New password <span class="muted">(at least 8 characters)</span><input type="password" id="pwNew" autocomplete="new-password"></label>
      <label class="fld">New password again<input type="password" id="pwNew2" autocomplete="new-password"></label>`,
    foot: `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn pri" data-act="confirm-password">Change password</button>`,
  });
  field("pwOld")?.focus();
}
async function confirmPassword() {
  const old = String(field("pwOld")?.value || ""); const next = String(field("pwNew")?.value || ""); const again = String(field("pwNew2")?.value || "");
  if (next.length < 8) return passwordDialog("The new password needs at least 8 characters.");
  if (next !== again) return passwordDialog("The two new passwords are not the same.");
  window.closeDlg();
  const ok = await perform(async () => { await backend.changeOwnPassword(old, next); }, { successMessage: "Password changed" });
  if (!ok) passwordDialog(P.error === "Wrong username or password." ? "The current password is not correct." : P.error);
  return ok;
}

/* ----------------------------------------------------------------- actions */
const actions = {
  login: () => openLogin(),
  account: () => (P.user && isAdmin() ? dialog(ui.accountDialog({ role: P.role, user: P.user })) : openLogin()),
  logout: () => logOut(),
  "login-password": () => signInPassword(),
  "login-google": () => signInGoogle(),
  "toggle-password": (data, element) => { const input = element.parentElement?.querySelector("input"); if (input) input.type = input.type === "password" ? "text" : "password"; },
  "goto-access": () => { window.closeDlg(); window.go("access"); },
  retry: () => { P.loadState = "loading"; refresh(); settle(); },
  open: async (data) => {
    if (P.preview) closePreview({ silent: true });
    if (data.id === P.activeId && P.loadState === "ready") { window.go(isAdmin() ? "grid" : "classes"); return; }
    P.pick = data.id;
    await perform(async () => { await openTimetable(data.id, { destination: isAdmin() ? "grid" : "classes" }); });
    window.scrollTo(0, 0);
  },
  "new-timetable": () => newTimetableDialog(),
  "create-timetable": () => createFromDialog(),
  publish: (data) => publishDialog(data.id),
  "confirm-publish": (data) => confirmPublish(data.id),
  unpublish: (data) => unpublish(data.id),
  rename: (data) => renameDialog(data.id),
  "confirm-rename": (data) => confirmRename(data.id),
  duplicate: (data) => duplicate(data.id),
  delete: (data) => removeTimetable(data.id),
  history: (data) => { P.history.forId = data.id; P.history.items = []; window.go("history"); },
  "history-filter": (data) => { P.history.filter = data.id; window.render?.(); },
  "history-more": () => loadHistory(false),
  "preview-version": (data) => previewVersion(data.id),
  "restore-version": (data) => restoreVersion(data.id),
  "restore-preview": () => { if (P.preview) restoreVersion(P.preview.entry.id); },
  "close-preview": () => closePreview(),
  "label-version": (data) => labelDialog(data.id),
  "confirm-label": (data) => confirmLabel(data.id),
  checkpoint: () => checkpointDialog(),
  "confirm-checkpoint": () => confirmCheckpoint(),
  "save-now": () => saveChanges(),
  "add-admin": () => addAdminDialog(),
  "confirm-add-admin": () => confirmAddAdmin(),
  "remove-admin": (data) => removeAdmin(data.id),
  "change-password": () => passwordDialog(),
  "confirm-password": () => confirmPassword(),
  "keep-copy": async () => {
    if (P.busy) return;
    const state = currentState();
    await perform(async () => {
      const name = cleanName(`${(P.activeName || defaultName(state)).slice(0, 85)} — my edits`);
      const id = await createTimetable(name, state, "Kept as a copy after two devices edited at once");
      P.pick = id;
      applyTimetable({ id, name, state, versionCount: 1, updatedAt: new Date().toISOString() }, window.VIEW);
      watchActive();
    }, { successMessage: "Your edits are kept in a new card" });
  },
  "ask-yes": () => answer(true),
  "ask-no": () => answer(false),
  "load-remote": async () => {
    if (P.busy || !P.remoteUpdate) return;
    if (!(await ask("Open the latest version?", "The edits on this device that were not saved will be discarded.", { ok: "Open latest", danger: true }))) return;
    if (!P.remoteUpdate) return;
    window.closeDlg?.();
    applyTimetable(P.remoteUpdate, window.VIEW);
  },
};
document.addEventListener("click", (event) => {
  const element = event.target.closest?.("[data-act]");
  if (!element || element.disabled) return;
  const run = actions[element.dataset.act];
  if (!run) return;
  if (element.tagName === "A") event.preventDefault();
  const menu = element.closest("details.menu");
  if (menu) menu.open = false;
  Promise.resolve(run(element.dataset, element, event)).catch((error) => { console.error(error); toast(friendlyError(error)); });
});
document.addEventListener("click", (event) => {
  document.querySelectorAll("details.menu[open]").forEach((menu) => { if (!menu.contains(event.target)) menu.open = false; });
});

/* ------------------------------------------------------------- public API */
function viewHtml(view) {
  const ctx = context();
  if (view === "cloud") return isAdmin() ? ui.libraryView(ctx) : ui.homeView(ctx);
  if (view === "history") { if (isAdmin()) markCurrent(); return isAdmin() ? ui.historyView(ctx) : ui.homeView(ctx); }
  if (view === "access") return isAdmin() ? ui.accessView(ctx) : ui.homeView(ctx);
  return ui.homeView(ctx);
}
window.CloudPortal = {
  mount(node, view) {
    if (!node) return;
    if (view === "history" && isAdmin() && P.libraryKnown) {
      /* Ask for the list once per timetable. Asking again whenever it is empty would never stop for a timetable with no saved history. */
      const h = P.history;
      if (!h.forId || !P.library.some((entry) => entry.id === h.forId)) { h.forId = P.activeId || P.library[0]?.id || null; h.items = []; h.loadedFor = null; }
      if (h.forId && h.loadedFor !== h.forId && !h.loading) loadHistory(true);
    }
    node.innerHTML = viewHtml(view);
    const select = node.querySelector("#historyFor");
    if (select) select.onchange = () => { P.history.forId = select.value; loadHistory(true); };
    window.PortalViews?.bindHome?.(node);
  },
  info() {
    return { role: P.role, user: P.user, canEdit: canEdit(), isAdmin: isAdmin(), demo: useDemo, status: statusInfo(), active: activeCard(), ready: P.loadState === "ready", loadState: P.loadState, loadMessage: P.loadMessage, preview: !!P.preview, school: P.config?.school || "" };
  },
  requiresSignIn() { return false; },
  canEdit, isAdmin,
  openLogin, saveNow: () => saveChanges(),
  async getIdToken() { return backend.getIdToken(); },
  currentLabel() { const active = activeCard(); return active ? active.name : "Timetable Office"; },
};

/* -------------------------------------------------------------------- start */
async function start() {
  if (useDemo) {
    let seedLibrary = null;
    if (import.meta.env.DEV && demoParam && demoParam !== "1" && demoParam !== "reset") {
      try { const response = await fetch(`/tmp/${encodeURIComponent(demoParam)}.json`); if (response.ok) seedLibrary = await response.json(); } catch { /* fall back to the sample */ }
    }
    if (demoParam === "reset") { try { localStorage.removeItem("timetable-practice-v2"); sessionStorage.removeItem("timetable-practice-v2-user"); } catch { /* ignore */ } }
    backend = createDemoBackend({ seedState: clone(window.buildSeed ? window.buildSeed() : window.S), seedLibrary, persist: !seedLibrary });
    backend.ensureConfig((records) => initialConfig(backend.libraryUid, records));
  } else {
    backend = createFirebaseBackend(platform);
  }
  backend.watchConfig((config) => { P.config = config; P.configKnown = true; settle(); },
    (error) => { console.error(error); P.configKnown = true; P.config = null; P.loadState = "error"; P.loadMessage = friendlyError(error); refresh(); });
  backend.onAuth(async (user) => {
    const changed = (P.user?.uid || "") !== (user?.uid || "");
    P.user = user; P.authKnown = true;
    if (changed) { P.roleKey = ""; P.burst = null; if (!user) { P.role = "viewer"; P.access = null; } }
    await settle();
    if (changed) { window.PortalShell?.sync?.(); window.render?.(); }
  });
}
window.addEventListener("online", refreshChrome);
window.addEventListener("offline", refreshChrome);
P.loadState = "loading";
window.PORTAL_READY = false;
window.CAN_EDIT = false;
refresh();
start().catch((error) => { console.error(error); P.loadState = "error"; P.loadMessage = friendlyError(error); refresh(); });
