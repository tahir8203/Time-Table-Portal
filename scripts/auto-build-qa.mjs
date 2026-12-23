import { chromium } from "playwright-core";
import { openPortal } from "./qa-open.mjs";

const baseUrl = process.env.QA_BASE_URL || "http://127.0.0.1:4173";
const browserPath = process.env.LOCAL_CHROME_PATH || "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe";

const browser = await chromium.launch({
  executablePath: browserPath,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await openPortal(page, baseUrl);
  const result = await page.evaluate(() => {
    const timing = {
      assembly: { label: "Assembly", mt: "8:00", fri: "8:00" },
      periods: [{ mt: "8:15", fri: "8:15" }, { mt: "9:00", fri: "9:00" }],
      brk: { mt: "", fri: "" },
      breakAfter: 1,
    };
    S = {
      meta: { school: "QA", head: "", wef: "" }, timing,
      teachers: [
        { id: "t1", name: "ONE", desig: "EST", max: 2, unavail: [] },
        { id: "t2", name: "TWO", desig: "PST", max: 2, unavail: [] },
      ],
      classes: [{ id: "c1", name: "6th", ct: "", periods: 2 }],
      subjects: [{ id: "s1", name: "MATH" }, { id: "s2", name: "ENGLISH" }],
      tt: {}, locks: {}, planLocks: {}, leave: {}, cover: {},
      teacherOrderMode: "grouped", teacherOrderVersion: 1,
      rules: { maxConsecutive: 2, defaultMax: 2 },
      plan: { c1: [
        { s: "s1", t: "t1", n: 1, p: 2 },
        { s: "s2", t: "t2", n: 1, p: 0 },
      ] },
    };
    VIEW = "gen";
    render();
    const fixedSelectVisible = Boolean(document.querySelector('[data-rf="p"]'));
    runSolver();
    const classCard = new DOMParser().parseFromString(pClassCard(C("c1")), "text/html");
    const printedP2 = Array.from(classCard.querySelectorAll("tbody tr"))
      .find((row) => row.cells[0]?.textContent.trim() === "P2");
    const success = {
      fixedSelectVisible,
      fixedLesson: cell("c1", 2),
      flexibleLesson: cell("c1", 1),
      fixedSlotLocked: isLocked("c1", 2),
      fixedSourceSaved: Boolean(S.planLocks["c1|2"]),
      printReflected: printedP2?.cells[3]?.textContent.trim() === "MATH"
        && printedP2?.cells[4]?.textContent.trim() === "ONE",
    };

    S.classes.push({ id: "c2", name: "B", ct: "", periods: 2 });
    S.plan.c2 = [{ s: "s2", t: "t1", n: 1, p: 2 }];
    S.tt = {}; S.locks = {}; S.planLocks = {};
    render();
    runSolver();
    success.conflictDetected = document.getElementById("genOut").textContent.includes("fixed in both");

    S.classes = [{ id: "c1", name: "6th", ct: "", periods: 2 }];
    S.plan = { c1: [
      { s: "s1", t: "t1", n: 1, p: 0 },
      { s: "s1", t: "t2", n: 1, p: 0 },
    ] };
    S.tt = {}; S.locks = {}; S.planLocks = {};
    render();
    runSolver();
    success.repeatedPlanBlocked = document.getElementById("genOut").textContent.includes("cannot repeat MATH");

    S.plan = { c1: [] };
    S.tt = { "c1|1": { s: "s1", t: "t1" } };
    VIEW = "grid";
    render();
    editSlot("c1", 2);
    WEEKDAYS.forEach((day) => {
      const subject = document.getElementById(`edS_${day.id}`);
      const teacher = document.getElementById(`edT_${day.id}`);
      if (subject && teacher) { subject.value = "s1"; teacher.value = "t2"; }
    });
    document.getElementById("edOk").click();
    success.manualDuplicateBlocked = !cell("c1", 2) && document.getElementById("toast").textContent.includes("Not saved");

    closeDlg();
    S.tt["c1|2"] = { s: "s1", t: "t2" };
    render();
    success.existingDuplicatesHighlighted = document.querySelectorAll('.slot.repeat[data-c="c1"]').length === 2;
    const repeatedMaster = new DOMParser().parseFromString(pClassMaster(), "text/html");
    const repeatedCard = new DOMParser().parseFromString(pClassCard(C("c1")), "text/html");
    success.printedDuplicatesOutlined = repeatedMaster.querySelectorAll("td.problem").length === 2
      && repeatedCard.querySelectorAll("tbody tr.problem").length === 2;
    S.classes[0].name = "5th";
    success.lowerClassAllowed = subjectRepeatAnalysis("mon").issues.length === 0;

    S.classes = [{ id: "c1", name: "5th", ct: "", periods: 2 }];
    S.teachers = [
      { id: "t1", name: "ONE", desig: "EST", max: 1, unavail: [] },
      { id: "t2", name: "TWO", desig: "PST", max: 2, unavail: [] },
    ];
    S.plan = { c1: [
      { s: "s1", t: "t1", n: 1, p: 0 },
      { s: "s2", t: "t1", n: 1, p: 0 },
    ] };
    S.planCatalogVersion = 2;
    S.tt = {}; S.locks = {}; S.planLocks = {};
    VIEW = "gen";
    render();
    runSolver();
    const exactError = document.getElementById("genOut").textContent;
    success.teacherCapacityExplained = exactError.includes("ONE is assigned 2 planned periods")
      && exactError.includes("daily limit 1") && exactError.includes("exact errors");

    S.classes = [{ id: "c1", name: "5th", ct: "", periods: 2 }];
    S.teachers[0].max = 2;
    S.plan = { c1: [
      { s: "s1", t: "t1", n: 1, p: 0 },
      { s: "s2", t: "t1", n: 1, p: 0 },
    ] };
    S.rules.maxConsecutive = 1;
    S.tt = {}; S.locks = {}; S.planLocks = {};
    render();
    runSolver();
    success.backToBackRestrictionRemoved = Boolean(cell("c1", 1) && cell("c1", 2));

    S.classes = [
      { id: "c1", name: "5th A", ct: "", periods: 2 },
      { id: "c2", name: "5th B", ct: "", periods: 2 },
    ];
    S.teachers = [
      { id: "t1", name: "ONE", desig: "EST", max: 2, unavail: [2] },
      { id: "t2", name: "TWO", desig: "PST", max: 2, unavail: [2] },
      { id: "t3", name: "THREE", desig: "PST", max: 2, unavail: [] },
    ];
    S.plan = {
      c1: [
        { s: "s1", t: "t1", n: 1, p: 0 },
        { s: "s2", t: "t3", n: 1, p: 0 },
      ],
      c2: [
        { s: "s2", t: "t2", n: 1, p: 0 },
        { s: "s1", t: "t3", n: 1, p: 0 },
      ],
    };
    S.rules.maxConsecutive = 0;
    S.tt = {}; S.locks = {}; S.planLocks = {};
    render();
    runSolver();
    const searchError = document.getElementById("genOut").textContent;
    success.searchFailureNamesBlockedSlot = searchError.includes("Where Auto-build gets stuck")
      && (searchError.includes("marked unavailable") || searchError.includes("already teaches"));
    success.searchFailureShowsPressure = searchError.includes("Teachers under the most pressure")
      && searchError.includes("no spare slot") && searchError.includes("How to rectify it");
    return success;
  });

  if (!result.fixedSelectVisible || result.fixedLesson?.s !== "s1" || result.fixedLesson?.t !== "t1"
      || result.flexibleLesson?.s !== "s2" || !result.fixedSlotLocked || !result.fixedSourceSaved
      || !result.printReflected || !result.conflictDetected || !result.repeatedPlanBlocked
      || !result.manualDuplicateBlocked || !result.existingDuplicatesHighlighted
      || !result.printedDuplicatesOutlined || !result.lowerClassAllowed
      || !result.teacherCapacityExplained || !result.searchFailureNamesBlockedSlot
      || !result.searchFailureShowsPressure || !result.backToBackRestrictionRemoved) {
    throw new Error(`Fixed-period Auto-build QA failed: ${JSON.stringify(result)}`);
  }
  if (process.env.QA_SCREENSHOT) {
    await page.screenshot({ path: process.env.QA_SCREENSHOT, fullPage: true });
  }
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
} finally {
  await browser.close();
}
