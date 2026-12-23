/* Plain-language change tracking.
   describeChanges(before, after) compares two saved timetable states and says,
   in words a headmaster would use, what is different. It never changes either
   state. Used for the change history, for save notes and for version previews. */

const DAYS = [["mon", "Mon"], ["tue", "Tue"], ["wed", "Wed"], ["thu", "Thu"], ["fri", "Fri"]];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function byId(list) {
  const map = {};
  (Array.isArray(list) ? list : []).forEach((item) => { if (item && item.id) map[item.id] = item; });
  return map;
}

function same(a, b) {
  return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
}

function niceDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return String(iso || "");
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] || m[2]} ${m[1]}`;
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : (many || one + "s")}`;
}

/* The lesson of one cell on one weekday: {s, t} or null. */
function lessonOn(entry, day) {
  if (!entry) return null;
  if (entry.days && entry.days[day]) return entry.days[day];
  return entry.s && entry.t ? { s: entry.s, t: entry.t } : null;
}

function periodRuns(state, day, p) {
  const period = state && state.timing && state.timing.periods ? state.timing.periods[p - 1] : null;
  if (!period) return false;
  return !(day === "fri" && !period.fri);
}

function dayRunLabel(ids) {
  const pos = {}; const label = {};
  DAYS.forEach(([id, short], i) => { pos[id] = i; label[id] = short; });
  const sorted = ids.slice().sort((a, b) => pos[a] - pos[b]);
  const runs = []; let start = null; let prev = null;
  const push = () => { if (start !== null) runs.push(start === prev ? label[start] : `${label[start]}–${label[prev]}`); };
  sorted.forEach((d) => {
    if (start === null) { start = prev = d; }
    else if (pos[d] === pos[prev] + 1) { prev = d; }
    else { push(); start = prev = d; }
  });
  push();
  return runs.join(", ");
}

export function describeChanges(before, after, options = {}) {
  const limit = options.limit || 60;
  const a = before || {}; const b = after || {};
  const items = [];
  const counts = { lessons: 0, teachers: 0, classes: 0, subjects: 0, timing: 0, leave: 0, cover: 0, plan: 0, settings: 0 };
  const add = (area, text) => { counts[area] += 1; items.push({ area, text }); };

  const tA = byId(a.teachers); const tB = byId(b.teachers);
  const cA = byId(a.classes); const cB = byId(b.classes);
  const sA = byId(a.subjects); const sB = byId(b.subjects);
  const tn = (id) => (tB[id] || tA[id] || {}).name || "—";
  const cn = (id) => (cB[id] || cA[id] || {}).name || "a removed class";
  const sn = (id) => (sB[id] || sA[id] || {}).name || "—";
  const lessonText = (l) => (l ? `${sn(l.s)} (${tn(l.t)})` : "free");

  /* ---- catalogue: teachers, classes, subjects ---- */
  Object.keys(tB).forEach((id) => {
    if (!tA[id]) { add("teachers", `Teacher added: ${tB[id].name}${tB[id].desig ? ` — ${tB[id].desig}` : ""}`); return; }
    const x = tA[id]; const y = tB[id];
    if (x.name !== y.name) add("teachers", `Teacher renamed: ${x.name} → ${y.name}`);
    if ((x.desig || "") !== (y.desig || "")) add("teachers", `${y.name}: designation ${x.desig || "—"} → ${y.desig || "—"}`);
    if (Number(x.max || 8) !== Number(y.max || 8)) add("teachers", `${y.name}: most periods a day ${x.max || 8} → ${y.max || 8}`);
    if (!same(x.unavail || [], y.unavail || [])) add("teachers", `${y.name}: unavailable periods changed`);
  });
  Object.keys(tA).forEach((id) => { if (!tB[id]) add("teachers", `Teacher removed: ${tA[id].name}`); });

  Object.keys(cB).forEach((id) => {
    if (!cA[id]) { add("classes", `Class added: ${cB[id].name}`); return; }
    const x = cA[id]; const y = cB[id];
    if (x.name !== y.name) add("classes", `Class renamed: ${x.name} → ${y.name}`);
    if ((x.ct || "") !== (y.ct || "")) add("classes", `${y.name}: class teacher ${x.ct ? tn(x.ct) : "—"} → ${y.ct ? tn(y.ct) : "—"}`);
    if (Number(x.periods) !== Number(y.periods)) add("classes", `${y.name}: periods a day ${x.periods} → ${y.periods}`);
  });
  Object.keys(cA).forEach((id) => { if (!cB[id]) add("classes", `Class removed: ${cA[id].name}`); });

  Object.keys(sB).forEach((id) => {
    if (!sA[id]) add("subjects", `Subject added: ${sB[id].name}`);
    else if (sA[id].name !== sB[id].name) add("subjects", `Subject renamed: ${sA[id].name} → ${sB[id].name}`);
  });
  Object.keys(sA).forEach((id) => { if (!sB[id]) add("subjects", `Subject removed: ${sA[id].name}`); });

  const order = (list) => (Array.isArray(list) ? list.map((x) => x.id).join(",") : "");
  const sameMembers = (x, y) => Object.keys(x).length === Object.keys(y).length && Object.keys(x).every((k) => y[k]);
  if (sameMembers(tA, tB) && order(a.teachers) !== order(b.teachers)) add("teachers", "Teacher order changed");
  if (sameMembers(cA, cB) && order(a.classes) !== order(b.classes)) add("classes", "Class order changed");

  /* ---- lessons ---- */
  const ttA = a.tt || {}; const ttB = b.tt || {};
  const keys = Array.from(new Set(Object.keys(ttA).concat(Object.keys(ttB))));
  const classPos = {}; (b.classes || a.classes || []).forEach((c, i) => { classPos[c.id] = i; });
  keys.sort((x, y) => {
    const [cx, px] = x.split("|"); const [cy, py] = y.split("|");
    return (classPos[cx] ?? 999) - (classPos[cy] ?? 999) || Number(px) - Number(py);
  });
  keys.forEach((key) => {
    if (same(ttA[key], ttB[key])) return;
    const [cid, pText] = key.split("|"); const p = Number(pText);
    const groups = {};
    DAYS.forEach(([day]) => {
      const was = periodRuns(a, day, p) ? lessonOn(ttA[key], day) : null;
      const now = periodRuns(b, day, p) ? lessonOn(ttB[key], day) : null;
      if (same(was, now)) return;
      const sig = `${lessonText(was)} → ${lessonText(now)}`;
      (groups[sig] = groups[sig] || []).push(day);
    });
    const sigs = Object.keys(groups);
    if (!sigs.length) return;
    sigs.forEach((sig) => {
      const days = groups[sig];
      const everyDay = days.length === DAYS.filter(([day]) => periodRuns(b, day, p) || periodRuns(a, day, p)).length;
      add("lessons", `${cn(cid)} · P${p}${everyDay ? "" : ` (${dayRunLabel(days)})`}: ${sig}`);
    });
  });

  /* ---- timings ---- */
  const pa = (a.timing && a.timing.periods) || []; const pb = (b.timing && b.timing.periods) || [];
  const most = Math.max(pa.length, pb.length);
  for (let i = 0; i < most; i += 1) {
    const x = pa[i]; const y = pb[i];
    if (!x && y) { add("timing", `Period ${i + 1} added (${y.mt || "—"})`); continue; }
    if (x && !y) { add("timing", `Period ${i + 1} removed`); continue; }
    if ((x.mt || "") !== (y.mt || "")) add("timing", `P${i + 1} time: ${x.mt || "—"} → ${y.mt || "—"}`);
    if ((x.fri || "") !== (y.fri || "")) add("timing", `P${i + 1} Friday time: ${x.fri || "no period"} → ${y.fri || "no period"}`);
  }
  if (a.timing && b.timing) {
    if (Number(a.timing.breakAfter || 0) !== Number(b.timing.breakAfter || 0)) add("timing", `Break moved: after P${a.timing.breakAfter || 0} → after P${b.timing.breakAfter || 0}`);
    if (!same(a.timing.brk, b.timing.brk)) add("timing", "Break time changed");
    if (!same(a.timing.assembly, b.timing.assembly)) add("timing", "Assembly time changed");
  }

  /* ---- leave and cover ---- */
  const dates = (x, y) => Array.from(new Set(Object.keys(x || {}).concat(Object.keys(y || {})))).sort();
  dates(a.leave, b.leave).forEach((date) => {
    const was = (a.leave || {})[date] || []; const now = (b.leave || {})[date] || [];
    if (same(was.slice().sort(), now.slice().sort())) return;
    const added = now.filter((id) => was.indexOf(id) < 0).map(tn);
    const removed = was.filter((id) => now.indexOf(id) < 0).map(tn);
    const parts = [];
    if (added.length) parts.push(`${added.join(", ")} marked on leave`);
    if (removed.length) parts.push(`${removed.join(", ")} no longer on leave`);
    add("leave", `Leave on ${niceDate(date)}: ${parts.join("; ")}`);
  });
  dates(a.cover, b.cover).forEach((date) => {
    const was = (a.cover || {})[date] || {}; const now = (b.cover || {})[date] || {};
    if (same(was, now)) return;
    const slots = Array.from(new Set(Object.keys(was).concat(Object.keys(now))));
    const parts = [];
    slots.forEach((slot) => {
      if ((was[slot] || "") === (now[slot] || "")) return;
      const [cid, p] = slot.split("|");
      parts.push(`${cn(cid)} P${p}: ${was[slot] ? tn(was[slot]) : "not covered"} → ${now[slot] ? tn(now[slot]) : "not covered"}`);
    });
    if (parts.length) add("cover", `Cover on ${niceDate(date)}: ${parts.join("; ")}`);
  });
  dates(a.coverExcluded, b.coverExcluded).forEach((date) => {
    const was = (a.coverExcluded || {})[date] || []; const now = (b.coverExcluded || {})[date] || [];
    if (same(was.slice().sort(), now.slice().sort())) return;
    add("cover", `No-cover list for ${niceDate(date)}: ${now.length ? now.map(tn).join(", ") : "cleared"}`);
  });
  const credits = (state) => { const c = (state.coverCredits || {}); return { history: c.history || {}, daily: c.daily || {} }; };
  if (a.coverCredits && b.coverCredits && !same(credits(a), credits(b))) add("cover", "Cover credits updated");

  /* ---- plan, locks, rules, details ---- */
  const lockCount = (state) => Object.keys(state.locks || {}).filter((k) => state.locks[k]).length;
  if (!same(a.locks || {}, b.locks || {})) {
    const x = lockCount(a); const y = lockCount(b);
    add("plan", x === y ? "Locked periods changed" : `Locked periods: ${x} → ${y}`);
  }
  if (a.plan && b.plan && !same(a.plan, b.plan)) {
    const changed = Object.keys(cB).filter((id) => !same((a.plan || {})[id] || [], (b.plan || {})[id] || [])).map(cn);
    if (changed.length) add("plan", `Auto-build lesson plan changed for ${changed.length > 4 ? plural(changed.length, "class", "classes") : changed.join(", ")}`);
  }
  const rule = (state) => { const r = state.rules || {}; return { defaultMax: r.defaultMax }; };
  if (a.rules && b.rules && !same(rule(a), rule(b))) add("settings", "Auto-build rules changed");
  const ma = a.meta || {}; const mb = b.meta || {};
  if ((ma.school || "") !== (mb.school || "")) add("settings", `School name: ${ma.school || "—"} → ${mb.school || "—"}`);
  if ((ma.wef || "") !== (mb.wef || "")) add("settings", `Effective from: ${ma.wef || "—"} → ${mb.wef || "—"}`);
  if ((ma.head || "") !== (mb.head || "")) add("settings", `Headmaster: ${ma.head || "—"} → ${mb.head || "—"}`);

  /* ---- headline ---- */
  const bits = [];
  if (counts.lessons) bits.push(plural(counts.lessons, "lesson change"));
  if (counts.timing) bits.push("period timings");
  if (counts.teachers) bits.push(plural(counts.teachers, "teacher change"));
  if (counts.classes) bits.push(plural(counts.classes, "class change", "class changes"));
  if (counts.subjects) bits.push(plural(counts.subjects, "subject change"));
  if (counts.leave) bits.push(counts.leave === 1 ? "leave for 1 day" : `leave for ${counts.leave} days`);
  if (counts.cover) bits.push(counts.cover === 1 ? "cover updated" : `cover updated (${counts.cover})`);
  if (counts.plan) bits.push("locks / lesson plan");
  if (counts.settings) bits.push("timetable details");
  const summary = bits.length ? bits.join(" · ") : "No visible change";

  return {
    summary,
    counts,
    total: items.length,
    items: items.slice(0, limit),
    more: Math.max(0, items.length - limit),
    empty: items.length === 0,
  };
}

/* Short one-line version used on cards and toasts. */
export function shortSummary(before, after) {
  return describeChanges(before, after, { limit: 1 }).summary;
}

export const AREA_LABELS = {
  lessons: "Lessons", timing: "Timings", teachers: "Teachers", classes: "Classes", subjects: "Subjects",
  leave: "Leave", cover: "Cover", plan: "Plan & locks", settings: "Details",
};
