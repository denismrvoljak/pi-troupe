import assert from "node:assert/strict";
import test from "node:test";
import { buildSurveyBatches, buildSurveyBatchPrompt, defaultSurveyBatchSize, mergeBatchRows } from "../src/batch.ts";

test("survey batch sizing balances progress and overhead", () => {
  assert.equal(defaultSurveyBatchSize(20), 10);
  assert.equal(defaultSurveyBatchSize(99), 10);
  assert.equal(defaultSurveyBatchSize(100), 25);
  assert.equal(defaultSurveyBatchSize(500), 25);
});

test("buildSurveyBatches creates deterministic respondent ranges", () => {
  const batches = buildSurveyBatches(25, 10);
  assert.deepEqual(batches.map((b) => [b.batchNumber, b.start, b.end, b.count]), [
    [1, 1, 10, 10],
    [2, 11, 20, 10],
    [3, 21, 25, 5],
  ]);
});

test("survey batch prompt requires exact responseRows ids", () => {
  const prompt = buildSurveyBatchPrompt({ scenario: "Pricing", kind: "survey", sampleSize: 25, surveyQuestions: ["Buy?"] }, { batchNumber: 2, start: 11, end: 20, count: 10 }, 25);
  assert.match(prompt, /batch 2/);
  assert.match(prompt, /R011/);
  assert.match(prompt, /R020/);
  assert.match(prompt, /BEGIN_PI_TROUPE_JSON/);
  assert.match(prompt, /responseRows/);
});

test("mergeBatchRows de-duplicates by respondentId", () => {
  const rows = mergeBatchRows([
    [{ respondentId: "R001", quote: "a" }, { respondentId: "R002", quote: "b" }],
    [{ respondentId: "R002", quote: "dup" }, { respondentId: "R003", quote: "c" }],
  ]);
  assert.deepEqual(rows.map((r) => r.respondentId), ["R001", "R002", "R003"]);
  assert.equal(rows[1].quote, "b");
});
