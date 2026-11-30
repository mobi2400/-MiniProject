import assert from "node:assert/strict";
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
    await link.click();
    await page.waitForURL(new URL(path, origin).href);
    assert.equal(await link.getAttribute("aria-current"), "page");
  }
  const add = page.getByRole("banner").getByRole("link", { name: "Add a job" });
  await add.click();
  await page.waitForURL("**/preparations/new");
  assert.equal(await add.getAttribute("aria-current"), "page");
  await page.getByRole("textbox", { name: /^Role title/u }).fill("Junior Data Analyst");
  await page.getByRole("textbox", { name: /^Job description/u }).fill("Requirements\nBuild reports with SQL joins and explain the results.");
  await page.getByRole("button", { name: "Save job and continue" }).click();
  await page.waitForURL("**/setup");
  assert.equal(await dashboard.getAttribute("aria-current"), "location");
  assert.equal(await page.locator(".workspace-content").evaluate((el) => getComputedStyle(el).animationName), "workspace-enter");

  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await dashboard.click();
  await page.waitForURL("**/dashboard");
  assert.equal(await page.locator(".workspace-content").evaluate((el) => getComputedStyle(el).animationName), "none");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await add.waitFor();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(origin.href);
  await page.goto(new URL("/dashboard", origin).href);
  await page.waitForURL("**/account");
  console.log("PASS workspace navigation, route state, narrow viewport, reduced motion, and sign-out");
} finally {
  await browser.close();
}
