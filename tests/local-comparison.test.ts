import assert from "node:assert/strict";
import { test } from "node:test";
import { compareCvLocally } from "../lib/local-comparison";

test("scores explicit requirements against real CV lines without inferring qualifications", () => {
  const description = [
    "## Responsibilities", "- Maintain the team dashboard.",
    "## Minimum qualifications", "- Python", "- 5 years of experience using SQL joins.",
    "## Preferred qualifications", "- Power BI dashboards", "- Python",
    "## Benefits", "- Remote working options",
  ].join("\n");
  const report = compareCvLocally(description, [
    { line: 2, section: "Skills", excerpt: "Python" },
    { line: 4, section: "Experience", excerpt: "Used SQL in weekly reports." },
    { line: 7, section: "Projects", excerpt: "Currently learning Power BI dashboards." },
  ]);
  assert.equal(report?.analysis.method, "local");
  assert.deepEqual(report?.items.map(({ title, required, evidence, partial }) => ({ title, required, evidence, partial })), [
    { title: "Python", required: true, evidence: "2", partial: false },
    { title: "5 years of experience using SQL joins.", required: true, evidence: "4", partial: true },
    { title: "Power BI dashboards", required: false, evidence: "", partial: false },
  ]);
  assert.equal(report?.analysis.details[1].evidenceQuote, "Used SQL in weekly reports.");
});

test("does not produce a score from responsibilities alone", () => {
  assert.equal(compareCvLocally("## Responsibilities\n- Build dashboards for our team.", []), null);
});
