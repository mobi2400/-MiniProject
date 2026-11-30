import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import pg from "pg";

const loadTestTool = createRequire(resolve(process.env.CAREERPILOT_TEST_TOOLS ?? ".", "package.json"));
const { chromium } = loadTestTool("playwright-core");

const url = new URL(process.env.CAREERPILOT_E2E_URL ?? "http://127.0.0.1:3101");
assert.ok(["127.0.0.1", "localhost"].includes(url.hostname) && url.protocol === "http:", "Use an isolated local app instance");
const origin = url.origin;
const scope = Date.now();
const posting = "https://job-boards.greenhouse.io/careerpilot-fixture/jobs/123";
const cv = { name: "example-cv.txt", mimeType: "text/plain", buffer: Buffer.from("Experience\nBuilt SQL reports for the operations team.\nSkills\nData quality checks\n") };

async function register(page, label) {
  const email = `${label.toLowerCase()}-${scope}@example.test`;
  await page.goto(`${origin}/account?mode=register`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("browser-test-only-password");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL("**/profile");
  await page.getByLabel("Name", { exact: true }).fill(label);
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByText("Profile saved.").waitFor();
  return email;
}

async function seedOldComparisonLimit(connectionString, email) {
  const database = new URL(connectionString);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(database.hostname), "Use a local browser test database");
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const result = await client.query(`
      INSERT INTO job_intelligence_usage (account_id, day, operation, requests)
      SELECT id, (NOW() AT TIME ZONE 'UTC')::date, 'compare', 20 FROM accounts WHERE email = $1
    `, [email]);
    assert.equal(result.rowCount, 1);
  } finally {
    await client.end();
  }
}

async function importLink(page, url) {
  await page.goto(`${origin}/preparations/new`);
  await page.getByLabel("Job posting URL").fill(url);
  await page.getByRole("button", { name: "Analyze this job" }).click();
}

async function assertReport(page) {
  await page.getByRole("heading", { name: /CV match score: 60%/u }).waitFor();
  const result = page.getByRole("region", { name: "Comparison result" });
  await result.getByText("1 required qualification needs stronger CV evidence.", { exact: true }).waitFor();
  const missing = result.getByRole("region", { name: "Not found in your CV (1)" });
  const partial = result.getByRole("region", { name: "Your CV partly supports this (1)" });
  const matched = result.getByRole("region", { name: "Your CV supports this (1)" });
  await missing.getByText("Build Power BI dashboards.", { exact: true }).waitFor();
  await partial.getByText("Write SQL joins.", { exact: true }).waitFor();
  const match = matched.locator("details");
  await match.locator("summary").waitFor();
  assert.equal(await match.getByText(/Built SQL reports for the operations team/u).isVisible(), false);
  await match.locator("summary").press("Enter");
  await match.getByText(/Built SQL reports for the operations team/u).waitFor();
  await match.locator("summary").press("Enter");
  const plan = result.getByRole("region", { name: "Your preparation plan" });
  const jump = result.getByRole("link", { name: /See what to work on/u });
  assert.equal(await jump.getAttribute("href"), "#preparation-plan-heading");
  assert.match(await plan.getByRole("link", { name: "PostgreSQL tutorial on joins" }).getAttribute("href"), /tutorial-join\.html/u);
  const task = plan.locator("p").filter({ hasText: /^Join customers and orders/u });
  assert.equal(await task.isVisible(), false);
  await plan.getByText("Practice SQL joins", { exact: true }).click();
  await task.waitFor();
  await plan.getByText("Practice SQL joins", { exact: true }).click();
  await page.getByRole("link", { name: "Tailor CV for this listing" }).waitFor();
}

async function verifyProviderReport(page, postingUrl) {
  await importLink(page, postingUrl);
  await page.waitForURL("**/setup");
  const source = await page.getByRole("link", { name: "Original posting" }).getAttribute("href");
  assert.ok(source && new URL(source).protocol === "https:");
  await page.getByLabel("CV file").setInputFiles(cv);
  await page.getByRole("button", { name: "Upload CV" }).click();
  await page.waitForURL("**/analysis");
  const score = page.getByRole("heading", { name: /CV match score: \d+%/u });
  const result = page.getByRole("region", { name: "Comparison result" });
  await result.getByText("Employer responsibilities and suggested topics", { exact: true }).waitFor();
  await result.getByRole("heading", { name: "Your preparation plan" }).waitFor();
  const matched = result.getByRole("region", { name: /^Your CV supports this/u });
  await matched.locator("summary").first().click();
  await matched.getByText(/Built SQL reports for the operations team/u).first().waitFor();
  const displayed = await score.innerText();
  await page.getByText("Review or adjust the comparison", { exact: true }).click();
  const rows = await page.getByRole("group", { name: /^Requirement \d+$/u }).all();
  assert.ok(rows.length > 0);
  let earned = 0;
  let total = 0;
  for (const row of rows) {
    const weight = await row.getByRole("combobox", { name: /^Priority\b/u }).inputValue() === "required" ? 2 : 1;
    const evidence = await row.getByLabel("Experience from your CV").inputValue();
    const partial = evidence && await row.getByRole("checkbox", { name: /partially supports the requirement/u }).isChecked();
    earned += weight * (partial ? 0.5 : evidence ? 1 : 0);
    total += weight;
  }
  assert.match(displayed, new RegExp(`:\\s*${Math.round(100 * earned / total)}%$`, "u"));
  await page.reload();
  assert.equal(await score.innerText(), displayed);
}

(async () => {
  const executablePath = process.env.CAREERPILOT_BROWSER;
  const browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: "chrome" }), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(25000);
    const email = await register(page, "Candidate");
    const livePosting = process.env.CAREERPILOT_E2E_LIVE_JOB_URL;
    if (livePosting) {
      await verifyProviderReport(page, livePosting);
      console.log("PASS configured posting import, automatic score, CV evidence and report persistence");
      return;
    }
    const testDatabase = process.env.CAREERPILOT_E2E_DATABASE_URL;
    if (testDatabase) await seedOldComparisonLimit(testDatabase, email);
    await importLink(page, posting);
    await page.waitForURL("**/setup");
    await page.getByRole("heading", { name: "Junior Data Analyst", exact: true }).waitFor();
    await page.getByText("Example Analytics · Remote ·").waitFor();
    await page.getByRole("paragraph").filter({ hasText: /Build reports for the operations team and work with business stakeholders/u }).waitFor();
    assert.equal(await page.getByRole("link", { name: "Original posting" }).getAttribute("href"), posting);
    await page.getByLabel("CV file").setInputFiles(cv);
    await page.getByRole("button", { name: "Upload CV" }).click();
    await page.waitForURL("**/analysis");
    await page.getByText("Comparing your CV with the job posting…").waitFor();
    await assertReport(page);
    const reportScreenshots = process.env.CAREERPILOT_UI_SCREENSHOTS;
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      if (reportScreenshots) {
        await mkdir(reportScreenshots, { recursive: true });
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.screenshot({ path: resolve(reportScreenshots, `comparison-report-${width}.png`), animations: "disabled", fullPage: true });
      }
    }
    await assertReport(page);
    await page.getByRole("link", { name: /See what to work on/u }).click();
    await page.waitForURL("**/analysis#preparation-plan-heading");
    await page.waitForFunction(() => {
      const heading = document.getElementById("preparation-plan-heading");
      const bounds = heading?.getBoundingClientRect();
      return bounds && bounds.top >= 0 && bounds.bottom <= window.innerHeight;
    });
    await page.goto(page.url().split("#")[0]);
    await assertReport(page);
    const cvImprovements = page.getByText("CV improvements", { exact: true });
    const relatedExperience = page.getByLabel(/^Related CV experience for Build Power BI dashboards\./u);
    assert.equal(await relatedExperience.isVisible(), false);
    await cvImprovements.click();
    await relatedExperience.selectOption("2");
    await cvImprovements.click();
    await cvImprovements.click();
    assert.equal(await relatedExperience.inputValue(), "2");
    await cvImprovements.click();
    await page.setViewportSize({ width: 1440, height: 900 });
    if (testDatabase) console.log("PASS automatic CV comparison with 20 historical attempts recorded today");
    await page.getByText("Employer responsibilities and suggested topics").click();
    await page.getByText("Explain a report to a nontechnical audience").waitFor();
    await page.getByText("Explore a possible score improvement").click();
    await page.getByText("Hypothetical match 80%", { exact: true }).waitFor();
    await page.getByRole("heading", { name: /CV match score: 60%/u }).waitFor();
    await page.getByRole("link", { name: "Tailor CV for this listing" }).click();
    await page.getByRole("button", { name: "Generate tailored draft" }).click();
    await page.getByRole("heading", { name: "Suggested changes" }).waitFor();
    await page.getByText(/CV line 2/u).waitFor();
    await page.getByRole("link", { name: "Back to CV comparison" }).click();
    await assertReport(page);
    const report = page.url();
    await page.goto(report.replace(/\/analysis$/u, "/revised-cv"));
    await page.getByText("Complete the practice steps for this role to unlock your revised CV.").waitFor();
    await page.goto(report);
    await page.reload();
    await assertReport(page);
    await importLink(page, `${posting}?utm_source=fixture`);
    await page.waitForURL(report);
    await assertReport(page);
    await page.getByText("View imported job description").click();
    await page.getByRole("link", { name: "Review or correct the job details" }).click();
    await page.getByText("Correct the imported job details").click();
    await page.getByLabel("Role title", { exact: true }).fill("Corrected Data Analyst");
    await page.getByRole("button", { name: "Save corrected job" }).click();
    await page.waitForURL(report);
    await page.getByText(/CV or job description changed/u).waitFor();
    assert.equal(await page.getByRole("heading", { name: /CV match score/u }).count(), 0);
    await page.getByRole("button", { name: "Recalculate CV match" }).click();
    await assertReport(page);
    await page.getByRole("link", { name: "Back to job and CV" }).click();
    await page.getByLabel("CV file").setInputFiles({ ...cv, name: "updated-cv.txt" });
    await page.getByRole("button", { name: "Upload CV" }).click();
    await page.waitForURL(report);
    await page.getByText(/CV or job description changed/u).waitFor();
    await page.getByRole("button", { name: "Recalculate CV match" }).click();
    await assertReport(page);
    console.log("PASS new CV upload, automatic score, citations, resources, reload, deduplication and stale job recalculation");

    await page.setViewportSize({ width: 390, height: 844 });
    await importLink(page, "https://job-boards.greenhouse.io/careerpilot-fixture/jobs/124");
    await page.waitForURL("**/analysis");
    await page.getByRole("heading", { name: "Reporting Analyst", exact: true }).waitFor();
    await assertReport(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    console.log("PASS one-click import with saved CV and mobile width");

    await importLink(page, "https://job-boards.greenhouse.io/careerpilot-fixture/jobs/999");
    await page.getByRole("alert").getByText(/posting could not be read/u).waitFor();
    await page.getByLabel("Role title").fill("Manual fallback");
    await page.getByRole("textbox", { name: /^Job description/u }).fill(
      "Build reports for the operations team and work with business stakeholders.\n\nRequirements\nBuild reports using SQL.\nWrite SQL joins.\n\nPreferred qualifications\nBuild Power BI dashboards.",
    );
    await page.getByRole("button", { name: "Analyze pasted description" }).click();
    await page.waitForURL("**/analysis");
    await page.getByRole("heading", { name: "Manual fallback" }).waitFor();
    await assertReport(page);
    await importLink(page, "https://www.linkedin.com/jobs/search?keywords=sql");
    await page.getByRole("alert").getByText(/supported individual job link/u).waitFor();
    await importLink(page, "https://127.0.0.1/");
    await page.getByRole("alert").getByText(/valid public HTTPS/u).waitFor();
    console.log("PASS failed extraction recovery to the full report, search page and unsafe URL rejection");

    await importLink(page, "https://job-boards.greenhouse.io/careerpilot-fixture/jobs/125");
    await page.waitForURL("**/analysis");
    await page.getByRole("alert").getByText(/AI comparison could not be generated/u).waitFor();
    await page.getByText("Review or adjust the comparison").click();
    const manual = page.getByRole("group", { name: "Requirement 1" });
    await manual.getByRole("textbox", { name: "Requirement", exact: true }).fill("Build reports using SQL.");
    await manual.getByLabel("Experience from your CV").selectOption("2");
    await page.getByRole("button", { name: "Compare CV", exact: true }).click();
    await page.getByRole("heading", { name: /CV match score: 100%/u }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: /CV match score: 100%/u }).waitFor();
    console.log("PASS AI failure supports a saved manual comparison");

    await importLink(page, "https://job-boards.greenhouse.io/careerpilot-fixture/jobs/129");
    await page.waitForURL("**/analysis");
    await page.getByRole("alert").getByText(/Groq’s rate limit has been reached\. Try again in about 1 sec/u).waitFor();
    await page.getByRole("button", { name: "Analyze CV match" }).click();
    await assertReport(page);
    console.log("PASS Groq rate-limit message and successful retry");

    await importLink(page, "https://job-boards.greenhouse.io/careerpilot-fixture/jobs/130");
    await page.waitForURL("**/analysis");
    await page.getByRole("alert").getByText(/Groq rejected this comparison as too large/u).waitFor();
    console.log("PASS Groq request-size error message");

    await importLink(page, "https://job-boards.greenhouse.io/careerpilot-fixture/jobs/127");
    await page.waitForURL("**/analysis");
    await page.getByRole("heading", { name: /CV match score: 100%/u }).waitFor();
    await page.getByText("No supported keywords were detected in this posting.").waitFor();
    await page.getByRole("link", { name: "Tailor CV for this listing" }).click();
    await page.getByRole("button", { name: "Generate tailored draft" }).click();
    await page.getByRole("heading", { name: "Suggested changes" }).waitFor();
    await page.getByText("Prepare operational summaries.", { exact: true }).waitFor();
    await page.getByText(/Experience · CV line 2/u).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Suggested changes" }).waitFor();
    for (const width of [320, 700, 920, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      const screenshots = process.env.CAREERPILOT_UI_SCREENSHOTS;
      if (screenshots && (width === 320 || width === 1440)) {
        await mkdir(screenshots, { recursive: true });
        await page.screenshot({ path: resolve(screenshots, `tailored-cv-${width}.png`), animations: "disabled", fullPage: true });
      }
    }
    await page.getByRole("link", { name: "Continue to skill practice" }).click();
    await page.waitForURL("**/offer");
    await page.getByRole("navigation", { name: "Preparation journey" }).waitFor();
    await page.getByRole("link", { name: "Review preparation resources" }).click();
    await page.waitForURL("**/analysis#preparation-plan-heading");
    await page.getByRole("heading", { name: "Your preparation plan" }).waitFor();
    await page.waitForFunction(() => {
      const heading = document.querySelector("#preparation-plan-heading");
      const bounds = heading?.getBoundingClientRect();
      return bounds && bounds.top >= 0 && bounds.bottom <= window.innerHeight;
    });
    await page.getByRole("link", { name: "View practice plan" }).click();
    await page.waitForURL("**/offer");
    await page.setViewportSize({ width: 320, height: 844 });
    const mark = page.getByRole("button", { name: /Mark as practiced: Prepare operational summaries/u });
    await mark.waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const revised = page.getByRole("link", { name: "Review revised CV" });
    assert.equal(await revised.count(), 0);
    await mark.click();
    await revised.waitFor();
    await page.reload();
    await page.getByText("Self-reported practice", { exact: true }).waitFor();
    await revised.click();
    await page.waitForURL("**/revised-cv");
    await page.getByText(/Built SQL reports for the operations team/u).waitFor();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download revised CV" }).click();
    assert.equal((await download).suggestedFilename(), "revised-cv.txt");
    await page.getByRole("link", { name: "Back to skill practice" }).click();
    await page.getByRole("button", { name: /Undo practice: Prepare operational summaries/u }).click();
    await mark.waitFor();
    assert.equal(await revised.count(), 0);
    await mark.click();
    await revised.waitFor();
    await page.getByRole("link", { name: "Your CV", exact: true }).click();
    await page.getByLabel("CV file").setInputFiles({ ...cv, name: "new-practice-version.txt" });
    await page.getByRole("button", { name: "Upload CV" }).click();
    await page.waitForURL("**/analysis");
    await page.getByRole("button", { name: "Recalculate CV match" }).click();
    await page.getByRole("link", { name: "View practice plan" }).click();
    await mark.waitFor();
    assert.equal(await revised.count(), 0);
    await page.setViewportSize({ width: 1440, height: 900 });
    console.log("PASS self-reported practice persists, unlocks evidence-based export, supports undo, and resets for a new CV");
    console.log("PASS tailored draft uses cited CV evidence even without recognized keywords");

    await importLink(page, "https://job-boards.greenhouse.io/careerpilot-fixture/jobs/128");
    await page.waitForURL("**/analysis");
    await page.getByRole("heading", { name: /CV match score: 0%/u }).waitFor();
    const noEvidenceAnalysis = page.url();
    await page.getByRole("link", { name: "Tailor CV for this listing" }).click();
    await page.getByRole("heading", { name: "No relevant CV evidence yet" }).waitFor();
    await page.getByRole("link", { name: "Review CV evidence" }).click();
    await page.waitForURL(noEvidenceAnalysis);
    console.log("PASS tailored CV empty state returns to the right comparison");

    const other = await browser.newPage();
    await register(other, "Other");
    const inaccessible = await other.goto(report);
    assert.equal(inaccessible.status(), 404);
    await other.getByRole("heading", { name: "Page unavailable" }).waitFor();
    assert.equal(await other.getByRole("heading", { name: "Corrected Data Analyst" }).count(), 0);
    console.log("PASS cross-account report access rejected");

    const naukri = "https://www.naukri.com/job-listings-ai-engineer-example-bengaluru-251126502563";
    await importLink(other, `${naukri}?src=search`);
    await other.waitForURL("**/setup");
    await other.getByRole("heading", { name: "AI Engineer", exact: true }).waitFor();
    await other.getByText(/Example Analytics · Bengaluru/u).waitFor();
    await other.getByRole("paragraph").filter({ hasText: /explain aggregate metrics to stakeholders/u }).waitFor();
    assert.equal(await other.getByRole("link", { name: "Original posting" }).getAttribute("href"), naukri);
    assert.equal(await other.getByText(/A different job/u).count(), 0);
    console.log("PASS Naukri posting import with Your Impact and minimum qualifications");

    await verifyProviderReport(other, "https://www.linkedin.com/jobs/view/reporting-analyst-9876543210?trk=fixture");
    await other.getByRole("heading", { name: "Portal Reporting Analyst", exact: true }).waitFor();
    await assertReport(other);
    console.log("PASS Tavily posting extraction through automatic CV analysis");

    await other.setViewportSize({ width: 320, height: 844 });
    await other.getByRole("navigation", { name: "Main", exact: true }).getByRole("link", { name: "Find jobs" }).click();
    await other.getByText(/Titles suggested from your CV/u).click();
    await other.getByRole("button", { name: "Add Data Analyst", exact: true }).click();
    assert.equal(await other.getByLabel("Search titles").inputValue(), "Data Analyst");
    await other.getByRole("button", { name: "Save search titles" }).click();
    await other.getByText("Search titles saved.", { exact: true }).waitFor();
    await other.getByLabel("Preferred location (optional)").press("Enter");
    await other.getByRole("link", { name: "Operations Analyst Intern", exact: true }).waitFor();
    assert.ok(await other.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await other.getByRole("button", { name: "Prepare for Operations Analyst Intern", exact: true }).click();
    await other.waitForURL("**/setup");
    await other.getByRole("heading", { name: "Operations Analyst Intern", exact: true }).waitFor();
    console.log("PASS mobile job discovery results and prepare action");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
