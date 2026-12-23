/* Checks firestore.rules against a list of "who may do what" cases.
   It asks Firebase to evaluate the rules FILE ON THIS PC — nothing is deployed and no data is read or changed.
   Needs the Firebase CLI signed in (firebase login).   Run:  node scripts/rules-qa.mjs */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const globalModules = process.env.FIREBASE_TOOLS_ROOT || execSync("npm root -g", { encoding: "utf8" }).trim();
const tools = (file) => require(path.join(globalModules, "firebase-tools/lib", file));
const auth = tools("auth");
const { Client } = tools("apiv2");

const PROJECT = JSON.parse(fs.readFileSync(new URL("../.firebaserc", import.meta.url), "utf8")).projects.default;
const rules = fs.readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
const SCHOOL = rules.match(/function schoolUid\(\) \{ return '([^']+)'; \}/)[1];

const docs = "/databases/(default)/documents";
const CONFIG = `${docs}/portal/config`, ACCESS = `${docs}/portal/access`;
const lib = (uid = SCHOOL) => `${docs}/users/${uid}/timetables`;
const anon = null, stranger = { uid: "stranger" }, admin = { uid: "admin-1" }, main = { uid: "main-1" }, school = { uid: SCHOOL };

/* What the rules find when they look up the two portal documents. */
const mocks = [
  { function: "exists", args: [{ exactValue: CONFIG }], result: { value: true } },
  { function: "get", args: [{ exactValue: CONFIG }], result: { value: { data: { libraryUid: SCHOOL, publicIds: ["inuse", "upcoming"], cards: {} } } } },
  { function: "exists", args: [{ exactValue: ACCESS }], result: { value: true } },
  { function: "get", args: [{ exactValue: ACCESS }], result: { value: { data: { adminUids: ["admin-1", "main-1"], ownerUids: ["main-1"] } } } },
];
const record = { ownerUid: SCHOOL, name: "T", state: {} };
const goodConfig = { libraryUid: SCHOOL, publicIds: ["inuse"], cards: {} };
const version = { ownerUid: SCHOOL, kind: "manual", state: { a: 1 }, summary: "s" };

const cases = [];
function check(expect, who, method, at, { now = null, next = null, label }) {
  const request = { path: at, method, time: "2026-12-23T06:00:00Z" };
  if (who) request.auth = { uid: who.uid, token: {} };
  if (next) request.resource = { data: next };
  cases.push({ label, body: { expectation: expect, request, ...(now ? { resource: { data: now } } : {}), functionMocks: mocks } });
}
const allow = (...a) => check("ALLOW", ...a), deny = (...a) => check("DENY", ...a);
/* Note: a "list" is judged by the rule for the documents of the collection, so those cases name one of them. */

/* ---- everybody, without signing in */
allow(anon, "get", CONFIG, { label: "visitor reads which timetables are published" });
allow(anon, "get", `${lib()}/inuse`, { now: record, label: "visitor reads the timetable in use" });
allow(anon, "get", `${lib()}/upcoming`, { now: record, label: "visitor reads an upcoming timetable" });
deny(anon, "get", `${lib()}/draft`, { now: record, label: "visitor cannot read a timetable that is not published" });
deny(anon, "list", `${lib()}/any`, { label: "visitor cannot list the timetables" });
deny(anon, "get", `${lib()}/inuse/versions/v1`, { now: version, label: "visitor cannot read the change history" });
deny(anon, "list", `${lib()}/inuse/versions/any`, { label: "visitor cannot list the change history" });
deny(anon, "get", ACCESS, { label: "visitor cannot read the admin logins" });
deny(anon, "update", `${lib()}/inuse`, { now: record, next: record, label: "visitor cannot change the timetable" });
deny(anon, "update", CONFIG, { now: goodConfig, next: goodConfig, label: "visitor cannot publish" });
deny(anon, "create", `${lib()}/new`, { next: record, label: "visitor cannot create a timetable" });
deny(anon, "delete", `${lib()}/draft`, { now: record, label: "visitor cannot delete" });

/* ---- signed in, but not an administrator */
allow(stranger, "get", `${lib()}/inuse`, { now: record, label: "any account reads the timetable in use" });
deny(stranger, "get", `${lib()}/draft`, { now: record, label: "other account cannot read an unpublished timetable" });
deny(stranger, "update", `${lib()}/inuse`, { now: record, next: record, label: "other account cannot change the timetable" });
deny(stranger, "list", `${lib()}/inuse/versions/any`, { label: "other account cannot read the change history" });
deny(stranger, "get", ACCESS, { label: "other account cannot read the admin logins" });
deny(stranger, "update", ACCESS, { now: { adminUids: [] }, next: { adminUids: ["stranger"] }, label: "other account cannot make itself an admin" });
deny(stranger, "update", CONFIG, { now: goodConfig, next: goodConfig, label: "other account cannot publish" });
deny(stranger, "create", `${lib("stranger")}/x`, { next: { ownerUid: "stranger" }, label: "other account cannot store data of its own" });
deny(stranger, "get", `${lib("stranger")}/x`, { now: { ownerUid: "stranger" }, label: "other account has no library here" });

/* ---- an admin login */
allow(admin, "get", `${lib()}/draft`, { now: record, label: "admin reads an unpublished timetable" });
allow(admin, "list", `${lib()}/any`, { label: "admin lists the timetables" });
allow(admin, "update", `${lib()}/inuse`, { now: record, next: { ...record, name: "New" }, label: "admin changes a timetable" });
allow(admin, "create", `${lib()}/new`, { next: record, label: "admin creates a timetable" });
deny(admin, "create", `${lib()}/new`, { next: { ...record, ownerUid: "admin-1" }, label: "admin cannot create a timetable owned by someone else" });
deny(admin, "update", `${lib()}/inuse`, { now: record, next: { ...record, ownerUid: "admin-1" }, label: "admin cannot take a timetable over" });
deny(admin, "delete", `${lib()}/draft`, { now: record, label: "admin cannot delete a timetable" });
allow(admin, "list", `${lib()}/inuse/versions/any`, { label: "admin reads the change history" });
allow(admin, "create", `${lib()}/inuse/versions/v2`, { next: version, label: "admin adds a history entry" });
allow(admin, "update", `${lib()}/inuse/versions/v1`, { now: version, next: { ...version, label: "Approved", labelledBy: { uid: "admin-1" } }, label: "admin names a version" });
deny(admin, "update", `${lib()}/inuse/versions/v1`, { now: version, next: { ...version, state: { a: 2 } }, label: "admin cannot rewrite a finished history entry" });
deny(admin, "update", `${lib()}/inuse/versions/v1`, { now: version, next: { ...version, by: { name: "Someone else" } }, label: "admin cannot change who made a change" });
deny(admin, "update", `${lib()}/inuse/versions/v1`, { now: { ...version, kind: "auto", createdAt: "not a time" }, next: { ...version, kind: "auto", createdAt: "not a time", state: { a: 2 } }, label: "an entry without a real time cannot be extended" });
/* Edits made within minutes of each other are gathered into one automatic entry (the checks run "at" 06:00). */
const open = { ...version, kind: "auto", createdAt: "2026-12-23T05:30:00Z", saves: 1 };
const more = { state: { a: 2 }, summary: "2 lesson changes", changes: [], more: 0, throughVersion: 9, saves: 2, updatedAt: "2026-12-23T06:00:00Z" };
allow(admin, "update", `${lib()}/inuse/versions/v1`, { now: open, next: { ...open, ...more }, label: "admin's next edit joins the automatic entry that is still open" });
deny(admin, "update", `${lib()}/inuse/versions/v1`, { now: { ...open, createdAt: "2026-12-23T03:30:00Z" }, next: { ...open, createdAt: "2026-12-23T03:30:00Z", ...more }, label: "an automatic entry older than two hours is closed" });
deny(admin, "update", `${lib()}/inuse/versions/v1`, { now: open, next: { ...open, ...more, by: { name: "Someone else" } }, label: "joining an entry cannot change who made it" });
deny(admin, "update", `${lib()}/inuse/versions/v1`, { now: { ...open, kind: "manual" }, next: { ...open, kind: "manual", ...more }, label: "a named or manual entry is never rewritten" });
deny(anon, "update", `${lib()}/inuse/versions/v1`, { now: open, next: { ...open, ...more }, label: "visitor cannot touch the history" });
deny(admin, "delete", `${lib()}/inuse/versions/v1`, { now: version, label: "admin cannot delete history" });
allow(admin, "update", CONFIG, { now: goodConfig, next: { ...goodConfig, publicIds: ["inuse", "new"] }, label: "admin publishes a timetable" });
deny(admin, "update", CONFIG, { now: goodConfig, next: { ...goodConfig, libraryUid: "admin-1" }, label: "admin cannot point the portal at another library" });
deny(admin, "update", CONFIG, { now: goodConfig, next: { libraryUid: SCHOOL, cards: {} }, label: "a broken publishing record is refused" });
allow(admin, "get", ACCESS, { now: { adminUids: ["admin-1"] }, label: "admin reads the admin list" });
deny(admin, "update", ACCESS, { now: { adminUids: ["admin-1"] }, next: { adminUids: ["admin-1", "x"] }, label: "admin cannot add admins" });
deny(admin, "delete", CONFIG, { now: goodConfig, label: "nobody deletes the publishing record" });

/* ---- the main admin: an admin login that is also listed as an owner */
const people = { adminUids: ["admin-1", "main-1"], ownerUids: ["main-1"] };
allow(main, "get", ACCESS, { now: people, label: "main admin reads the admin list" });
allow(main, "update", ACCESS, { now: people, next: { ...people, adminUids: ["admin-1", "main-1", "admin-2"] }, label: "main admin adds an admin" });
allow(main, "update", ACCESS, { now: people, next: { ...people, adminUids: ["main-1"] }, label: "main admin removes an admin" });
deny(main, "update", ACCESS, { now: people, next: { adminUids: "main-1", ownerUids: ["main-1"] }, label: "a broken admin list is refused" });
deny(main, "update", ACCESS, { now: people, next: { adminUids: ["main-1"], ownerUids: "main-1" }, label: "a broken main-admin list is refused" });
allow(main, "update", `${lib()}/inuse`, { now: record, next: { ...record, name: "New" }, label: "main admin changes a timetable" });
allow(main, "list", `${lib()}/inuse/versions/any`, { label: "main admin reads the change history" });
allow(main, "update", CONFIG, { now: goodConfig, next: { ...goodConfig, publicIds: ["inuse", "new"] }, label: "main admin publishes a timetable" });
allow(main, "delete", `${lib()}/draft`, { now: record, label: "main admin deletes an unpublished timetable" });
deny(main, "delete", `${lib()}/inuse`, { now: record, label: "main admin cannot delete a published timetable" });
allow(main, "delete", `${lib()}/draft/versions/v1`, { now: version, label: "main admin removes the history of a deleted timetable" });
deny(main, "delete", ACCESS, { now: people, label: "main admin cannot delete the admin list" });
deny(main, "create", `${lib("main-1")}/x`, { next: { ownerUid: "main-1" }, label: "main admin has no library of their own" });
deny(admin, "update", ACCESS, { now: people, next: { ...people, ownerUids: ["main-1", "admin-1"] }, label: "admin cannot make itself the main admin" });
deny(stranger, "update", ACCESS, { now: people, next: { ...people, ownerUids: ["stranger"] }, label: "other account cannot make itself the main admin" });

/* ---- the account that owns the library */
allow(school, "update", ACCESS, { now: { adminUids: [] }, next: { adminUids: ["admin-1"] }, label: "school account adds an admin" });
allow(school, "create", CONFIG, { next: goodConfig, label: "school account sets the portal up" });
allow(school, "update", `${lib()}/inuse`, { now: record, next: { ...record, name: "New" }, label: "school account changes a timetable" });
allow(school, "delete", `${lib()}/draft`, { now: record, label: "school account deletes an unpublished timetable" });
deny(school, "delete", `${lib()}/inuse`, { now: record, label: "a published timetable cannot be deleted" });
allow(school, "delete", `${lib()}/draft/versions/v1`, { now: version, label: "school account removes the history of a deleted timetable" });
deny(school, "delete", ACCESS, { now: { adminUids: [] }, label: "nobody deletes the admin list" });
deny(school, "get", `${docs}/anything/else`, { label: "nothing else in the database is reachable" });
deny(school, "create", `${lib("someone-else")}/x`, { next: { ownerUid: "someone-else" }, label: "only the school library exists" });

const account = auth.getGlobalDefaultAccount();
if (!account) throw new Error("Sign in first:  firebase login");
auth.setActiveAccount({}, account);
const client = new Client({ auth: true, apiVersion: "v1", urlPrefix: "https://firebaserules.googleapis.com" });
const response = await client.post(`projects/${PROJECT}:test`, {
  source: { files: [{ name: "firestore.rules", content: rules }] },
  testSuite: { testCases: cases.map((c) => c.body) },
});
const issues = (response.body.issues || []).filter((issue) => issue.severity === "ERROR");
if (issues.length) { console.error(JSON.stringify(issues, null, 2)); throw new Error("The rules do not compile."); }
const results = response.body.testResults || [];
const failed = [];
results.forEach((result, index) => {
  if (result.state !== "SUCCESS") failed.push({ case: cases[index].label, expected: cases[index].body.expectation, notes: result.debugMessages || [], calls: (result.functionCalls || []).map((c) => c.function) });
});
console.log(`${results.length - failed.length} of ${cases.length} rule checks passed.`);
if (failed.length || results.length !== cases.length) { console.error(JSON.stringify(failed, null, 2)); process.exit(1); }
