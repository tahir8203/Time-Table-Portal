/* Opens the portal for a QA script as the practice school account, so the script may edit.
   Without Firebase settings the portal runs on a practice copy kept in the browser, which is what QA uses. */
export async function openPortal(page, baseUrl) {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("timetable-practice-v2-user", JSON.stringify({ uid: "practice-owner", email: "school@example.org", login: "school@example.org", name: "QA", photo: "", usesPassword: false }));
    } catch { /* storage unavailable */ }
  });
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.CAN_EDIT === true && window.PORTAL_READY === true, null, { timeout: 15000 });
}
