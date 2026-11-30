import assert from "node:assert/strict";
import test from "node:test";
import { practiceProgress } from "../lib/training";

test("practice completion requires all self-guided marks and any available skill checks", () => {
  const manual = { id: 1, title: "Facilitate team retrospectives" };
  const checked = { id: 2, title: "SQL joins" };
  const passes = [{ score: 100 }, { score: 100 }];
  assert.equal(practiceProgress([manual], [], []).ready, false);
  assert.equal(practiceProgress([manual], [1], []).ready, true);
  assert.equal(practiceProgress([manual, checked], [1, 2], []).ready, false);
  assert.equal(practiceProgress([manual, checked], [], passes).ready, false);
  assert.equal(practiceProgress([manual, checked], [1], passes).ready, true);
});
