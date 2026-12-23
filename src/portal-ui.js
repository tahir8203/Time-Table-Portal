/* Screens drawn by the portal module: home, timetable cards, change history and
   admin access. Every function only builds HTML from the context it is given;
   clicks are handled in firebase-portal.js through data-act attributes. */
import { AREA_LABELS } from "./change-summary.js";

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
export function icon(name) { return typeof window.icon === "function" ? window.icon(name) : ""; }

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function niceDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : String(iso || "");
}
export function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
export function clock(value) {
  const date = toDate(value);
  return date ? new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date) : "";
}
export function dateTime(value) {
  const date = toDate(value);
  return date ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date) : "Just now";
}
export function ago(value) {
  const date = toDate(value);
  if (!date) return "just now";
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 31) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}
function dayKey(value) {
  const d = toDate(value) || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dayHeading(key) {
  const today = dayKey(new Date());
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (key === today) return `Today · ${niceDate(key)}`;
  if (key === dayKey(y)) return `Yesterday · ${niceDate(key)}`;
  return niceDate(key);
}

const STATUS = {
  inuse: { chip: "ok", label: "In use" },
  upcoming: { chip: "info", label: "Upcoming" },
  earlier: { chip: "mute", label: "Earlier" },
  private: { chip: "warn", label: "Not published" },
};

/* The brand waves (same artwork idea as the UCP apps), drawn as SVG. */
export function waves(kind = "full") {
  if (kind === "calm") {
    return `<svg class="waves" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="wc0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5CC8FA" stop-opacity=".40"/><stop offset="1" stop-color="#8B5CF6" stop-opacity=".20"/></linearGradient>
        <linearGradient id="wc1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A78BFA" stop-opacity=".60"/><stop offset="1" stop-color="#E879F9" stop-opacity=".40"/></linearGradient>
        <linearGradient id="wc2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A2390"/><stop offset="1" stop-color="#1B1670"/></linearGradient>
      </defs>
      <path fill="url(#wc0)" d="M0 156 C360 96 744 90 1200 30 L1200 300 L0 300Z"/>
      <path fill="url(#wc1)" d="M0 222 C360 168 744 156 1200 102 L1200 300 L0 300Z"/>
      <path fill="url(#wc2)" d="M0 270 C360 228 744 228 1200 186 L1200 300 L0 300Z"/>
    </svg>`;
  }
  return `<svg class="waves" viewBox="0 0 1200 600" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="wf0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6D8DFF"/><stop offset="1" stop-color="#5CC8FA"/></linearGradient>
      <linearGradient id="wf1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8B5CF6"/><stop offset="1" stop-color="#E879F9"/></linearGradient>
      <linearGradient id="wf2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5B4BEA"/><stop offset="1" stop-color="#7C5CF2"/></linearGradient>
      <linearGradient id="wf3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A2390"/><stop offset="1" stop-color="#17134F"/></linearGradient>
    </defs>
    <path fill="url(#wf0)" d="M0 204 C360 108 744 132 1200 36 L1200 600 L0 600Z"/>
    <path fill="url(#wf1)" d="M0 264 C360 162 744 222 1200 120 L1200 600 L0 600Z"/>
    <path fill="url(#wf2)" d="M0 330 C360 240 744 306 1200 216 L1200 600 L0 600Z"/>
    <path fill="url(#wf3)" d="M0 396 C360 324 744 396 1200 324 L1200 600 L0 600Z"/>
  </svg>`;
}

/* ------------------------------------------------------------------ cards */
function cardMenu(ctx, card) {
  const rows = [];
  rows.push(`<button data-act="rename" data-id="${esc(card.id)}">${icon("edit")}Rename</button>`);
  rows.push(`<button data-act="duplicate" data-id="${esc(card.id)}">${icon("copy")}Duplicate as a new timetable</button>`);
  if (card.status !== "private") rows.push(`<button data-act="unpublish" data-id="${esc(card.id)}">${icon("eyeoff")}Stop showing to everyone</button>`);
  if (ctx.role === "owner") rows.push(`<button class="danger" data-act="delete" data-id="${esc(card.id)}">${icon("trash")}Delete for good</button>`);
  return `<details class="menu"><summary aria-label="More actions for ${esc(card.name)}">${icon("more")}</summary><div class="menu-list">${rows.join("")}</div></details>`;
}

export function timetableCard(ctx, card) {
  const s = STATUS[card.status] || STATUS.private;
  const facts = [];
  if (card.counts) facts.push(`${card.counts.classes} classes`, `${card.counts.teachers} teachers`);
  if (card.updatedAt) facts.push(`updated ${ago(card.updatedAt)}`);
  const open = card.isOpen && ctx.canManage ? `<span class="chip open">${icon("check")}Open now</span>` : "";
  let actions = "";
  if (ctx.canManage) {
    actions = `<button class="btn pri" data-act="open" data-id="${esc(card.id)}">${card.isOpen ? "Continue" : "Open"}</button>` +
      (card.status === "private" || card.status === "earlier"
        ? `<button class="btn" data-act="publish" data-id="${esc(card.id)}">${icon("send")}Put in use…</button>`
        : `<button class="btn" data-act="publish" data-id="${esc(card.id)}">${icon("calendar")}Start date</button>`) +
      `<button class="btn ghost" data-act="history" data-id="${esc(card.id)}">${icon("history")}Changes</button>` + cardMenu(ctx, card);
  } else {
    actions = `<button class="btn ${card.isOpen ? "" : "pri"}" data-act="open" data-id="${esc(card.id)}">${card.isOpen ? "Showing now" : "View this timetable"}</button>`;
  }
  return `<article class="tcard is-${esc(card.status)}${card.isOpen && ctx.canManage ? " is-open" : ""}">
    <header><span class="chip ${s.chip}">${s.label}</span><span class="tcard-dates">${esc(card.periodLabel || "")}</span>${open}</header>
    <h3>${esc(card.name || "Untitled timetable")}</h3>
    <p class="tcard-meta">${esc(facts.join(" · ") || (card.wef ? `Effective from ${card.wef}` : ""))}</p>
    ${ctx.canManage && card.lastChange ? `<p class="tcard-last">${icon("history")}<span>Last change: ${esc(card.lastChange)}${card.updatedBy ? ` — ${esc(card.updatedBy)}` : ""}</span></p>` : ""}
    <footer>${actions}</footer>
  </article>`;
}

function newCard() {
  return `<button class="tcard tcard-new" data-act="new-timetable"><span class="tcard-plus">${icon("plus")}</span><b>New timetable</b><small>Start the next timetable in its own card. The one in use stays as it is until you put the new one in use.</small></button>`;
}

function cardGroups(ctx, { manage }) {
  const order = ["inuse", "upcoming", "private", "earlier"];
  const titles = { inuse: "", upcoming: "Coming next", private: "Not published — only admins see these", earlier: "Earlier timetables" };
  let html = "";
  order.forEach((status) => {
    const cards = ctx.cards.filter((c) => c.status === status);
    if (!cards.length && !(status === "inuse")) return;
    if (status === "inuse") {
      html += `<div class="tcards">${cards.map((c) => timetableCard(ctx, c)).join("") || `<div class="empty">${icon("calendar")}<b>No timetable is in use yet</b><span>${manage ? "Open a timetable below and choose “Put in use…”." : "The school has not published a timetable yet."}</span></div>`}${manage ? newCard() : ""}</div>`;
      return;
    }
    if (status === "earlier" && !manage) {
      html += `<details class="fold"><summary>${icon("history")}Earlier timetables <span class="count">${cards.length}</span></summary><div class="tcards">${cards.map((c) => timetableCard(ctx, c)).join("")}</div></details>`;
      return;
    }
    html += `<h2 class="section-title">${titles[status]}<span class="count">${cards.length}</span></h2><div class="tcards">${cards.map((c) => timetableCard(ctx, c)).join("")}</div>`;
  });
  return html;
}

/* ------------------------------------------------------------------ home */
export function homeView(ctx) {
  if (ctx.state === "loading") {
    return `<section class="hero hero-loading">${waves("calm")}<div class="hero-in"><span class="eyebrow">Timetable Office</span><h1>${esc(ctx.school || "Opening the timetable…")}</h1><p>Getting the latest timetable…</p></div></section>
      <div class="tcards"><div class="tcard skeleton"></div><div class="tcard skeleton"></div></div>`;
  }
  if (ctx.state === "error" || ctx.state === "empty") {
    return `<section class="hero">${waves("calm")}<div class="hero-in"><span class="eyebrow">Timetable Office</span><h1>${esc(ctx.school || "School timetable")}</h1>
      <p>${esc(ctx.message || "No timetable has been published yet.")}</p>
      <div class="hero-actions"><button class="btn light" data-act="retry">${icon("refresh")}Try again</button>${ctx.user ? "" : `<button class="btn glass" data-act="login">${icon("lock")}Admin sign in</button>`}</div></div></section>`;
  }
  const active = ctx.active;
  const s = active ? STATUS[active.status] || STATUS.private : null;
  const sub = [];
  if (active?.periodLabel) sub.push(active.periodLabel);
  if (ctx.head) sub.push(`Headmaster ${ctx.head}`);
  const hero = `<section class="hero">${waves("full")}<div class="hero-in">
      <span class="eyebrow">${esc(ctx.dateLine)}</span>
      <h1>${esc(ctx.school || "School timetable")}</h1>
      <p class="hero-sub">${active ? `<span class="chip ${s.chip} solid">${s.label}</span> ` : ""}${esc(active?.name || "")}</p>
      <p class="hero-meta">${esc(sub.join(" · "))}</p>
      <div class="hero-actions">
        <button class="btn light" data-go="classes">${icon("grid")}Class timetable</button>
        <button class="btn glass" data-go="teachers">${icon("people")}Teacher timetable</button>
        <button class="btn glass" data-go="today">${icon("shield")}Today’s cover</button>
      </div>
    </div>${ctx.nowHtml ? `<aside class="hero-now">${ctx.nowHtml}</aside>` : ""}</section>`;
  const preview = ctx.preview ? "" : "";
  const adminStrip = ctx.canManage ? `<div class="strip"><span>${icon("shieldcheck")}<b>${esc(ctx.user?.name || "Administrator")}</b> — you can change this timetable. Every change is saved online and listed under <a href="#" data-go="history">Changes</a>.</span><button class="btn sm" data-go="cloud">Manage timetables</button></div>` : "";
  return `${hero}${preview}${adminStrip}
    <h2 class="section-title">Timetables</h2>
    ${cardGroups(ctx, { manage: false })}
    ${ctx.todayHtml || ""}
    ${ctx.finderHtml || ""}`;
}

/* --------------------------------------------------------------- library */
export function libraryView(ctx) {
  const head = `<div class="phead"><div><h1>Timetables</h1><div class="note">Each timetable has its own card. Put one in use from a date; the one before it automatically becomes an earlier timetable and stays complete.</div></div>
    <span class="spacer"></span><button class="btn pri" data-act="new-timetable">${icon("plus")}New timetable</button></div>`;
  if (ctx.state === "loading") return `${head}<div class="tcards"><div class="tcard skeleton"></div><div class="tcard skeleton"></div><div class="tcard skeleton"></div></div>`;
  const error = ctx.error ? `<div class="banner bad">${esc(ctx.error)}</div>` : "";
  const saveBar = ctx.active ? `<div class="card savebar"><div class="body">
      <div class="savebar-main"><span class="eyebrow">Open for editing</span><b>${esc(ctx.active.name)}</b><small>${esc(ctx.saveLine || "")}</small></div>
      <button class="btn" data-act="checkpoint" ${ctx.busy ? "disabled" : ""}>${icon("bookmark")}Save a named version</button>
      <button class="btn" data-act="save-now" ${ctx.busy || !ctx.dirty ? "disabled" : ""}>${icon("cloud")}Save now</button>
    </div></div>` : "";
  return `${head}${error}${saveBar}${cardGroups(ctx, { manage: true })}`;
}

/* --------------------------------------------------------------- history */
const FILTERS = [["all", "Everything"], ["lessons", "Lessons"], ["setup", "Teachers, classes, timings"], ["daily", "Leave & cover"]];
const SETUP_AREAS = ["teachers", "classes", "subjects", "timing", "plan", "settings"];
function matchesFilter(entry, filter) {
  if (filter === "all") return true;
  const counts = entry.diff?.counts;
  if (!counts) return filter === "all";
  if (filter === "lessons") return counts.lessons > 0;
  if (filter === "daily") return counts.leave + counts.cover > 0;
  return SETUP_AREAS.some((area) => counts[area] > 0);
}

function changeEntry(ctx, entry) {
  const diff = entry.diff;
  const kindLabel = { auto: "Saved automatically", manual: "Saved by hand", restore: "Restored", create: "Created", publish: "Published" }[entry.kind] || entry.reason || "Saved";
  const number = entry.throughVersion || entry.versionNumber;
  const areas = diff ? Object.keys(AREA_LABELS).filter((a) => diff.counts[a] > 0).map((a) => `<span class="tag tag-${a}">${AREA_LABELS[a]}</span>`).join("") : "";
  const plainTitle = entry.label || (diff ? diff.summary : (entry.reason || "Saved"));
  const title = esc(plainTitle);
  const showReason = entry.reason && entry.kind !== "auto" && !/^(Automatic save|Manual save|Saved)$/.test(entry.reason) && entry.reason !== plainTitle && entry.reason !== kindLabel;
  const lines = diff && diff.items.length
    ? `<details class="change-lines"${diff.items.length <= 3 ? " open" : ""}><summary>${diff.total || diff.items.length} change${(diff.total || diff.items.length) === 1 ? "" : "s"}</summary><ul>${diff.items.map((i) => `<li><span class="dot dot-${esc(i.area)}"></span>${esc(i.text)}</li>`).join("")}${diff.more ? `<li class="muted">…and ${diff.more} more</li>` : ""}</ul></details>`
    : (diff ? "" : `<p class="muted small">Load earlier changes to see what this save changed.</p>`);
  return `<article class="change${entry.label ? " is-labelled" : ""}${entry.isCurrent ? " is-current" : ""}">
    <div class="change-time"><b>${esc(clock(entry.createdAt))}</b>${entry.isCurrent ? '<span class="chip ok">Now</span>' : ""}</div>
    <div class="change-body">
      <div class="change-title">${entry.label ? icon("bookmark") : ""}<span>${title}</span></div>
      ${entry.label && diff ? `<div class="small muted">${esc(diff.summary)}</div>` : ""}
      <div class="change-meta">${esc(kindLabel)}${entry.by?.name ? ` · ${esc(entry.by.name)}` : ""} · #${Number(number || 1)}${showReason ? ` · ${esc(entry.reason)}` : ""}</div>
      ${areas ? `<div class="tags">${areas}</div>` : ""}
      ${lines}
    </div>
    <div class="change-actions">
      <button class="btn sm" data-act="preview-version" data-id="${esc(entry.id)}">${icon("eye")}View</button>
      ${entry.isCurrent ? "" : `<button class="btn sm" data-act="restore-version" data-id="${esc(entry.id)}">${icon("undo")}Restore</button>`}
      <button class="btn sm ghost" data-act="label-version" data-id="${esc(entry.id)}" title="Give this version a name">${icon("bookmark")}</button>
    </div>
  </article>`;
}

export function historyView(ctx) {
  const h = ctx.history;
  const options = ctx.cards.map((c) => `<option value="${esc(c.id)}" ${c.id === h.forId ? "selected" : ""}>${esc(c.name)}${c.status === "inuse" ? " — in use" : ""}</option>`).join("");
  const head = `<div class="phead"><div><h1>Changes</h1><div class="note">Everything that was changed, when and by whom. View any earlier state, or restore it — restoring keeps the current state in the list too, so nothing is lost.</div></div></div>
    <div class="bar"><label class="fld inline">Timetable<select id="historyFor">${options}</select></label>
      <div class="seg" role="tablist">${FILTERS.map(([id, label]) => `<button data-act="history-filter" data-id="${id}" class="${h.filter === id ? "on" : ""}">${label}</button>`).join("")}</div>
      <span class="spacer"></span><button class="btn" data-act="checkpoint" ${ctx.canManage && ctx.active && ctx.active.id === h.forId ? "" : "disabled"}>${icon("bookmark")}Save a named version</button></div>`;
  if (h.loading && !h.items.length) return `${head}<div class="card"><div class="body muted">Loading the change history…</div></div>`;
  if (h.error) return `${head}<div class="banner bad">${esc(h.error)}</div>`;
  const shown = h.items.filter((entry) => matchesFilter(entry, h.filter));
  let list = "";
  let lastDay = "";
  shown.forEach((entry) => {
    const key = dayKey(entry.createdAt);
    if (key !== lastDay) { list += `<h2 class="day-head">${esc(dayHeading(key))}</h2>`; lastDay = key; }
    list += changeEntry(ctx, entry);
  });
  if (!shown.length) list = `<div class="empty">${icon("history")}<b>No changes of this kind in the loaded history</b><span>${h.cursor ? "Load earlier changes to look further back." : "Try another filter."}</span></div>`;
  const more = h.cursor ? `<div class="center"><button class="btn" data-act="history-more" ${h.loading ? "disabled" : ""}>${h.loading ? "Loading…" : "Load earlier changes"}</button></div>` : `<p class="center muted small">Start of the saved history.</p>`;
  const hidden = h.items.length - shown.length;
  return `${head}<div class="changes">${list}</div>${hidden > 0 ? `<p class="center muted small">${hidden} other save${hidden === 1 ? "" : "s"} hidden by the filter.</p>` : ""}${more}`;
}

/* ---------------------------------------------------------------- access */
export function accessView(ctx) {
  const head = `<div class="phead"><div><h1>Admin access</h1><div class="note">Everyone can open the portal and read the published timetable without signing in. Only the people below can change it.</div></div></div>`;
  if (ctx.role !== "owner") {
    return `${head}<div class="card"><h2>Your login</h2><div class="body people">
      <div class="person"><span class="avatar">${esc((ctx.user?.name || "A").slice(0, 1).toUpperCase())}</span><div><b>${esc(ctx.user?.name || "")}</b><small>${esc(ctx.user?.login || ctx.user?.email || "")} · Administrator</small></div>
      ${ctx.user?.usesPassword ? `<button class="btn" data-act="change-password">${icon("key")}Change password</button>` : ""}</div>
      <p class="muted small">Admin logins are added and removed by the main admin.</p></div></div>`;
  }
  const owners = ctx.access?.ownerUids || [];
  const byName = (a, b) => String(a.name || a.login).localeCompare(String(b.name || b.login));
  const known = Object.keys(ctx.access?.admins || {}).map((uid) => ({ uid, ...ctx.access.admins[uid] }));
  const mains = known.filter((a) => owners.includes(a.uid)).sort(byName);
  if (!mains.some((a) => a.uid === ctx.user?.uid)) mains.unshift({ uid: ctx.user?.uid, name: ctx.user?.name || "Main admin", login: ctx.user?.login || "" });
  const mainRows = mains.map((a) => `<div class="person"><span class="avatar owner">${icon("shieldcheck")}</span>
      <div><b>${esc(a.name || a.login)}</b><small>${a.login ? `Username <code>${esc(a.login)}</code> · ` : ""}adds and removes admin logins${a.uid === ctx.user?.uid ? " · you" : ""}</small></div>
      ${a.uid === ctx.user?.uid && ctx.user?.usesPassword ? `<button class="btn sm" data-act="change-password">${icon("key")}Change password</button>` : ""}</div>`).join("");
  const admins = known.filter((a) => (ctx.access.adminUids || []).includes(a.uid) && !owners.includes(a.uid)).sort(byName);
  const rows = admins.map((a) => `<div class="person"><span class="avatar">${esc(String(a.name || a.login || "?").slice(0, 1).toUpperCase())}</span>
      <div><b>${esc(a.name || a.login)}</b><small>Username <code>${esc(a.login)}</code>${a.addedAt ? ` · added ${esc(ago(a.addedAt))}` : ""}</small></div>
      <button class="btn sm danger" data-act="remove-admin" data-id="${esc(a.uid)}">${icon("trash")}Remove</button></div>`).join("");
  return `${head}
    <div class="card"><h2>Main admin <span class="hint">full control</span></h2><div class="body people">${mainRows}</div></div>
    <div class="card"><h2>Admin logins <span class="hint">${admins.length} active</span><span class="spacer"></span><button class="btn pri sm" data-act="add-admin">${icon("plus")}Add admin login</button></h2>
      <div class="body people">${rows || `<div class="empty small-empty">${icon("key")}<b>No admin logins yet</b><span>Add one so another person can change the timetable with a username and password of their own.</span></div>`}</div>
      <div class="body small muted" style="padding-top:0">An admin login can edit every timetable, record leave and cover, publish timetables and restore earlier versions. It cannot add or remove admin logins or delete a timetable for good. To change a forgotten password, remove the login and add it again with a new password.</div></div>`;
}

/* --------------------------------------------------------------- dialogs */
export function loginDialog(ctx) {
  return {
    title: "Admin sign in",
    body: `<p class="muted" style="margin:0">Reading the timetable needs no sign-in. Sign in only to change it.</p>
      ${ctx.error ? `<div class="banner bad" style="margin:0">${esc(ctx.error)}</div>` : ""}
      <label class="fld">Username<input type="text" id="loginName" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(ctx.login || "")}"></label>
      <label class="fld">Password<span class="pw"><input type="password" id="loginPassword" autocomplete="current-password"><button type="button" class="pw-eye" data-act="toggle-password" aria-label="Show password">${icon("eye")}</button></span></label>
      <button class="btn pri wide" data-act="login-password" ${ctx.busy ? "disabled" : ""}>${ctx.busy ? "Signing in…" : "Sign in"}</button>
      ${ctx.demo ? `<p class="small muted" style="margin:0">Practice copy: main admin <code>head</code>, admin <code>admin</code> — the password of both is <code>practice1</code>.</p>` : ""}`,
    foot: `<button class="btn ghost" onclick="closeDlg()">Close</button>`,
  };
}

export function accountDialog(ctx) {
  const role = ctx.role === "owner" ? "Main admin · full control" : "Administrator";
  return {
    title: "Your account",
    body: `<div class="person big">${ctx.user?.photo ? `<img class="avatar" src="${esc(ctx.user.photo)}" alt="">` : `<span class="avatar">${esc((ctx.user?.name || "A").slice(0, 1).toUpperCase())}</span>`}
      <div><b>${esc(ctx.user?.name || "")}</b><small>${esc(ctx.user?.login || ctx.user?.email || "")}</small><small>${role}</small></div></div>
      <div class="stack">
        <button class="btn wide" data-act="goto-access">${icon("key")}${ctx.role === "owner" ? "Manage admin logins" : "My login"}</button>
        ${ctx.user?.usesPassword ? `<button class="btn wide" data-act="change-password">${icon("lock")}Change password</button>` : ""}
        <button class="btn wide danger" data-act="logout">${icon("logout")}Sign out</button>
      </div>`,
    foot: `<button class="btn ghost" onclick="closeDlg()">Close</button>`,
  };
}
