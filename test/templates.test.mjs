import assert from "node:assert/strict";
import test from "node:test";
import { buildDemoRequest, getTemplate, listTemplates } from "../src/templates.ts";
import { buildShareCard } from "../src/share.ts";

test("template gallery exposes viral demo templates", () => {
  const templates = listTemplates();
  const ids = templates.map((template) => template.id);
  assert.ok(ids.includes("roast-my-readme"));
  assert.ok(ids.includes("pricing-survey"));
  assert.ok(ids.includes("landing-page-focus-group"));
  assert.equal(getTemplate("roast-my-readme")?.kind, "focus_group");
});

test("buildDemoRequest creates natural language request with template fields", () => {
  const request = buildDemoRequest("roast-my-readme", "# README\nInstall this amazing extension.");
  assert.match(request, /Simulate users roasting/);
  assert.match(request, /kind=focus_group/);
  assert.match(request, /Artifact to evaluate/);
  assert.match(request, /Install this amazing extension/);
  assert.match(request, /Synthetic hypothesis generator/);
});

test("buildShareCard creates compact shareable output", () => {
  const card = buildShareCard({
    scenario: "S",
    kind: "survey",
    rounds: 1,
    sampleSize: 50,
    personas: ["A", "B"],
    transcript: [],
    findings: ["F1", "F2", "F3", "F4"],
    tensions: ["T"],
    opportunities: ["O"],
    recommendedNextSteps: ["N"],
    rawText: "raw",
    runDir: "/tmp/pi-troupe/run",
  });
  assert.match(card, /Pi Troupe simulated/);
  assert.match(card, /n=50/);
  assert.match(card, /F1/);
  assert.doesNotMatch(card, /Trace: \/tmp/);
  assert.match(card, /Trace saved locally/);
  assert.ok(card.length < 1200);
});
