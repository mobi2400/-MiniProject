const live = globalThis.fetch;
let simulatedRateLimit = false;
const searchDelay = Number(process.env.CAREERPILOT_TEST_SEARCH_DELAY_MS);
if (searchDelay > 0) {
  // This fixture is loaded synchronously by Node's --require option.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pool } = require("pg");
  const query = Pool.prototype.query;
  Pool.prototype.query = function (text, ...args) {
    if (typeof text === "string" && text.includes("SELECT titles_json FROM job_search_preferences")) {
      return new Promise((resolve) => setTimeout(resolve, searchDelay)).then(() => query.call(this, text, ...args));
    }
    return query.call(this, text, ...args);
  };
}
globalThis.fetch = (input, options) => {
  const target = String(input instanceof Request ? input.url : input);
  if (process.env.GROQ_API_KEY !== "local-e2e-fixture") return live(input, options);
  if (target === "https://api.tavily.com/search" && process.env.TAVILY_API_KEY === "local-e2e-fixture") {
    return Promise.resolve(Response.json({ results: [{
      title: "Operations Analyst Intern at Example Analytics",
      url: "https://job-boards.greenhouse.io/careerpilot-fixture/jobs/126",
      content: "Support the operations team by writing SQL joins, reviewing reports, and explaining changes in weekly metrics.",
    }] }));
  }
  if (target === "https://api.tavily.com/extract" && process.env.TAVILY_API_KEY === "local-e2e-fixture") {
    const posting = "https://www.linkedin.com/jobs/view/reporting-analyst-9876543210";
    return (async () => {
      const { urls } = JSON.parse(options?.body ?? await input.clone().text());
      const naukri = "https://www.naukri.com/job-listings-ai-engineer-example-bengaluru-251126502563";
      if (urls.length === 1 && urls[0] === naukri) {
        return Response.json({ results: [{ url: naukri, raw_content: [
          "# AI Engineer", "[Example Analytics](https://www.naukri.com/example-jobs-careers-59823)",
          "[Bengaluru](https://www.naukri.com/jobs-in-bangalore)", "## Job description", "### Your Impact",
          "Build dashboards, review datasets, and present findings to the operations and product teams.",
          "### Minimum Qualifications", "Write SQL joins, verify source data, and explain aggregate metrics to stakeholders.",
          "## About company", "Company profile footer.", "## Similar jobs", "### A different job",
        ].join("\n\n") }] });
      }
      if (urls.length !== 1 || urls[0] !== posting) return Response.json({ results: [] });
      return Response.json({ results: [{ url: posting, raw_content: [
        "# Portal Reporting Analyst", "Company: Example Analytics", "Location: Remote", "## Responsibilities",
        "Build reports for the operations team and work with business stakeholders.", "## Requirements",
        "Build reports using SQL.", "Write SQL joins.", "## Preferred qualifications", "Build Power BI dashboards.",
      ].join("\n") }] });
    })();
  }
  if (target.startsWith("https://boards-api.greenhouse.io/v1/boards/careerpilot-fixture/jobs/")) {
    const id = Number(target.split("/").at(-1));
    if (![123, 124, 125, 127, 128, 129, 130].includes(id)) return Promise.resolve(new Response(null, { status: 404 }));
    const requirementsOnly = {
      127: "Prepare operational summaries.",
      128: "Facilitate workshop retrospectives.",
    }[id];
    return Promise.resolve(Response.json({ id, title: id === 123 ? "Junior Data Analyst" : "Reporting Analyst",
      company_name: "Example Analytics", location: { name: "Remote" },
      content: requirementsOnly ? `<p>Join our small operations team and support program leads during their weekly planning meetings.</p><h2>Requirements</h2><p>${requirementsOnly}</p>` : "<h2>Responsibilities</h2><p>Build reports for the operations team and work with business stakeholders.</p><h2>Requirements</h2><ul><li>Build reports using SQL.</li><li>Write SQL joins.</li></ul><h2>Preferred qualifications</h2><ul><li>Build Power BI dashboards.</li></ul>" +
        (id === 125 ? "<p>Simulated provider error for browser verification.</p>" : "") +
        (id === 129 ? "<p>Simulated provider rate limit for browser verification.</p>" : "") +
        (id === 130 ? "<p>Simulated request size limit for browser verification.</p>" : ""),
    }));
  }
  if (target === "https://api.groq.com/openai/v1/chat/completions") {
    return (async () => {
      const body = JSON.parse(options?.body ?? await input.clone().text());
      const { description, excerpts } = JSON.parse(body.messages.find(({ role }) => role === "user").content);
      if (description.includes("Simulated provider error for browser verification.")) return new Response(null, { status: 503 });
      if (description.includes("Simulated request size limit for browser verification.")) return new Response(null, { status: 413 });
      if (!simulatedRateLimit && description.includes("Simulated provider rate limit for browser verification.")) {
        simulatedRateLimit = true;
        return new Response(null, { status: 429, headers: { "retry-after": "8" } });
      }
      const reportLine = excerpts.find(({ excerpt }) => /SQL reports/i.test(excerpt));
      const report = String(reportLine?.line ?? "");
      const evidenceQuote = reportLine?.excerpt ?? "";
      const items = [
        { title: "Prepare operational summaries.", required: true, evidence: report, partial: false, evidenceQuote,
          category: "Experience", explanation: "The CV describes producing reports for the operations team." },
        { title: "Facilitate workshop retrospectives.", required: true, evidence: "", partial: false, evidenceQuote: "",
          category: "Soft skills", explanation: "The CV does not describe facilitation." },
        { title: "Build reports using SQL.", required: true, evidence: report, partial: false, evidenceQuote,
          category: "Technical skills", explanation: "The CV describes building reports in SQL." },
        { title: "Write SQL joins.", required: true, evidence: report, partial: true, evidenceQuote,
          category: "Technical skills", explanation: "The CV shows SQL reporting, but does not explain any joins." },
        { title: "Build Power BI dashboards.", required: false, evidence: "", partial: false, evidenceQuote: "",
          category: "Technical skills", explanation: "The CV has no evidence of Power BI work." },
      ].filter(({ title }) => description.includes(title));
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const responsibilities = ["Build reports for the operations team and work with business stakeholders."];
      const inferred = [{ topic: "Explain a report to a nontechnical audience", quote: responsibilities[0] }];
      return Response.json({ choices: [{ finish_reason: "stop", message: {
        content: JSON.stringify({ items, responsibilities, inferred, industry: "", location: "" }),
      } }] });
    })();
  }
  return live(input, options);
};
