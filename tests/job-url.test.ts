import assert from "node:assert/strict";
import test from "node:test";
import { companyJobUrl, parseCompanyJobMarkup, publicPostingAddress } from "../lib/company-job-posting";
import { importGreenhouseJob } from "../lib/job-listing";
import { importJobPosting } from "../lib/job-url-import";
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

test("imports Lever description, responsibilities and qualifications from the same posting", async () => {
  const id = "b61f9940-4221-4828-82ab-542dbe3572cb";
  const url = parseJobUrl(`https://jobs.eu.lever.co/example/${id}`)!;
  const result = await importJobPosting(url, async (endpoint) => {
    assert.equal(endpoint, `https://api.eu.lever.co/v0/postings/example/${id}`);
    return Response.json({ id, text: "Analyst", descriptionPlain: "Analyze customer retention and work with other teams.",
      lists: [{ text: "Qualifications", content: "<ul><li>Write SQL joins</li><li>Build dashboards</li></ul>" }],
      categories: { location: "Remote" } });
  });
  assert.match(result?.description ?? "", /Qualifications[\s\S]*Write SQL joins/u);
  assert.equal(result?.location, "Remote");
});

test("only submits recognized posting URLs and discards ambiguous or mismatched Tavily extraction", async () => {
  const canonical = "https://www.linkedin.com/jobs/view/data-analyst-1234";
  const url = parseJobUrl(`${canonical}?trk=search#about`)!;
  const content = "# Data Analyst\nCompany: Example\nLocation: Remote\n## Responsibilities\n" +
    "Build dashboards, review datasets, and present findings to the product team.\n## Qualifications\n" +
    "Use SQL joins, verify source data, and explain aggregate metrics to stakeholders.\n";
  const result = await importJobPosting(url, async (endpoint, options) => {
    assert.equal(endpoint, "https://api.tavily.com/extract");
    assert.deepEqual(JSON.parse(String(options?.body)).urls, [canonical]);
    assert.equal(options?.redirect, "error");
    return Response.json({ results: [{ url: canonical, raw_content: content }] });
  }, "fixture-key");
  assert.equal(result?.company, "Example");
  assert.equal(result?.title, "Data Analyst");
  assert.equal(await importJobPosting(url, async () => Response.json({ results: [{
    url: canonical, raw_content: `${content}\n# Other Analyst Job`,
  }] }), "fixture-key"), null);
  assert.equal(await importJobPosting(url, async () => Response.json({ results: [{
    url: "https://www.linkedin.com/jobs/view/5678", raw_content: content,
  }] }), "fixture-key"), null);
  assert.equal(await importJobPosting(url, async () => Response.json({ results: [], failed_results: [{ url: canonical }] }), "fixture-key"), null);
  const unexpectedFetch = async () => { throw new Error("Unsupported URL must not trigger an outbound request"); };
  assert.equal(await importJobPosting(parseJobUrl("https://www.linkedin.com/jobs/search?currentJobId=1234")!, unexpectedFetch, "fixture-key"), null);
  assert.equal(await importJobPosting(parseJobUrl("https://www.linkedin.com.other.com/jobs/view/1234")!, unexpectedFetch, "fixture-key"), null);
});

test("imports a Naukri job description with Your Impact and preserves the posting metadata", async () => {
  const canonical = "https://www.naukri.com/job-listings-ai-engineer-example-bengaluru-251126502563";
  const content = [
    "# AI Engineer", "[Example](https://www.naukri.com/example-jobs-careers-59823)",
    "[Bengaluru](https://www.naukri.com/jobs-in-bangalore)", "Continue with Google",
    "## Job description", "### Your Impact", "Build reporting tools with the operations team and present the results to stakeholders.",
    "### Minimum Qualifications", "Write production SQL joins and document how each report handles missing values.",
    "Role: [Engineer](https://www.naukri.com/engineer-jobs)", "UG: Any Graduate",
    "## About company", "Company footer.", "## Similar jobs", "### Another employer",
  ].join("\n\n");
  const extract = (raw_content: string) => async () => Response.json({ results: [{ url: canonical, raw_content }] });
  const result = await importJobPosting(new URL(`${canonical}?src=search`), extract(content), "fixture-key");
  assert.equal(result?.title, "AI Engineer");
  assert.equal(result?.company, "Example");
  assert.equal(result?.location, "Bengaluru");
  assert.equal(result?.url, canonical);
  assert.match(result?.description ?? "", /Your Impact[\s\S]+Minimum Qualifications/u);
  assert.doesNotMatch(result?.description ?? "", /Continue with Google|Any Graduate|Another employer/u);
  assert.equal(await importJobPosting(new URL(canonical), extract(content.replace("Minimum Qualifications", "Disclaimer")), "fixture-key"), null);
});

test("accepts one company-site JobPosting and rejects a directory, duplicate, or mismatched posting", () => {
  const url = new URL("https://careers.example.com/jobs/data-analyst?utm_source=jobs&utm_medium=web");
  const canonical = new URL(companyJobUrl(url)!);
  assert.equal(canonical.href, "https://careers.example.com/jobs/data-analyst");
  assert.equal(companyJobUrl(new URL("https://careers.example.com/jobs/search")), null);
  const description = "<p>Work with business teams to build reliable dashboards and explain important customer trends.</p>" +
    "<ul><li>Use SQL joins and communicate your findings.</li></ul>";
  const job = { "@type": "JobPosting", title: "Data Analyst", description, url: canonical.href,
    hiringOrganization: { name: "Example" }, jobLocation: { address: { addressLocality: "Bengaluru", addressCountry: "India" } } };
  function markup(input: unknown) { return `<script type='application/ld+json'>${JSON.stringify(input)}</script>`; }
  const result = parseCompanyJobMarkup(markup({ "@graph": [{ "@type": "Organization" }, job] }), canonical);
  assert.equal(result?.company, "Example");
  assert.equal(result?.location, "Bengaluru, India");
  assert.match(result?.description ?? "", /customer trends[\s\S]*Use SQL joins/u);
  assert.equal(parseCompanyJobMarkup(markup([job, job]), canonical), null);
  assert.equal(parseCompanyJobMarkup(markup({ ...job, url: "https://careers.example.com/jobs/another" }), canonical), null);
  assert.equal(parseCompanyJobMarkup(markup({ ...job, validThrough: "2000-01-01" }), canonical), null);
});

test("company-site fetch destinations exclude non-public and non-IPv4 addresses", () => {
  assert.equal(publicPostingAddress("8.8.8.8"), true);
  for (const address of ["0.0.0.0", "10.0.0.1", "100.85.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1",
    "192.0.0.1", "192.168.0.1", "198.18.0.1", "198.51.100.1", "203.0.113.1", "224.0.0.1", "255.255.255.255", "::1", "::ffff:127.0.0.1"]) {
    assert.equal(publicPostingAddress(address), false, address);
  }
});
