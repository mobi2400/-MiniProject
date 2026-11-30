import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const loadTestTool = createRequire(resolve(process.env.CAREERPILOT_TEST_TOOLS ?? ".", "package.json"));
const { chromium } = loadTestTool("playwright-core");
const origin = new URL(process.env.CAREERPILOT_E2E_URL ?? "http://127.0.0.1:3101");
assert.ok(["127.0.0.1", "localhost"].includes(origin.hostname) && origin.protocol === "http:");

const executablePath = process.env.CAREERPILOT_BROWSER;
const browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: "chrome" }), headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const screenshots = process.env.CAREERPILOT_UI_SCREENSHOTS;
  if (screenshots) await mkdir(screenshots, { recursive: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(new URL("/account?mode=register", origin).href);
  await page.getByLabel("Email").fill(`workspace-${Date.now()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("browser-test-only-password");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL("**/profile");
  await page.getByLabel("Name", { exact: true }).fill("Demo Candidate");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByText("Profile saved.").waitFor();

  const nav = page.getByRole("navigation", { name: "Main", exact: true });
  const dashboard = nav.getByRole("link", { name: "Dashboard" });
  for (const [label, path] of [["Dashboard", "/dashboard"], ["Find jobs", "/jobs"], ["Profile", "/profile"]]) {
    const link = nav.getByRole("link", { name: label });
    const navPosition = await nav.boundingBox();
    const started = performance.now();
    await link.click();
    await page.waitForURL(new URL(path, origin).href);
    assert.equal(await link.getAttribute("aria-current"), "page");
    if (path === "/dashboard") await page.getByRole("link", { name: "Add your first job" }).waitFor();
    if (path === "/jobs") {
      let shownAfter;
      if (process.env.CAREERPILOT_TEST_SEARCH_DELAY_MS) {
        await page.getByRole("status", { name: "", exact: true }).filter({ hasText: "Loading CareerPilot…" }).waitFor();
        shownAfter = Math.round(performance.now() - started);
        assert.deepEqual(await nav.boundingBox(), navPosition);
        if (screenshots) await page.screenshot({ path: resolve(screenshots, "navigation-loading.png"), animations: "disabled" });
      }
      await page.getByRole("heading", { name: "Find jobs", exact: true }).waitFor();
      if (shownAfter !== undefined) console.log(`PASS loading feedback appeared after ${shownAfter}ms and Find jobs rendered after ${Math.round(performance.now() - started)}ms with a delayed response`);
      assert.deepEqual(await nav.boundingBox(), navPosition);
      assert.equal(await page.getByRole("button", { name: "Find matching jobs" }).isDisabled(), true);
      await page.getByText("Save a search title to find matching jobs.").waitFor();
      const save = page.getByRole("button", { name: "Save search titles" });
      await save.hover();
      assert.equal(await save.evaluate((el) => getComputedStyle(el).transform), "none");
      await save.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      assert.equal(await save.evaluate((el) => getComputedStyle(el).outlineWidth), "2px");
      if (screenshots) await page.screenshot({ path: resolve(screenshots, "jobs-desktop.png"), animations: "disabled" });
    }
  }
  const add = page.getByRole("banner").getByRole("link", { name: "Add a job" });
  await add.click();
  await page.waitForURL("**/preparations/new");
  assert.equal(await add.getAttribute("aria-current"), "page");
  await page.getByRole("textbox", { name: /^Role title/u }).fill("Junior Data Analyst");
  const legacySchema = process.env.CAREERPILOT_E2E_BEFORE_PRACTICE === "1";
  await page.getByRole("textbox", { name: /^Job description/u }).fill("Requirements\nBuild reports with SQL joins and explain the results.");
  await page.getByRole("button", { name: "Save job and continue" }).click();
  await page.waitForURL("**/setup");
  assert.equal(await dashboard.getAttribute("aria-current"), "location");
  assert.equal(await page.locator(".workspace-content > main:not(.route-loading)").evaluate((el) => getComputedStyle(el).animationName), "route-enter");
  const firstSetup = page.url();
  await page.getByLabel("CV file").setInputFiles({ name: "demo.txt", mimeType: "text/plain", buffer: Buffer.from("Experience\nBuilt reports with SQL joins.\n") });
  await page.getByRole("button", { name: "Upload CV" }).click();
  await page.getByRole("link", { name: "Compare CV with this job" }).click();
  await page.waitForURL("**/analysis");
  const requirement = page.getByRole("group", { name: "Requirement 1" });
  await requirement.getByRole("textbox", { name: "Requirement", exact: true }).fill(legacySchema ? "Explain the results" : "SQL joins");
  await requirement.getByLabel("Experience from your CV").selectOption("2");
  await page.getByRole("button", { name: "Compare CV", exact: true }).click();
  await page.getByText(/matches this job: 100%/u).waitFor();
  if (legacySchema) {
    await page.reload();
    await page.getByRole("heading", { name: /matches this job: 100%/u }).waitFor();
    await page.getByText("Review or adjust the comparison", { exact: true }).click();
    await requirement.getByRole("textbox", { name: "Requirement", exact: true }).fill("Explain reporting results");
    await page.getByRole("button", { name: "Compare CV", exact: true }).click();
    await page.getByText("Explain reporting results", { exact: true }).waitFor();
    await page.reload();
    await page.getByText("Explain reporting results", { exact: true }).waitFor();
    await page.getByRole("link", { name: "View practice plan" }).click();
    await page.getByText(/Saving self-guided practice is temporarily unavailable/u).waitFor();
    assert.equal(await page.getByRole("button", { name: /^Mark as practiced/u }).count(), 0);
    console.log("PASS CV match loads and saves while the practice migration is pending");
  }
  await add.click();
  await page.waitForURL("**/preparations/new");
  await page.getByRole("textbox", { name: /^Role title/u }).fill("Software Engineer Intern");
  await page.getByRole("textbox", { name: /^Job description/u }).fill("Requirements\nDocument and test new features.");
  await page.getByRole("button", { name: "Save job and continue" }).click();
  await page.waitForURL("**/setup");
  await dashboard.click();
  await page.waitForURL("**/dashboard");
  const roleProgress = page.getByRole("region", { name: "Role progress" });
  const savedJobs = page.getByRole("region", { name: "Saved jobs", exact: true });
  await roleProgress.getByText("Software Engineer Intern", { exact: true }).waitFor();
  await roleProgress.locator("dt").filter({ hasText: /^CV match$/u }).locator("..").getByText("Pending", { exact: true }).waitFor();
  await savedJobs.getByRole("link", { name: /Junior Data Analyst/u }).click();
  await page.waitForURL("**/dashboard?role=*");
  await roleProgress.getByText("100%", { exact: true }).waitFor();
  assert.equal(await roleProgress.getByRole("link", { name: "Job and CV" }).getAttribute("href"), new URL(firstSetup).pathname);
  assert.equal(await page.locator(".candidate-resume h2").evaluate((el) => getComputedStyle(el).color), "rgb(255, 255, 255)");

  if (screenshots) {
    await page.screenshot({ path: resolve(screenshots, "dashboard-desktop.png"), animations: "disabled", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: resolve(screenshots, "dashboard-mobile.png"), animations: "disabled", fullPage: true });
  }

  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await dashboard.click();
  await page.waitForURL("**/dashboard");
  assert.equal(await page.locator(".workspace-content > main:not(.route-loading)").evaluate((el) => getComputedStyle(el).animationName), "none");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await savedJobs.getByRole("link", { name: /Junior Data Analyst/u }).focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/dashboard?role=*");
  await roleProgress.getByText("100%", { exact: true }).waitFor();
  await add.waitFor();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(origin.href);
  await page.goto(new URL("/dashboard", origin).href);
  await page.waitForURL("**/account");
  assert.deepEqual(errors, []);
  console.log("PASS workspace navigation, empty dashboard, role-scoped comparison, keyboard selection, narrow viewport, reduced motion, and sign-out");
} finally {
  await browser.close();
}
