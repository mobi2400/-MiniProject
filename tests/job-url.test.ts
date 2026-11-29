import assert from "node:assert/strict";
import test from "node:test";
import { importGreenhouseJob } from "../lib/job-listing";
import { greenhouseJobUrl, parseJobUrl, readBoundedJson } from "../lib/job-url";

const posting = "https://boards.greenhouse.io/example/jobs/123?utm_source=jobs#details";

test("validates public HTTPS URL shape and recognizes a single Greenhouse posting", () => {
  assert.deepEqual(greenhouseJobUrl(parseJobUrl(posting)!), {
    board: "example", listingId: "123", canonicalUrl: "https://job-boards.greenhouse.io/example/jobs/123",
  });
  assert.equal(greenhouseJobUrl(parseJobUrl("https://boards.greenhouse.io/example")!), null);
  assert.equal(greenhouseJobUrl(parseJobUrl("https://boards.greenhouse.io.other.com/example/jobs/123")!), null);
  for (const input of ["http://example.com", "file:///private", "https://127.1", "https://[::1]", "https://169.254.169.254",
    "https://10.0.0.1", "https://localhost", "https://service.internal", "https://a.example.com:8443",
    "https://user:secret@example.com", "https://example.com\\other.com", "https://example.com/a b"]) {
    assert.equal(parseJobUrl(input), null, input);
  }
});

test("imports the full Greenhouse description from a fixed API host with redirects disabled", async () => {
  const html = "&lt;p&gt;Responsibilities: Build dashboards from sales data and explain findings to the product team.&lt;/p&gt;" +
    "&lt;p&gt;Requirements: Write SQL joins and validate data quality.&lt;/p&gt;";
  const result = await importGreenhouseJob(parseJobUrl(posting)!, async (url, options) => {
    assert.equal(url, "https://boards-api.greenhouse.io/v1/boards/example/jobs/123");
    assert.equal(options?.redirect, "error");
    return Response.json({ id: 123, title: "Analyst", company_name: "Example", content: html, location: { name: "Remote" } });
  });
  assert.equal(result?.company, "Example");
  assert.equal(result?.location, "Remote");
  assert.match(result?.description ?? "", /sales data[\s\S]*Write SQL joins/u);
  assert.doesNotMatch(result?.description ?? "", /<p>/u);
});

test("rejects unavailable, mismatched, and incomplete content", async () => {
  const url = parseJobUrl(posting)!;
  assert.equal(await importGreenhouseJob(url, async () => new Response(null, { status: 404 })), null);
  assert.equal(await importGreenhouseJob(url, async () => Response.json({ id: 123, title: "Analyst", content: "Apply now" })), null);
  assert.equal(await importGreenhouseJob(url, async () => Response.json({ id: 999, title: "Analyst", content: "Long text ".repeat(15) })), null);
  await assert.rejects(readBoundedJson(Response.json("abcdef"), 4), /too large/u);
  await assert.rejects(importGreenhouseJob(url, async () => new Response(null, { status: 302 })), /unavailable/u);
});
