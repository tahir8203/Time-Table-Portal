/* Practice data layer: the same interface as backend-firebase.js, kept in this
   browser only. It is used when Firebase is not configured, and on a developer's
   machine with ?demo=1 so every screen can be tried without touching real data.
   Practice sign-ins:  main admin "head",  admin "admin";  the password of both is "practice1". */
const STORE_KEY = "timetable-practice-v2";
/* The account the practice timetables belong to. */
const OWNER = { uid: "practice-owner", email: "school@example.org", login: "school@example.org", name: "School account (practice)", photo: "", usesPassword: false };
const HEAD = { uid: "practice-head", login: "head", password: "practice1", name: "Practice main admin" };

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function now() { return new Date().toISOString(); }
function newId(prefix) { return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`; }

export function createDemoBackend({ seedState, seedLibrary = null, persist = true } = {}) {
  let data = null;
  let user = null;
  const authListeners = new Set();
  const listeners = new Set();

  function load() {
    if (persist) {
      try { const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); if (saved && saved.timetables) { data = saved; withMainAdmin(); return; } } catch { /* start fresh */ }
    }
    data = { config: null, access: { adminUids: ["practice-admin"], admins: { "practice-admin": { login: "admin", name: "Practice admin", addedAt: Date.now() } } }, timetables: {}, versions: {}, logins: { admin: { uid: "practice-admin", password: "practice1", name: "Practice admin" } } };
    const add = (record, id) => {
      const key = id || newId("tt");
      data.timetables[key] = { ownerUid: OWNER.uid, schemaVersion: 11, versionCount: 1, createdAt: now(), updatedAt: now(), ...clone(record) };
      data.versions[key] = [{ id: newId("v"), state: clone(record.state), versionNumber: data.timetables[key].versionCount, reason: "Created", ownerUid: OWNER.uid, createdAt: data.timetables[key].updatedAt }];
      return key;
    };
    withMainAdmin();
    if (Array.isArray(seedLibrary) && seedLibrary.length) {
      seedLibrary.forEach((entry) => { const { id, createTime, updateTime, ...rest } = entry; add(rest, id); });
    } else if (seedState) {
      const school = seedState.meta?.school || "School";
      add({ name: `${school} — ${seedState.meta?.wef || "timetable"}`, school, effectiveFrom: seedState.meta?.wef || "", state: seedState });
    }
    save();
  }
  /* Every practice copy has a main admin login, also one saved before there was such a login. */
  function withMainAdmin() {
    data.logins = data.logins || {};
    data.access = data.access || { adminUids: [], admins: {} };
    if ((data.access.ownerUids || []).length) return;
    if (!data.logins[HEAD.login]) data.logins[HEAD.login] = { uid: HEAD.uid, password: HEAD.password, name: HEAD.name };
    const uid = data.logins[HEAD.login].uid;
    data.access.ownerUids = [uid];
    data.access.adminUids = Array.from(new Set([...(data.access.adminUids || []), uid]));
    data.access.admins = { ...(data.access.admins || {}), [uid]: { uid, login: HEAD.login, name: data.logins[HEAD.login].name, addedAt: Date.now() } };
  }
  function save() {
    if (!persist) return;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch { /* storage full: keep in memory */ }
  }
  function emit() { save(); listeners.forEach((fn) => { try { fn(); } catch (error) { console.error(error); } }); }
  function watch(read, callback) {
    const run = () => setTimeout(() => callback(read()), 0);
    listeners.add(run); run();
    return () => listeners.delete(run);
  }
  function isOwner() { return !!user && (user.uid === OWNER.uid || (data.access.ownerUids || []).includes(user.uid)); }
  function isAdmin() { return isOwner() || (!!user && (data.access.adminUids || []).includes(user.uid)); }
  function requireAdmin() { if (!isAdmin()) { const e = new Error("Missing or insufficient permissions."); e.code = "permission-denied"; throw e; } }
  function requireOwner() { if (!isOwner()) { const e = new Error("Missing or insufficient permissions."); e.code = "permission-denied"; throw e; } }
  function canRead(id) { return isAdmin() || ((data.config?.publicIds || []).includes(id)); }
  function listAll() {
    return Object.keys(data.timetables).map((id) => ({ id, ...clone(data.timetables[id]) })).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }
  function setUser(next) { user = next; authListeners.forEach((fn) => setTimeout(() => fn(user ? { ...user } : null), 0)); }

  load();
  try { const remembered = JSON.parse(sessionStorage.getItem(`${STORE_KEY}-user`) || "null"); if (remembered) user = remembered; } catch { /* signed out */ }
  const remember = () => { try { sessionStorage.setItem(`${STORE_KEY}-user`, JSON.stringify(user)); } catch { /* ignore */ } };

  return {
    kind: "demo",
    libraryUid: OWNER.uid,
    reset() { try { localStorage.removeItem(STORE_KEY); sessionStorage.removeItem(`${STORE_KEY}-user`); } catch { /* ignore */ } },
    /* The practice copy publishes its newest timetable straight away. */
    ensureConfig(make) { if (!data.config) { data.config = { ...make(listAll()), updatedAt: now() }; save(); } },

    onAuth(callback) { authListeners.add(callback); setTimeout(() => callback(user ? { ...user } : null), 0); return () => authListeners.delete(callback); },
    async signInPassword(login, password) {
      const key = String(login || "").trim().toLowerCase();
      const found = data.logins[key];
      if (!found || found.password !== password) { const e = new Error("Wrong username or password."); e.code = "auth/invalid-credential"; throw e; }
      setUser({ uid: found.uid, email: `${key}@practice`, login: key, name: found.name || key, photo: "", usesPassword: true }); remember();
    },
    async signOut() { setUser(null); remember(); },
    async getIdToken() { const e = new Error("PDF files are made by the online portal. This practice copy can print with the browser instead."); e.code = "portal/demo"; throw e; },
    async changeOwnPassword(currentPassword, nextPassword) {
      const entry = user && data.logins[user.login];
      if (!entry || entry.password !== currentPassword) { const e = new Error("The current password is not correct."); e.code = "auth/wrong-password"; throw e; }
      entry.password = nextPassword; save();
    },
    async createAdminLogin(login, password, displayName) {
      requireOwner();
      const key = String(login || "").trim().toLowerCase();
      if (data.logins[key] && data.logins[key].password !== password) { const e = new Error("That username is already in use. Choose another username."); e.code = "portal/login-taken"; throw e; }
      const uid = data.logins[key]?.uid || newId("admin-");
      data.logins[key] = { uid, password, name: displayName || key }; save();
      return { uid, email: `${key}@practice` };
    },

    watchConfig(callback) { return watch(() => (data.config ? clone(data.config) : null), callback); },
    async getConfig() { return data.config ? clone(data.config) : null; },
    async saveConfig(mutate, who) {
      requireAdmin();
      const next = mutate(data.config ? clone(data.config) : null);
      if (!next) return null;
      data.config = { ...clone(next), updatedAt: now(), updatedBy: who || null }; emit();
      return next;
    },
    async getAccess() { requireAdmin(); return clone(data.access); },
    async saveAccess(mutate, who) {
      requireOwner();
      data.access = { ...clone(mutate(clone(data.access))), updatedAt: now(), updatedBy: who || null }; emit();
      return clone(data.access);
    },

    async getTimetable(uid, id) {
      if (!data.timetables[id]) return null;
      if (!canRead(id)) { const e = new Error("Missing or insufficient permissions."); e.code = "permission-denied"; throw e; }
      return { id, ...clone(data.timetables[id]) };
    },
    watchTimetable(uid, id, callback, onError) {
      return watch(() => {
        if (!data.timetables[id]) return null;
        if (!canRead(id)) { onError?.(Object.assign(new Error("Missing or insufficient permissions."), { code: "permission-denied" })); return undefined; }
        return { id, ...clone(data.timetables[id]) };
      }, (value) => { if (value !== undefined) callback(value); });
    },
    watchLibrary(uid, callback, onError) {
      return watch(() => (isAdmin() ? listAll() : undefined), (value) => {
        if (value === undefined) onError?.(Object.assign(new Error("Missing or insufficient permissions."), { code: "permission-denied" }));
        else callback(value);
      });
    },
    async listLibrary() { requireAdmin(); return listAll(); },
    async createTimetable(uid, record, version) {
      requireAdmin();
      const id = newId("tt");
      data.timetables[id] = { ...clone(record), versionCount: 1, createdAt: now(), updatedAt: now() };
      data.versions[id] = [{ id: newId("v"), ...clone(version), versionNumber: 1, createdAt: now() }];
      emit();
      return id;
    },
    async saveTimetable(uid, id, expectedVersion, plan) {
      requireAdmin();
      const current = data.timetables[id];
      if (!current) { const gone = new Error("That timetable no longer exists."); gone.code = "portal/missing"; throw gone; }
      const currentVersion = Number(current.versionCount || 1);
      if (expectedVersion !== null && expectedVersion !== undefined && currentVersion !== expectedVersion) {
        const conflict = new Error("Another device saved a newer version."); conflict.code = "portal/conflict"; conflict.remote = { id, ...clone(current) }; throw conflict;
      }
      const nextVersion = currentVersion + 1;
      const step = plan(clone(current), nextVersion);
      data.timetables[id] = { ...current, ...clone(step.parent), versionCount: nextVersion, updatedAt: now() };
      let versionId = null;
      data.versions[id] = data.versions[id] || [];
      if (step.version?.create) {
        versionId = newId("v");
        data.versions[id].unshift({ id: versionId, ...clone(step.version.create), createdAt: now() });
      } else if (step.version?.id) {
        versionId = step.version.id;
        const entry = data.versions[id].find((v) => v.id === versionId);
        if (entry) Object.assign(entry, clone(step.version.update), { updatedAt: now() });
      }
      emit();
      return { version: nextVersion, versionId };
    },
    async renameTimetable(uid, id, name) { requireAdmin(); if (data.timetables[id]) { data.timetables[id].name = name; emit(); } },
    async deleteTimetable(uid, id) { requireOwner(); delete data.timetables[id]; delete data.versions[id]; emit(); },

    async listVersions(uid, id, { pageSize = 20, after = null } = {}) {
      requireAdmin();
      const all = (data.versions[id] || []).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const start = after ? all.findIndex((v) => v.id === after) + 1 : 0;
      const items = all.slice(start, start + pageSize).map(clone);
      return { items, cursor: start + pageSize < all.length && items.length ? items[items.length - 1].id : null };
    },
    async labelVersion(uid, id, versionId, label, who) {
      requireAdmin();
      const entry = (data.versions[id] || []).find((v) => v.id === versionId);
      if (entry) { entry.label = label; entry.labelledAt = now(); entry.labelledBy = who || null; emit(); }
    },
  };
}
