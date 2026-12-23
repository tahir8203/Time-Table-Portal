# GES Timetable Portal

A browser-based school timetable portal with class/teacher views, weekday-specific lesson splits, auto-build, leave cover, strong black-and-white printing, and an online library of timetables that everyone can read without signing in and administrators manage, with a full change history.

Cover fairness uses editable yearly historical totals with a cutoff date and daily workload credits. Actual cover/leave records remain separate. The default balancing period is the selected year; historical totals replace recorded covers through their cutoff in the score only. Daily credits start on their configured date and exclude every Saturday, Sunday and recorded leave day, including manually configured credits. Month-end rewards have been removed; old reward records never affect scores. Credits are stored with Firebase timetable states and versions.

Daily cover exclusions let you mark teachers who must not receive alternative periods on a chosen date. These exclusions are retained in Firebase versions and included in the monthly cover CSV, but hidden from the daily printed order and its PDF preview.

Teachers, classes and subjects use one synchronized catalogue. Newly added entries immediately appear in Auto-build, class-wise and teacher-wise screens, cover tools, exports and printable timetables, and the synchronized data is stored in Firebase versions.

Teachers and classes each have a saved custom priority order. Drag either roster to rearrange it; Firebase preserves the order and the same sequence is used throughout Auto-build, timetable views, exports and PDFs.

PDF Preview and Download use the same server-rendered, verified A4 file. When timetable data has not changed, the portal reuses the exact previewed PDF for download.

When an older saved timetable has class lessons but a missing or empty Auto-build plan, the portal restores that class plan once from the current class timetable. An individual **Load from class timetable** button is also shown beside any empty class plan, avoiding changes to other classes.

Failed Auto-build attempts include an actionable diagnostic report: exact plan errors, the deepest blocked class and period, rejected lessons and rules, teacher demand/capacity pressure, and suggested corrections.

Auto-build has no back-to-back or consecutive-period limit. A teacher may teach consecutive periods whenever the timetable requires it. The optional **Most periods a day** value remains in each teacher record; set it to the full number of periods in the school day to impose no extra daily limit.

The hosted app starts from `index.html`. Its working timetable data is stored in Firebase rather than browser downloads.

## Who can do what

| | Reads the published timetable | Changes timetables, leave and cover | Publishes, restores versions | Admin logins, deleting a timetable |
|---|---|---|---|---|
| Everyone (no sign-in) | yes | – | – | – |
| Admin login (username + password) | yes | yes | yes | – |
| Main admin (username + password) | yes | yes | yes | yes |

- **Each timetable has its own card.** One is *In use*; a new one is made in its own card, stays hidden while it is prepared, and is put in use from today or from a chosen date (it then shows as *Upcoming*). The previous one moves to *Earlier timetables* and stays complete.
- **Saving is automatic.** *Changes* lists every change in plain words (which lesson, teacher, timing, leave or cover), when and by whom. Any earlier state can be viewed, restored or given a name.
- Sign-in is a username and a password; no Google account is involved. The main admin creates the other admin logins inside the portal (*Admin access*). Their names are stored only in the change history, which administrators alone can read.
- The main admin login itself is made on the school's PC with `node ../set-main-admin.mjs` (it opens a small form; run it again to set a new password if it is forgotten).

## Run locally

1. Install Node.js 24.
2. Run `npm install`.
3. Run `npm run dev` and open the address shown.

Without Firebase settings the portal opens on a **practice copy** kept in the browser: nothing is sent anywhere. The sign-in window explains the practice login.

## Connect Firebase

1. In the [Firebase console](https://console.firebase.google.com/), select the Firebase project and add a Web app.
2. In **Build → Authentication → Sign-in method**, enable **Email/Password** (the admin logins).
3. In **Build → Firestore Database**, create or select the default database.
4. Copy `.env.example` to `.env.local` and replace each value with the matching Firebase web-app configuration value. Keep `VITE_FIREBASE_DATABASE_ID=(default)`.
5. Put the school account's Firebase user id in `schoolUid()` at the top of `firestore.rules`, check the rules and deploy them:

   ```text
   npx firebase-tools login
   node scripts/rules-qa.mjs
   npx firebase-tools deploy --only firestore:rules
   ```

6. Create the main admin login with `node ../set-main-admin.mjs`, sign in with it and publish a timetable (*Timetables → Put in use*): from then on everyone can read it.

What the rules allow: `portal/config` and the timetables it lists as published are readable by everyone; everything else — unpublished timetables, the whole change history, `portal/access` — needs an administrator. Only the main admin edits `portal/access` or deletes a timetable, and every other path is denied. `scripts/rules-qa.mjs` checks these cases against the rules file on this PC without deploying anything.

## Publish through GitHub and Vercel

1. Push this folder to GitHub. Do not commit `.env.local`; all environment files except `.env.example` are already ignored.
2. In [Vercel](https://vercel.com/new), import the GitHub repository. Vercel detects the Vite project automatically.
3. In the Vercel project’s **Settings → Environment Variables**, add all seven `VITE_FIREBASE_*` values shown in `.env.example` for Production, Preview and Development as needed.
4. Deploy. Future pushes to the connected GitHub branch will deploy automatically.
5. Username-and-password sign-in needs no further setting in Firebase Authentication for the new address.

## Timetable workflow

- **New timetable** starts a card of its own, as a copy of an existing timetable or with the same school setup and empty lessons.
- **Put in use…** publishes a card from today or from a date; **Stop showing** hides it again. Nothing is deleted by either.
- **Continue** opens a card for editing; edits save by themselves a few seconds later. Edits made within minutes of each other share one entry in *Changes*.
- **Save a named version** marks an important state. **View** shows an earlier state without touching the current one; **Restore** brings it back and keeps the replaced state in the list.
- **Duplicate**, **Rename** and (main admin only, unpublished cards only) **Delete for good** are in each card's menu.
- **New timetable from same school setup** keeps teachers, classes, subjects and timings, while clearing lessons, leave and cover.
- **Teacher priority** is stored in the timetable itself. Existing timetables are grouped with EST teachers first and PST teachers second; drag roster rows to create a custom order. Teacher screens, dropdowns, CSV exports and printable teacher sheets use the same saved order.
- **Fixed Auto-build periods** let each lesson-plan row pin one occurrence to P1-P8. Fixed slots are hard constraints, save with Firebase versions and remain fixed in every generated and printed timetable.
- **Upper-class subject protection** prevents grade 6 and above from receiving the same subject twice on one weekday. Manual edits are blocked, Auto-build validates the lesson plan, and existing repeats are highlighted.

## Verified A4 PDFs

Every print mode downloads a PDF generated by an authenticated Vercel function using Playwright and serverless Chromium. The generator:

- renders Gate and individual sheets as A4 portrait and both master timetables as A4 landscape;
- binary-searches one root type scale per sheet, rounds it down, then expands row padding into the remaining height;
- checks every table cell for horizontal or vertical clipping;
- asserts that every source sheet produces exactly one PDF page;
- uses only black, white and grey and disables browser headers, URLs, dates and page numbering.

The PDF request contains only the current printable timetable markup, is accepted only with a valid Firebase sign-in token, and is not stored by the function. Visitors who are not signed in print with the browser's own print and see an on-screen preview.

## Android app

The app (`../mobile`, Capacitor) shows these same screens; `../prepare-mobile.mjs` copies them in and `../build-apk.ps1` builds the signed app.

**In-app updates.** Each build also writes `public/app-version.json` and copies the app file to `public/downloads/`. When the portal is published, every installed app sees the newer version the next time it opens, offers it, downloads it and hands it to Android's installer (Android accepts only a file signed with the app's own key). To release a new version: raise `versionCode` and `versionName` in `../mobile/android/app/build.gradle`, describe it in `../mobile/release-notes.txt`, build, then publish the portal. The portal's Help page offers the same file to people who do not have the app yet.

## Checks

```text
npm run qa:cover        npm run qa:catalog      npm run qa:class-order
npm run qa:auto-build   npm run qa:screen-fit   npm run qa:rules
```

The browser checks run against `npm run dev` (set `QA_BASE_URL`) on the practice copy. `qa:rules` needs the Firebase CLI signed in and changes nothing.
