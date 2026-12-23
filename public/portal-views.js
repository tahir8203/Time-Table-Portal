/* Timetable Office — screen shell and reading views.
   Runs after the portal's own script and before the online module.
   View logic only: nothing here changes timetable data or the printed sheets. */
(function () {
  'use strict';
  var w = window, d = document;
  function $(id) { return d.getElementById(id); }
  var esc = w.esc;

  /* ------------------------------------------------------------------ icons */
  var PATHS = {
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
    table: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM3 9h18M3 15h18M9 3v18',
    people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
    shieldcheck: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
    cloud: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9z',
    history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2',
    sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
    spark: 'M12 3l1.9 5.6 5.6 1.9-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9zM19 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
    printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
    help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
    lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4',
    key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    plus: 'M12 5v14M5 12h14',
    edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    copy: 'M9 9h11a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
    eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    eyeoff: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22',
    trash: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6',
    more: 'M12 5h.01M12 12h.01M12 19h.01',
    check: 'M20 6 9 17l-5-5',
    send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
    refresh: 'M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15',
    bookmark: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
    undo: 'M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13',
    menu: 'M3 12h18M3 6h18M3 18h18',
    sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42',
    moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
    left: 'M15 18l-6-6 6-6', right: 'M9 18l6-6-6-6', down: 'M6 9l6 6 6-6',
    layers: 'M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
    pulse: 'M22 12h-4l-3 9L9 3l-3 9H2',
    x: 'M18 6 6 18M6 6l12 12',
    coffee: 'M18 8h1a4 4 0 0 1 0 8h-1M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4zM6 1v3M10 1v3M14 1v3',
    bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
    info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
    phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 18h.01',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'
  };
  var GOOGLE = '<svg class="ic ic-fill" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>';
  function icon(name) {
    if (name === 'google') return GOOGLE;
    return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + (PATHS[name] || PATHS.calendar) + '"/></svg>';
  }
  w.icon = icon;

  /* The school mark: GES 53/2-L on the indigo waves. */
  function logoMark() {
    return '<svg class="logo" viewBox="0 0 64 64" role="img" aria-label="GES 53/2-L"><defs>' +
      '<linearGradient id="lgA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5B52F0"/><stop offset="1" stop-color="#3B2FC9"/></linearGradient>' +
      '<linearGradient id="lgB" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8B5CF6"/><stop offset="1" stop-color="#E879F9"/></linearGradient>' +
      '<clipPath id="lgC"><rect width="64" height="64" rx="15"/></clipPath></defs><g clip-path="url(#lgC)">' +
      '<rect width="64" height="64" fill="url(#lgA)"/>' +
      '<path fill="#5CC8FA" d="M-40 55C-10 41 40 47 104 26V104H-40z"/>' +
      '<path fill="url(#lgB)" d="M-40 60C-8 47 42 52 104 33V104H-40z"/>' +
      '<path fill="#1B1670" d="M-40 66C-8 54 42 59 104 41V104H-40z"/>' +
      '<text x="32" y="24" text-anchor="middle" font-size="19" font-weight="800" fill="#fff" letter-spacing=".6" font-family="Segoe UI,Roboto,Arial,sans-serif">GES</text>' +
      '<text x="32" y="38.5" text-anchor="middle" font-size="12.5" font-weight="700" fill="#fff" font-family="Segoe UI,Roboto,Arial,sans-serif">53/2-L</text>' +
      '</g></svg>';
  }

  /* ---------------------------------------------------------------- helpers */
  function portal() {
    if (w.CloudPortal && w.CloudPortal.info) return w.CloudPortal.info();
    return { role: 'viewer', isAdmin: false, canEdit: false, user: null, demo: false, ready: false, loadState: 'loading', status: { kind: 'busy', text: 'Opening…' }, active: null, preview: false };
  }
  function canEdit() { return !!w.CAN_EDIT; }
  function ready() { return !!w.PORTAL_READY; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(date) { return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()); }
  function todayIso() { return isoOf(new Date()); }
  function shiftIso(iso, by) { var p = iso.split('-'), x = new Date(+p[0], +p[1] - 1, +p[2]); x.setDate(x.getDate() + by); return isoOf(x); }
  function longDate(iso) {
    var p = iso.split('-'), x = new Date(+p[0], +p[1] - 1, +p[2]);
    return new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(x);
  }
  function pref(key, value) {
    try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch (e) { /* private mode */ }
    return null;
  }
  function timeOf(day, p) { var pr = w.S.timing.periods[p - 1]; return pr ? (day === 'fri' ? (pr.fri || '') : pr.mt) : ''; }
  function parseRange(text) {
    var m = /(\d{1,2})[:.](\d{2})\s*([ap]m)?\s*(?:-|–|—|to)\s*(\d{1,2})[:.](\d{2})\s*([ap]m)?/i.exec(String(text || ''));
    if (!m) return null;
    function mins(h, mm, ap) {
      h = +h;
      if (ap) { ap = ap.toLowerCase(); if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; }
      else if (h < 7) h += 12;                       // a school day: 1:00 means 13:00
      return h * 60 + (+mm);
    }
    var a = mins(m[1], m[2], m[3]), b = mins(m[4], m[5], m[6]);
    return b > a ? { start: a, end: b } : null;
  }
  function startText(text) { return String(text || '').split(/\s*(?:-|–|—|to)\s*/)[0]; }

  /* What is happening in school at this minute. */
  function nowInfo() {
    var S = w.S, day = w.dayCode(todayIso()), now = new Date(), minute = now.getHours() * 60 + now.getMinutes();
    if (!day) return { state: 'weekend' };
    var slots = [], t = S.timing;
    if (t.assembly) { var at = day === 'fri' ? (t.assembly.fri || t.assembly.mt) : t.assembly.mt, a = parseRange(at); if (a) slots.push({ kind: 'assembly', label: t.assembly.label || 'Assembly', r: a, text: at }); }
    for (var p = 1; p <= w.NP(); p++) {
      if (!w.dayPeriodRuns(day, p)) continue;
      var r = parseRange(timeOf(day, p)); if (r) slots.push({ kind: 'period', p: p, label: 'Period ' + p, r: r, text: timeOf(day, p) });
    }
    if (!slots.length) return { state: 'unknown', day: day };
    slots.sort(function (x, y) { return x.r.start - y.r.start; });
    var first = slots[0], last = slots[slots.length - 1], cur = null, next = null;
    slots.forEach(function (s) { if (minute >= s.r.start && minute < s.r.end && (!cur || s.kind === 'period')) cur = s; });
    slots.forEach(function (s) { if (!next && s.r.start > minute && s.kind === 'period') next = s; });
    if (minute < first.r.start) return { state: 'before', day: day, next: first };
    if (minute >= last.r.end) return { state: 'after', day: day };
    return { state: cur ? 'during' : 'gap', day: day, cur: cur, next: next };
  }
  function nowPeriod() { var n = nowInfo(); return n.state === 'during' && n.cur.kind === 'period' ? n.cur.p : 0; }

  /* ------------------------------------------------------------ home pieces */
  function nowCard() {
    var n = nowInfo(), label = 'Right now', title = '', line = '', next = '';
    if (n.state === 'weekend') { label = 'Today'; title = 'No school today'; line = 'Classes start again on Monday.'; }
    else if (n.state === 'unknown') return '';
    else if (n.state === 'before') { label = 'Today'; title = 'School starts at ' + startText(n.next.text); line = n.next.kind === 'assembly' ? n.next.label + ' comes first' : 'Period ' + n.next.p + ' comes first'; }
    else if (n.state === 'after') { label = 'Today'; title = 'The school day is over'; line = 'See you tomorrow.'; }
    else if (n.state === 'gap') { title = 'Between periods'; if (n.next) next = 'Next: ' + n.next.label + ' at ' + startText(n.next.text); }
    else {
      title = n.cur.label; line = n.cur.text || '';
      if (n.next) next = 'Next: ' + n.next.label + ' at ' + startText(n.next.text);
      else next = 'Last period of the day';
    }
    return '<div class="now"><span class="now-label">' + (label === 'Right now' ? '<i class="pulse"></i>' : '') + esc(label) + '</span><b class="now-title">' + esc(title) + '</b>' +
      (line ? '<span class="now-line">' + esc(line) + '</span>' : '') + (next ? '<span class="now-next">' + esc(next) + '</span>' : '') + '</div>';
  }
  function coverRows(iso) {
    var S = w.S, day = (S.cover || {})[iso] || {};
    return w.coverNeeds(iso).map(function (n) { return { p: n.p, c: n.c, s: n.s, absent: n.absent, by: day[n.c + '|' + n.p] || '' }; });
  }
  function todayPanel() {
    var iso = todayIso(), code = w.dayCode(iso), away = code ? w.leaveOf(iso) : [];
    var head = '<h2 class="section-title">Today<span class="count soft">' + esc(longDate(iso)) + '</span></h2>';
    if (!code) return head + '<div class="card"><div class="body quiet">' + icon('calendar') + '<div><b>No school today</b><span>The timetable runs Monday to Friday.</span></div></div></div>';
    if (!away.length) return head + '<div class="card"><div class="body quiet ok">' + icon('shieldcheck') + '<div><b>Everyone is in today</b><span>No teacher is marked on leave, so every class follows the normal timetable.</span></div>' +
      (canEdit() ? '<button class="btn sm" data-go="cover">Record leave</button>' : '') + '</div></div>';
    var rows = coverRows(iso), open = rows.filter(function (r) { return !r.by; }).length;
    var list = rows.slice(0, 6).map(function (r) {
      return '<li><span class="pnum">P' + r.p + '</span><span><b>' + esc(w.cname(r.c)) + '</b> · ' + esc(w.sname(r.s)) + '</span>' +
        (r.by ? '<span class="chip ok">' + esc(w.tname(r.by)) + '</span>' : '<span class="chip warn">Not arranged yet</span>') + '</li>';
    }).join('');
    return head + '<div class="card"><h2>' + icon('shield') + 'Leave and cover <span class="hint">' + away.length + ' on leave · ' + (rows.length - open) + ' of ' + rows.length + ' periods covered</span>' +
      '<span class="spacer"></span><button class="btn sm" data-go="today">See the whole day</button></h2>' +
      '<div class="body"><div class="chips">' + away.map(function (id) { return '<span class="chip bad">' + esc(w.tname(id)) + ' · on leave</span>'; }).join('') + '</div>' +
      (rows.length ? '<ul class="coverlist">' + list + '</ul>' + (rows.length > 6 ? '<p class="small muted" style="margin:8px 0 0">…and ' + (rows.length - 6) + ' more periods.</p>' : '') : '<p class="small muted" style="margin:10px 0 0">Their periods do not run today.</p>') +
      '</div></div>';
  }
  function finder() {
    var S = w.S;
    var classes = S.classes.map(function (c) { return '<button class="pick" data-go="classes" data-class="' + esc(c.id) + '">' + esc(c.name) + '</button>'; }).join('');
    var teachers = S.teachers.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>'; }).join('');
    return '<h2 class="section-title">Find a timetable</h2><div class="card"><div class="body finder">' +
      '<div><span class="eyebrow dark">By class</span><div class="picks">' + classes + '</div></div>' +
      '<div><span class="eyebrow dark">By teacher</span><label class="fld"><select id="finderTeacher"><option value="">Choose a teacher…</option>' + teachers + '</select></label></div>' +
      '</div></div>';
  }
  function bindHome(node) {
    var select = node.querySelector('#finderTeacher');
    if (select) select.onchange = function () { if (select.value) { SELT = select.value; pref('timetable-teacher', SELT); w.go('teachers'); } };
  }

  /* -------------------------------------------- one class / one teacher view */
  var SELC = pref('timetable-class') || '', SELT = pref('timetable-teacher') || '', TDATE = todayIso();
  function dayTabs() {
    var today = w.dayCode(todayIso());
    return '<div class="seg days" role="tablist" aria-label="Weekday">' + w.WEEKDAYS.map(function (x) {
      return '<button data-vday="' + x.id + '" class="' + (x.id === w.VIEWDAY ? 'on' : '') + (x.id === today ? ' today' : '') + '">' + x.short + '</button>';
    }).join('') + '</div>';
  }
  function lessonRow(o) {
    var tag = o.slot && canEdit() ? 'button' : 'div';
    return '<' + tag + ' class="lesson' + (o.now ? ' is-now' : '') + (o.free ? ' is-free' : '') + (o.kind ? ' is-' + o.kind : '') + '"' +
      (tag === 'button' ? ' type="button" data-slot="' + esc(o.slot) + '" data-p="' + o.p + '"' : '') + '>' +
      '<span class="lesson-p">' + (o.kind ? icon(o.kind === 'break' ? 'coffee' : 'bell') : '<small>Period</small><b>' + o.p + '</b>') + '</span>' +
      '<span class="lesson-main"><b>' + esc(o.title) + '</b>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + (o.extra || '') + '</span>' +
      '<span class="lesson-time">' + esc(o.time || '') + (o.now ? '<i class="chip ok solid">Now</i>' : '') + '</span>' +
      (tag === 'button' ? '<span class="lesson-go">' + icon('edit') + '</span>' : '') + '</' + tag + '>';
  }
  function fixedRows(day, afterPeriod) {
    var t = w.S.timing, out = '';
    if (afterPeriod === 0 && t.assembly) {
      var at = day === 'fri' ? (t.assembly.fri || '') : t.assembly.mt;
      if (at) out += lessonRow({ kind: 'assembly', title: t.assembly.label || 'Assembly', time: at });
    }
    if (afterPeriod > 0 && Number(t.breakAfter) === afterPeriod && t.brk) {
      var bt = day === 'fri' ? (t.brk.fri || '') : t.brk.mt;
      if (bt) out += lessonRow({ kind: 'break', title: 'Break', time: bt });
    }
    return out;
  }
  function vOne(teacher) {
    var S = w.S, items = teacher ? S.teachers : S.classes, sel = teacher ? SELT : SELC, day = w.VIEWDAY;
    if (!items.some(function (x) { return x.id === sel; })) sel = items[0] ? items[0].id : '';
    if (teacher) SELT = sel; else SELC = sel;
    var item = items.filter(function (x) { return x.id === sel; })[0];
    var isToday = w.dayCode(todayIso()) === day, iso = todayIso(), nowP = isToday ? nowPeriod() : 0;
    var coverToday = isToday ? ((S.cover || {})[iso] || {}) : {}, away = isToday ? w.leaveOf(iso) : [];
    var a = w.analyse(day), rows = fixedRows(day, 0), count = 0, free = 0, p, e, got;

    var head = '<div class="phead"><div><h1>' + (teacher ? 'One teacher' : 'One class') + '</h1><div class="note">' +
      (teacher ? 'Choose a teacher to see every period of the week.' : 'Choose a class to see every period of the week.') +
      (canEdit() ? ' Tap a lesson to change it.' : '') + '</div></div></div>';
    var picks = '<div class="picks scroll" role="tablist">' + items.map(function (x) {
      return '<button class="pick' + (x.id === sel ? ' on' : '') + '" data-pick="' + (teacher ? 'teacher' : 'class') + '" data-id="' + esc(x.id) + '">' + esc(x.name) + '</button>';
    }).join('') + '</div>';
    if (!item) return head + '<div class="empty">' + icon('calendar') + '<b>Nothing to show yet</b></div>';

    if (teacher) {
      for (p = 1; p <= w.NP(); p++) {
        if (!w.dayPeriodRuns(day, p)) continue;
        got = a.byTP[sel + '|' + p] || [];
        var duty = Object.keys(coverToday).filter(function (k) { return coverToday[k] === sel && +k.split('|')[1] === p; });
        if (!got.length && !duty.length) { free++; rows += lessonRow({ p: p, free: true, title: 'Free period', time: timeOf(day, p), now: nowP === p }); }
        got.forEach(function (g) {
          count++;
          rows += lessonRow({ p: p, slot: g.c, title: w.cname(g.c), sub: w.sname(g.s), time: timeOf(day, p), now: nowP === p,
            extra: got.length > 1 ? '<i class="chip bad">Clash</i>' : '' });
        });
        duty.forEach(function (k) {
          var cid = k.split('|')[0], orig = w.cell(cid, p, day);
          rows += lessonRow({ p: p, title: w.cname(cid), sub: orig ? w.sname(orig.s) : '', time: timeOf(day, p), now: nowP === p,
            extra: '<i class="chip info">Cover' + (orig ? ' for ' + esc(w.tname(orig.t)) : '') + '</i>' });
        });
        rows += fixedRows(day, p);
      }
    } else {
      for (p = 1; p <= item.periods; p++) {
        if (!w.dayPeriodRuns(day, p)) continue;
        e = w.cell(sel, p, day);
        var extra = '';
        if (e && away.indexOf(e.t) >= 0) {
          var by = coverToday[sel + '|' + p];
          extra = by ? '<i class="chip info">Today: ' + esc(w.tname(by)) + ' covers</i>' : '<i class="chip warn">Teacher on leave today</i>';
        }
        if (e) count++; else free++;
        rows += lessonRow({ p: p, slot: sel, free: !e, title: e ? w.sname(e.s) : 'No lesson set', sub: e ? w.tname(e.t) : '', time: timeOf(day, p), now: nowP === p, extra: extra });
        rows += fixedRows(day, p);
      }
    }

    var facts = teacher
      ? [item.desig || '', (function () { var ct = S.classes.filter(function (c) { return c.ct === sel; }).map(function (c) { return c.name; }).join(', '); return ct ? 'Class teacher of ' + ct : ''; })()]
      : ['Class teacher ' + w.tname(item.ct), item.periods + ' periods a day'];
    var summary = '<div class="onehead"><div class="avatar big' + (teacher ? '' : ' is-class') + '">' + esc(teacher ? String(item.name).replace(/^(SIR|MISS|MADAM|MR|MRS|MS)\.?\s+/i, '').slice(0, 2).toUpperCase() : String(item.name).slice(0, 5)) + '</div><div><h2>' + esc(item.name) + '</h2><p>' +
      esc(facts.filter(Boolean).join(' · ')) + '</p></div><div class="onestats"><span><b>' + count + '</b>' + (teacher ? 'periods' : 'lessons') + '</span><span><b>' + free + '</b>' + (teacher ? 'free' : 'empty') + '</span></div></div>';
    if (teacher && away.indexOf(sel) >= 0) summary += '<div class="banner warn">' + esc(item.name) + ' is on leave today. Cover is listed under Today’s cover.</div>';

    /* the whole week in one table */
    var week = '<div class="tw"><table class="week"><thead><tr><th>Period</th>' + w.WEEKDAYS.map(function (x) {
      return '<th class="' + (x.id === day ? 'sel' : '') + '">' + x.name + '</th>';
    }).join('') + '</tr></thead><tbody>';
    var analyses = {}; w.WEEKDAYS.forEach(function (x) { analyses[x.id] = w.analyse(x.id); });
    var max = teacher ? w.NP() : item.periods;
    for (p = 1; p <= max; p++) {
      week += '<tr><td class="wp"><b>P' + p + '</b><small>' + esc(S.timing.periods[p - 1].mt) + '</small></td>';
      w.WEEKDAYS.forEach(function (x) {
        var cls = x.id === day ? ' sel' : '';
        if (!w.dayPeriodRuns(x.id, p)) { week += '<td class="off' + cls + '">—</td>'; return; }
        if (teacher) {
          var g = analyses[x.id].byTP[sel + '|' + p] || [];
          week += g.length ? '<td class="' + cls + '">' + g.map(function (y) { return '<b>' + esc(w.cname(y.c)) + '</b><small>' + esc(w.sname(y.s)) + '</small>'; }).join('') + '</td>' : '<td class="free' + cls + '">Free</td>';
        } else {
          var l = w.cell(sel, p, x.id);
          week += l ? '<td class="' + cls + '"><b>' + esc(w.sname(l.s)) + '</b><small>' + esc(w.tname(l.t)) + '</small></td>' : '<td class="free' + cls + '">—</td>';
        }
      });
      week += '</tr>';
    }
    week += '</tbody></table></div>';

    return head + picks + summary +
      '<div class="onegrid"><section class="card"><h2>' + icon('clock') + esc(w.dayTitle(day)) + (isToday ? ' <span class="hint">today</span>' : '') + '<span class="spacer"></span>' + dayTabs() + '</h2><div class="lessons">' + (rows || '<div class="empty small-empty"><b>No periods on this day</b></div>') + '</div></section>' +
      '<section class="card"><h2>' + icon('table') + 'Whole week</h2>' + week + '</section></div>';
  }
  function bindOne() {
    w.bindDayPicker();
    var active = d.querySelector('.picks.scroll .pick.on');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  /* ------------------------------------------------------- today's cover view */
  function vToday() {
    var S = w.S, iso = TDATE, code = w.dayCode(iso), isToday = iso === todayIso();
    var h = '<div class="phead"><div><h1>Leave and cover</h1><div class="note">Who is on leave and who takes their periods. ' +
      (canEdit() ? 'Record leave and arrange cover under Cover for leave.' : 'This list updates by itself when the office changes it.') + '</div></div>' +
      (canEdit() ? '<span class="spacer"></span><button class="btn pri" data-act-local="edit-cover">' + icon('edit') + 'Record leave and cover</button>' : '') + '</div>';
    h += '<div class="bar datebar"><button class="iconbtn" data-tdate="-1" aria-label="Previous day">' + icon('left') + '</button>' +
      '<label class="datepick"><b>' + esc(longDate(iso)) + '</b>' + (isToday ? '<span class="chip ok">Today</span>' : '') + '<input type="date" id="tdDate" value="' + iso + '" aria-label="Choose a date"></label>' +
      '<button class="iconbtn" data-tdate="1" aria-label="Next day">' + icon('right') + '</button>' +
      (isToday ? '' : '<button class="btn sm" data-tdate="0">Today</button>') + '</div>';
    if (!code) return h + '<div class="empty">' + icon('calendar') + '<b>No school on ' + esc(w.dayName(iso)) + '</b><span>The timetable runs Monday to Friday.</span></div>';
    var away = w.leaveOf(iso), rows = coverRows(iso);
    if (!away.length) return h + '<div class="empty ok">' + icon('shieldcheck') + '<b>No teacher is marked on leave</b><span>Every class follows the normal timetable on this day.</span></div>';
    var done = rows.filter(function (r) { return r.by; }).length;
    h += '<div class="card"><h2>' + icon('user') + 'On leave <span class="hint">' + away.length + '</span></h2><div class="body chips">' +
      away.map(function (id) { var t = w.T(id); return '<span class="chip bad">' + esc(w.tname(id)) + (t && t.desig ? ' · ' + esc(t.desig) : '') + '</span>'; }).join('') + '</div></div>';
    h += '<div class="card"><h2>' + icon('shield') + 'Periods to cover <span class="hint">' + done + ' of ' + rows.length + ' arranged</span><span class="spacer"></span>' +
      '<button class="btn sm" data-act-local="print-cover">' + icon('printer') + 'Print the order</button></h2>';
    if (!rows.length) h += '<div class="body muted">Their periods do not run on this day.</div>';
    else {
      h += '<div class="tw"><table class="covertable"><thead><tr><th>Period</th><th>Class</th><th>Subject</th><th>On leave</th><th>Taken by</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        h += '<tr><td><b>P' + r.p + '</b><div class="small muted">' + esc(timeOf(code, r.p)) + '</div></td><td><b>' + esc(w.cname(r.c)) + '</b></td><td>' + esc(w.sname(r.s)) +
          '</td><td class="small">' + esc(w.tname(r.absent)) + '</td><td>' + (r.by ? '<span class="chip ok">' + esc(w.tname(r.by)) + '</span>' : '<span class="chip warn">Not arranged yet</span>') + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    h += '</div>';
    var extra = {}; rows.forEach(function (r) { if (r.by) extra[r.by] = (extra[r.by] || 0) + 1; });
    var ids = Object.keys(extra);
    if (ids.length) h += '<div class="card"><h2>' + icon('people') + 'Extra periods on this day</h2><div class="body chips">' +
      ids.sort(function (x, y) { return extra[y] - extra[x]; }).map(function (id) { return '<span class="chip info">' + esc(w.tname(id)) + ' +' + extra[id] + '</span>'; }).join('') + '</div></div>';
    return h;
  }
  function setDate(iso) { TDATE = iso; w.CDATE = iso; w.CMONTH = iso.slice(0, 7); }
  function bindToday() {
    var input = $('tdDate');
    if (input) input.onchange = function () { if (input.value) { setDate(input.value); w.render(); } };
  }

  /* -------------------------------------------- read-only details of a slot */
  var coreEditSlot = w.editSlot;
  function slotInfo(cid, p) {
    var c = w.C(cid); if (!c) return;
    var rows = w.WEEKDAYS.map(function (x) {
      if (!w.dayPeriodRuns(x.id, p)) return '<tr class="off"><td>' + x.name + '</td><td colspan="3">No period ' + p + '</td></tr>';
      var e = w.cell(cid, p, x.id);
      return '<tr><td>' + x.name + '</td><td class="small muted">' + esc(timeOf(x.id, p)) + '</td><td><b>' + (e ? esc(w.sname(e.s)) : '—') + '</b></td><td>' + (e ? esc(w.tname(e.t)) : '') + '</td></tr>';
    }).join('');
    w.openDlg(esc(c.name) + ' — Period ' + p,
      '<div class="tw"><table class="dayedit"><thead><tr><th>Day</th><th>Time</th><th>Subject</th><th>Teacher</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (portal().preview ? '' : '<p class="small muted" style="margin:0">Only an administrator can change the timetable.</p>'),
      '<button class="btn pri" onclick="closeDlg()">Close</button>');
  }
  w.editSlot = function (cid, p) { return canEdit() ? coreEditSlot(cid, p) : slotInfo(cid, p); };

  /* ------------------------------------------------------- printing (viewers) */
  var coreDoPrint = w.doPrint, corePreview = w.previewPdf;
  function hasToken() { var i = portal(); return !!i.user && !i.demo; }
  function browserPrint(mode) {
    if (w.PortalPlatform && w.PortalPlatform.native) {
      var site = (w.PortalPlatform.portalUrl || '') + '/#print';
      w.openDlg('Printing from the app', '<p style="margin:0">Use <b>Preview</b> to read any sheet here. To print it or save it as a PDF, open the portal in your browser — it needs no sign-in.</p><p class="muted small" style="margin:0">Administrators who are signed in get A4 PDF files straight from the app.</p>',
        '<button class="btn ghost" onclick="closeDlg()">Close</button><a class="btn pri" href="' + esc(site) + '" target="_blank" rel="noopener" onclick="closeDlg()">Open in browser</a>');
      return;
    }
    $('printRoot').innerHTML = w.buildPrint(mode);
    setTimeout(function () { w.print(); }, 80);
  }
  w.addEventListener('afterprint', function () { var root = $('printRoot'); if (root) root.innerHTML = ''; });
  w.doPrint = function (mode) { return hasToken() ? coreDoPrint(mode) : browserPrint(mode); };
  w.previewPdf = function (mode) {
    if (hasToken()) return corePreview(mode);
    var box = $('pvBox'); if (!box) return;
    box.innerHTML = '<div class="sheet-preview">' + w.buildPrint(mode) + '</div>';
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /* ---------------------------------------------------------- the Android app */
  /* The portal publishes /app-version.json beside the app file (written when a new app version is built). */
  var APP_FILE = null;
  function megabytes(size) { var v = size / 1048576; return size > 0 ? (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + ' MB' : ''; }
  function loadAppFile() {
    if (w.PortalPlatform && w.PortalPlatform.native) return;
    try {
      w.fetch('/app-version.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
        if (!data || !(+data.versionCode > 0) || !/^\/[\w./-]+\.apk$/i.test(String(data.apk || ''))) return;
        APP_FILE = { name: String(data.versionName || data.versionCode), apk: String(data.apk), size: +data.size || 0 };
        if (w.VIEW === 'help') w.render();
      }).catch(function () {});
    } catch (e) {}
  }
  function appCard() {
    var platform = w.PortalPlatform || {};
    if (platform.native) {
      var info = platform.appInfo ? platform.appInfo() : {};
      return '<div class="card app-card"><h2>' + icon('phone') + 'This app</h2><div class="body"><div class="app-row"><div>' +
        '<b>Version ' + esc(info.version || '—') + '</b>' +
        (info.latest ? '<span class="chip warn">Version ' + esc(info.latest) + ' is available</span>' : '') +
        '<div class="small muted">The app looks for a newer version each time it opens and offers to install it.</div></div>' +
        '<button class="btn' + (info.latest ? ' pri' : '') + '" type="button" data-act-local="check-update"' + (info.working ? ' disabled' : '') + '>' + icon(info.latest ? 'download' : 'refresh') + (info.working ? 'Downloading…' : info.latest ? 'Update now' : 'Check for updates') + '</button></div></div></div>';
    }
    if (!APP_FILE) return '';
    return '<div class="card app-card"><h2>' + icon('phone') + 'Android app</h2><div class="body"><div class="app-row"><div>' +
      '<b>Timetable Office for Android</b> <span class="chip">Version ' + esc(APP_FILE.name) + (APP_FILE.size ? ' · ' + megabytes(APP_FILE.size) : '') + '</span>' +
      '<div class="small muted">The same timetable on your phone, also without internet. Open the downloaded file and choose Install; after that the app updates itself.</div></div>' +
      '<a class="btn pri" href="' + esc(APP_FILE.apk) + '" download>' + icon('download') + 'Download the app</a></div></div></div>';
  }

  /* ---------------------------------------------------------------- the help */
  w.vHelp = function () {
    var admin = portal().isAdmin;
    var h = '<div class="phead"><div><h1>How to use this portal</h1><div class="note">' +
      (admin ? 'You are signed in as an administrator: everything you change is saved online and shown to everyone.' : 'Anyone can read the timetable here. No sign-in is needed.') + '</div></div></div>';
    h += '<div class="card"><h2>' + icon('eye') + 'Reading the timetable</h2><div class="body"><ol class="steps">' +
      '<li><b>Home</b>Shows the timetable that is in use now, what is happening this period and who is on leave today.</li>' +
      '<li><b>One class / One teacher</b>Pick a class or a teacher to see each day period by period, and the whole week in one table.</li>' +
      '<li><b>All classes / All teachers</b>The complete timetable in one table. Use <i>Fit to screen</i> to see everything without scrolling.</li>' +
      '<li><b>Leave and cover</b>Who is on leave on a date and who takes their periods.</li>' +
      '<li><b>Timetables</b>Each timetable has its own card on the home page: the one <i>in use</i>, any <i>upcoming</i> one with its start date, and the <i>earlier</i> ones.</li>' +
      '</ol></div></div>';
    h += appCard();
    if (!admin) return h + '<div class="card"><h2>' + icon('lock') + 'Changing the timetable</h2><div class="body">Only administrators can change the timetable. Choose <b>Admin sign in</b> at the top and enter your username and password. The school account signs in with Google.</div></div>';
    h += '<div class="card"><h2>' + icon('layers') + 'Timetables and cards</h2><div class="body"><ol class="steps">' +
      '<li><b>One card per timetable</b>Open <i>Timetables</i>. The card marked <i>In use</i> is what everyone sees.</li>' +
      '<li><b>Make the next timetable</b>Choose <i>New timetable</i>. It starts as a copy (or with empty lessons) in its own card and stays hidden while you work on it.</li>' +
      '<li><b>Put it in use</b>Choose <i>Put in use…</i> and pick today or a date. From that day everyone sees the new timetable; the previous one moves to <i>Earlier timetables</i> and stays complete.</li>' +
      '<li><b>Change your mind</b>Before the start date you can change the date, or stop showing the card. Nothing is deleted.</li>' +
      '</ol></div></div>';
    h += '<div class="card"><h2>' + icon('history') + 'Changes and versions</h2><div class="body"><ul class="tight">' +
      '<li><b>Saving is automatic.</b> A few seconds after you stop editing, the change is online. The chip at the top says <i>All changes saved</i>.</li>' +
      '<li><b>Changes</b> lists what was changed, when and by whom, in plain words — lessons, teachers, timings, leave and cover.</li>' +
      '<li><b>View</b> opens any earlier state without touching the current one. <b>Restore</b> brings it back; the state you replace stays in the list.</li>' +
      '<li><b>Save a named version</b> marks an important state, for example “Approved by headmaster”.</li>' +
      '</ul></div></div>';
    h += '<div class="card"><h2>' + icon('grid') + 'Building a timetable</h2><div class="body"><ol class="steps">' +
      '<li><b>Check the roster</b>Open <i>Teachers, classes, subjects</i>. Drag rows to set the order used on screens, CSV files and PDFs.</li>' +
      '<li><b>Check the timings</b>Open <i>Period timings</i>. These times print on every sheet.</li>' +
      '<li><b>Fill the timetable</b>Open <i>All classes</i> and click a cell. Set one lesson for every day, or different lessons for chosen weekdays. Or let <i>Auto-build</i> place the regular lessons.</li>' +
      '<li><b>Fix required periods</b>In <i>Auto-build</i>, choose P1–P8 in the Fixed period column for a lesson that must stay in that slot.</li>' +
      '<li><b>Upper-class subject rule</b>For grade 6 and above the same subject cannot appear twice on one weekday. Existing repeats are outlined in amber.</li>' +
      '<li><b>Watch the health check</b>It lists clashes, empty periods and teachers carrying too much or too little.</li>' +
      '</ol></div></div>';
    h += '<div class="card"><h2>' + icon('shield') + 'Cover for leave</h2><div class="body">Tick who is absent and the portal shares their periods among the teachers who are free, giving the next turn to whoever has done the fewest so far. Use <b>Do not assign cover today</b> to keep a teacher out of the extra periods on a date. Everyone sees the result under <i>Leave and cover</i>.</div></div>';
    h += '<div class="card"><h2>' + icon('key') + 'Who can change the timetable</h2><div class="body"><ul class="tight">' +
      '<li><b>The school account</b> signs in with Google. It adds and removes admin logins and can delete a timetable for good.</li>' +
      '<li><b>Admin logins</b> use a username and password. They can edit, publish, record leave and restore versions.</li>' +
      '<li>Everyone else reads the published timetable without signing in.</li></ul></div></div>';
    h += '<div class="card"><h2>' + icon('info') + 'If something looks wrong</h2><div class="body"><ul class="tight">' +
      '<li><b>A cell is red</b> — a teacher is booked in two classes at once on at least one weekday.</li>' +
      '<li><b>Auto-build cannot find an arrangement</b> — read <i>Where Auto-build gets stuck</i>; it names the blocked class, period and teacher rule.</li>' +
      '<li><b>The chip says “Not saved”</b> — check the internet connection; your edits stay on this screen and save when the connection returns.</li>' +
      '<li><b>A wrong change was made</b> — open <i>Changes</i>, find the earlier state and choose <i>Restore</i>.</li></ul></div></div>';
    return h;
  };

  /* -------------------------------------------------------------- navigation */
  var CLOUD = ['home', 'cloud', 'history', 'access'];
  var OWN = ['classes', 'teachers', 'today'];
  var ADMIN_ONLY = ['cloud', 'history', 'access', 'dash'];
  var EDIT_ONLY = ['gen', 'setup', 'time', 'cover'];
  var TITLES = { home: 'Home', classes: 'One class', teachers: 'One teacher', grid: 'All classes', tw: 'All teachers', per: 'One period', today: 'Leave and cover',
    cover: 'Cover for leave', cloud: 'Timetables', history: 'Changes', dash: 'Health check', gen: 'Auto-build', setup: 'Teachers, classes, subjects', time: 'Period timings',
    print: 'Print and export', help: 'How to use this', access: 'Admin access' };
  function navDef() {
    var info = portal(), admin = info.isAdmin, edit = canEdit();
    var def = [['', [['home', 'Home', 'home']]],
      ['Timetable', [['classes', 'One class', 'calendar'], ['teachers', 'One teacher', 'user'], ['grid', 'All classes', 'grid'], ['tw', 'All teachers', 'people'], ['per', 'One period', 'clock']]],
      ['Daily', edit ? [['cover', 'Cover for leave', 'shield'], ['today', 'Leave and cover list', 'calendar']] : [['today', 'Leave and cover', 'shield']]]];
    if (admin) def.push(['Manage', [['cloud', 'Timetables', 'layers'], ['history', 'Changes', 'history'], ['dash', 'Health check', 'pulse']]]);
    if (edit) def.push(['Build', [['gen', 'Auto-build', 'spark'], ['setup', 'Teachers, classes, subjects', 'sliders'], ['time', 'Period timings', 'clock']]]);
    var last = [['print', 'Print and export', 'printer'], ['help', 'How to use this', 'help']];
    if (admin) last.unshift(['access', 'Admin access', 'key']);
    def.push(['More', last]);
    return def;
  }
  function allowed(v) {
    var info = portal();
    if (!TITLES[v]) v = 'home';
    if (ADMIN_ONLY.indexOf(v) >= 0 && !info.isAdmin) return 'home';
    if (EDIT_ONLY.indexOf(v) >= 0 && !canEdit()) return v === 'cover' && ready() ? 'today' : 'home';
    if (!ready() && CLOUD.indexOf(v) < 0 && v !== 'help') return 'home';
    return v;
  }
  w.drawNav = function () {
    var nav = $('nav'); if (!nav) return;
    var h = '';
    navDef().forEach(function (group) {
      if (group[0]) h += '<b>' + group[0] + '</b>';
      group[1].forEach(function (it) {
        var off = allowed(it[0]) !== it[0];
        h += '<button data-v="' + it[0] + '" class="' + (w.VIEW === it[0] ? 'on' : '') + '"' + (off ? ' disabled' : '') + (w.VIEW === it[0] ? ' aria-current="page"' : '') + '><span class="ic-wrap">' + icon(it[2]) + '</span>' + it[1] + '</button>';
      });
    });
    nav.innerHTML = h;
    [].forEach.call(nav.querySelectorAll('button'), function (b) { b.onclick = function () { w.go(b.dataset.v); }; });
    var bar = $('tabBar');
    if (bar) {
      var edit = canEdit();
      var tabs = [['home', 'Home', 'home'], ['classes', 'Classes', 'calendar'], ['teachers', 'Teachers', 'people'], [edit ? 'cover' : 'today', 'Cover', 'shield'], ['__more', 'More', 'menu']];
      var main = ['home', 'classes', 'teachers', edit ? 'cover' : 'today'];
      bar.innerHTML = tabs.map(function (t) {
        var on = t[0] === w.VIEW || (t[0] === '__more' && main.indexOf(w.VIEW) < 0);
        return '<button data-tab="' + t[0] + '" class="' + (on ? 'on' : '') + '"' + (on ? ' aria-current="page"' : '') + '>' + icon(t[2]) + '<span>' + t[1] + '</span></button>';
      }).join('');
    }
  };
  function drawer(open) { d.body.classList.toggle('drawer-open', !!open); }
  w.go = function (v, quiet) {
    w.VIEW = allowed(v);
    drawer(false);
    w.render();
    if (!quiet) w.scrollTo(0, 0);
    try { history.replaceState(null, '', w.VIEW === 'home' ? location.pathname + location.search : '#' + w.VIEW); } catch (e) { /* file:// */ }
  };

  /* -------------------------------------------------------------- the chrome */
  var NOTES = {
    grid: 'Every class for the whole week. Tap a lesson to see each weekday.',
    tw: 'Every teacher’s periods and free periods. Choose a weekday.',
    per: 'Every class in a single period, and who is free.',
    print: 'Print any sheet, or save it as a PDF from your browser’s print window. Sheets are bold black and white, one timetable per page.'
  };
  function paintChrome() {
    var info = portal(), status = info.status || { kind: 'busy', text: '' };
    var chip = $('statusChip');
    if (chip) { chip.className = 'status is-' + status.kind; chip.innerHTML = '<i></i><span>' + esc(status.text) + '</span>'; chip.title = info.active ? info.active.name : ''; }
    var account = $('accountBtn');
    if (account) {
      if (info.isAdmin && info.user) {
        account.className = 'account is-in';
        account.innerHTML = '<span class="avatar">' + esc(String(info.user.name || info.user.login || 'A').slice(0, 1).toUpperCase()) + '</span><span class="account-text"><b>' + esc(info.user.name || info.user.login || 'Administrator') + '</b><small>' + (info.role === 'owner' ? 'School account' : 'Administrator') + '</small></span>';
        account.setAttribute('aria-label', 'Your account');
      } else {
        account.className = 'account';
        account.innerHTML = icon('lock') + '<span class="account-text"><b><span class="wide-word">Admin </span>sign in</b></span>';
        account.setAttribute('aria-label', 'Admin sign in');
      }
    }
    var sub = $('brandSub');
    if (sub) sub.textContent = info.demo ? 'Timetable Office · practice copy' : 'Timetable Office';
    var theme = $('themeToggle');
    if (theme) { var dark = d.documentElement.getAttribute('data-theme') === 'dark'; theme.innerHTML = icon(dark ? 'sun' : 'moon'); theme.setAttribute('aria-label', dark ? 'Switch to light colours' : 'Switch to dark colours'); theme.title = dark ? 'Light colours' : 'Dark colours'; }
    d.title = (TITLES[w.VIEW] || 'Timetable') + ' — GES 53/2-L Timetable Office';
    w.drawNav();
  }
  function decorate(view) {
    var pane = $('pane');
    if (!canEdit()) {
      var note = pane.querySelector('.phead .note');
      if (note && NOTES[view]) note.textContent = NOTES[view];
      if (view === 'print' && !hasToken()) {
        [].forEach.call(pane.querySelectorAll('[data-pm]'), function (b) { b.textContent = 'Print / save as PDF'; });
        var cards = pane.querySelectorAll('.card > h2');
        if (cards[0]) cards[0].textContent = 'Sheets';
      }
    }
    var h1 = pane.querySelector('.phead h1');
    if (h1 && view === 'grid') h1.textContent = 'All classes';
    if (h1 && view === 'tw') h1.textContent = 'All teachers';
    if (h1 && view === 'dash') h1.textContent = 'Health check';
  }

  var coreRender = w.render;
  w.render = function () {
    var v = allowed(w.VIEW); w.VIEW = v;
    var pane = $('pane');
    pane.dataset.view = v;
    pane.classList.toggle('is-wide', v === 'grid' || v === 'tw');
    if (CLOUD.indexOf(v) >= 0) {
      pane.innerHTML = '<div id="cloudMount" class="mount"></div>';
      if (w.CloudPortal) w.CloudPortal.mount($('cloudMount'), v);
      else $('cloudMount').innerHTML = '<section class="hero hero-loading"><div class="hero-in"><span class="eyebrow">Timetable Office</span><h1>GES 53/2-L Okara</h1><p>Getting the latest timetable…</p></div></section>';
      if (w.ScreenLayout) w.ScreenLayout.update();
    } else if (OWN.indexOf(v) >= 0) {
      w.ensureCatalogSync(w.S); w.ensureClassOrder(w.S);
      if (v === 'today') { pane.innerHTML = vToday(); bindToday(); }
      else { pane.innerHTML = vOne(v === 'teachers'); bindOne(); }
      if (w.ScreenLayout) w.ScreenLayout.update();
    } else {
      coreRender();
      decorate(v);
    }
    paintChrome();
  };

  /* Called by the online module whenever sign-in, saving or the open timetable changes. */
  var pendingView = (location.hash || '').replace(/^#/, '');
  w.PortalShell = {
    sync: function (opts) {
      if (pendingView && ready() && allowed(pendingView) === pendingView) { var target = pendingView; pendingView = ''; if (target !== w.VIEW) { w.go(target, true); return; } }
      var a = allowed(w.VIEW);
      if (a !== w.VIEW) { w.go(a, true); return; }
      if (opts && opts.chromeOnly) { paintChromeLight(); return; }
      paintChrome();
    },
    logo: logoMark
  };
  /* During typing we only refresh the status chip, so menus and focus stay put. */
  function paintChromeLight() {
    var info = portal(), status = info.status || { kind: 'busy', text: '' }, chip = $('statusChip');
    if (chip) { chip.className = 'status is-' + status.kind; chip.innerHTML = '<i></i><span>' + esc(status.text) + '</span>'; }
  }
  w.PortalViews = { nowCard: nowCard, todayPanel: todayPanel, finder: finder, bindHome: bindHome };

  /* ------------------------------------------------------------------ clicks */
  d.addEventListener('click', function (event) {
    var el = event.target.closest ? event.target.closest('[data-go],[data-pick],[data-tdate],[data-slot],[data-tab],[data-act-local],#themeToggle,#drawerScrim,#menuButton') : null;
    if (!el) return;
    if (el.id === 'themeToggle') { w.applyTheme(d.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); paintChrome(); return; }
    if (el.id === 'drawerScrim') { drawer(false); return; }
    if (el.id === 'menuButton') { drawer(!d.body.classList.contains('drawer-open')); return; }
    if (el.dataset.tab) { if (el.dataset.tab === '__more') drawer(!d.body.classList.contains('drawer-open')); else w.go(el.dataset.tab); return; }
    if (el.dataset.go) {
      if (el.tagName === 'A') event.preventDefault();
      if (el.dataset.class) { SELC = el.dataset.class; pref('timetable-class', SELC); }
      if (el.dataset.go === 'today') setDate(todayIso());
      w.go(el.dataset.go); return;
    }
    if (el.dataset.pick) {
      if (el.dataset.pick === 'teacher') { SELT = el.dataset.id; pref('timetable-teacher', SELT); } else { SELC = el.dataset.id; pref('timetable-class', SELC); }
      w.render(); return;
    }
    if (el.dataset.tdate !== undefined) { var by = +el.dataset.tdate; setDate(by ? shiftIso(TDATE, by) : todayIso()); w.render(); return; }
    if (el.dataset.slot) { w.editSlot(el.dataset.slot, +el.dataset.p); return; }
    if (el.dataset.actLocal === 'edit-cover') { w.CDATE = TDATE; w.CMONTH = TDATE.slice(0, 7); w.go('cover'); return; }
    if (el.dataset.actLocal === 'check-update') { if (w.PortalPlatform && w.PortalPlatform.checkForUpdate) w.PortalPlatform.checkForUpdate(); return; }
    if (el.dataset.actLocal === 'print-cover') { w.CDATE = TDATE; w.CMONTH = TDATE.slice(0, 7); w.doPrint('coverday'); }
  });
  w.addEventListener('hashchange', function () { var v = (location.hash || '').replace(/^#/, '') || 'home'; if (v !== w.VIEW && TITLES[v]) w.go(v, true); });
  d.addEventListener('keydown', function (event) { if (event.key === 'Escape') drawer(false); });

  /* Dialogs: mark them up for screen readers and keep focus inside. */
  var coreOpenDlg = w.openDlg;
  w.openDlg = function () {
    coreOpenDlg.apply(null, arguments);
    var dlg = $('dlg'); dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
    [].forEach.call(dlg.querySelectorAll('select[id^="edS_"]'), function (x) { x.setAttribute('aria-label', x.id.slice(4) + ' subject'); });
    [].forEach.call(dlg.querySelectorAll('select[id^="edT_"]'), function (x) { x.setAttribute('aria-label', x.id.slice(4) + ' teacher'); });
  };

  /* ------------------------------------------------------------------- start */
  var brand = $('brandMark'); if (brand) brand.innerHTML = logoMark();
  loadAppFile();
  var weekday = w.dayCode(todayIso()); w.VIEWDAY = weekday || 'mon';
  w.VIEW = 'home';
  w.render();
  /* keep "Right now" and the highlighted period fresh */
  setInterval(function () {
    if (d.hidden || !ready() || d.getElementById('scrim').classList.contains('on')) return;
    if (/INPUT|SELECT|TEXTAREA/.test((d.activeElement || {}).tagName || '') || d.querySelector('details.menu[open]')) return;
    if (w.VIEW === 'home' || w.VIEW === 'classes' || w.VIEW === 'teachers') { var y = w.scrollY; w.render(); w.scrollTo(0, y); }
  }, 60000);
})();
