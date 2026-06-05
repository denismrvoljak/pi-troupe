import assert from "node:assert/strict";
import test from "node:test";
import { buildResponseRows, responseRowsToCsv, responseRowsToJsonl } from "../src/export.ts";
import { buildSimulationPrompt } from "../src/prompt.ts";

test("survey result exports response rows as CSV and JSONL", () => {
  const rows = buildResponseRows({
    scenario: "Pricing",
    kind: "survey",
    rounds: 1,
    personas: [],
    transcript: [],
    surveySummary: {
      sampleSize: 2,
      responses: [
        { respondentId: "R001", segment: "solo", persona: "Indie", rating: 4, quote: "Useful", concern: "price", recommendation: "ship" },
        { respondentId: "R002", segment: "team", persona: "Lead", rating: 3, quote: "Needs trust", concern: "security", recommendation: "docs" },
      ],
    },
    findings: [],
    tensions: [],
    opportunities: [],
    recommendedNextSteps: [],
    rawText: "raw",
  });

  assert.equal(rows.length, 2);
  const csv = responseRowsToCsv(rows);
  assert.match(csv, /respondentId,segment,persona/);
  assert.match(csv, /R001,solo,Indie/);
  assert.match(csv, /Needs trust/);
  const jsonl = responseRowsToJsonl(rows);
  assert.equal(jsonl.trim().split("\n").length, 2);
});

test("prompt requests full response rows when exportResponses is enabled", () => {
  const prompt = buildSimulationPrompt({
    kind: "survey",
    scenario: "Ad test",
    sampleSize: 5,
    exportResponses: true,
    imagePaths: ["ad.png"],
  });

  assert.match(prompt, /Full response dataset:/);
  assert.match(prompt, /responseRows/);
  assert.match(prompt, /Attached image artifacts/);
});
