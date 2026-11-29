import assert from "node:assert/strict";
import test from "node:test";
import { calculateCvFit } from "../lib/cv-fit";
import { buildPreparationPlan } from "../lib/preparation-plan";

test("scores demonstrated, partial, and missing items with the baseline weights", () => {
  assert.equal(calculateCvFit([
    { match: "demonstrated", required: true }, { match: "partial", required: true }, { match: "missing", required: false },
  ]), 60);
  assert.equal(calculateCvFit([]), null);
});

test("prioritizes gaps, combines projects and treats qualifications separately", () => {
  const plan = buildPreparationPlan([
    { id: 1, title: "Power BI dashboards", required: false, evidence: "", partial: false },
    { id: 2, title: "Write SQL joins", required: true, evidence: "3", partial: true },
    { id: 3, title: "3 years of Python experience", required: true, evidence: "", partial: false },
    { id: 4, title: "Use Git", required: true, evidence: "5", partial: false },
  ]);
  assert.deepEqual(plan.actions.map(({ item }) => item.id), [2, 3, 1]);
  assert.equal(plan.actions[0].resource?.topic, "SQL joins");
  assert.equal(plan.actions[1].qualification, true);
  assert.equal(plan.actions[1].resource, undefined);
  assert.deepEqual([...plan.projects[0].topics], ["SQL joins", "Power BI dashboards"]);
  assert.equal(plan.hypotheticalScore, 57);
  assert.deepEqual(plan.simulatedTopics, ["Write SQL joins"]);
});
