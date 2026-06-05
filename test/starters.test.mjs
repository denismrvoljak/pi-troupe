import assert from "node:assert/strict";
import test from "node:test";
import { buildStarterRequest, getStarter, listStarters } from "../src/starters.ts";

test("starter list uses clear simulation areas instead of gimmick labels", () => {
  const labels = listStarters().map((starter) => starter.label);
  assert.ok(labels.some((label) => label.includes("Survey")));
  assert.ok(labels.some((label) => label.includes("Focus group")));
  assert.ok(labels.some((label) => label.includes("Screenshot/UI review")));
  assert.ok(labels.includes("Custom"));
});

test("survey starter defaults to full CSV dataset export", () => {
  const starter = getStarter("survey");
  assert.equal(starter?.kind, "survey");
  assert.equal(starter?.exportDefault, "csv");
  assert.ok(starter);
  const request = buildStarterRequest(starter, {
    primaryInput: "indie hackers",
    secondaryInput: "Should we launch paid plan?",
  });
  assert.match(request, /Export responses: true/);
  assert.match(request, /Dataset mode: full/);
  assert.match(request, /Synthetic respondents: indie hackers/);
});

test("screenshot starter includes image path guidance and JSON export", () => {
  const starter = getStarter("screenshot-ui");
  assert.ok(starter);
  const request = buildStarterRequest(starter, {
    primaryInput: "./checkout.png",
    objective: "Find conversion blockers",
  });
  assert.match(request, /Image paths:\n\.\/checkout\.png/);
  assert.match(request, /JSON transcript \+ Markdown report/);
});
