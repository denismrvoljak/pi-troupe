import assert from "node:assert/strict";
import test from "node:test";
import { buildSimulationPrompt, normalizeRounds } from "../src/prompt.ts";
import { buildResultFromRaw, extractTroupeJson, stripMachineJson } from "../src/parse.ts";

test("normalizeRounds clamps to safe range", () => {
  assert.equal(normalizeRounds(undefined), 3);
  assert.equal(normalizeRounds(0), 1);
  assert.equal(normalizeRounds(99), 12);
  assert.equal(normalizeRounds(2.9), 2);
});

test("buildSimulationPrompt includes persona details and JSON contract", () => {
  const prompt = buildSimulationPrompt({
    scenario: "New extension adoption",
    objective: "Find risks",
    rounds: 2,
    personas: [{ name: "Ada", role: "Maintainer", traits: ["skeptical"], goals: ["stability"] }],
  });

  assert.match(prompt, /New extension adoption/);
  assert.match(prompt, /Persona 1: Ada/);
  assert.match(prompt, /Run exactly 2 rounds/);
  assert.match(prompt, /Bottom line, What matters, Persona reactions, Tradeoffs, Try next, Caveat/);
  assert.match(prompt, /Write for skim-first terminal reading/);
  assert.match(prompt, /BEGIN_PI_TROUPE_JSON/);
});

test("extractTroupeJson and result fallback parse machine block", () => {
  const raw = `Report\nBEGIN_PI_TROUPE_JSON\n{"scenario":"S","rounds":2,"personas":["Ada"],"findings":["F"],"tensions":[],"opportunities":[],"recommendedNextSteps":["N"],"transcript":[{"round":1,"speaker":"Ada","action":"speaks","utterance":"Hi"}]}\nEND_PI_TROUPE_JSON`;
  assert.deepEqual(extractTroupeJson(raw)?.personas, ["Ada"]);
  const result = buildResultFromRaw(raw, "fallback", 3);
  assert.equal(result.scenario, "S");
  assert.equal(result.rounds, 2);
  assert.equal(result.transcript[0].speaker, "Ada");
  assert.equal(stripMachineJson(raw), "Report");
});

test("malformed machine JSON falls back instead of throwing", () => {
  const raw = `Report\nBEGIN_PI_TROUPE_JSON\n{broken\nEND_PI_TROUPE_JSON`;
  assert.equal(extractTroupeJson(raw), undefined);
  const result = buildResultFromRaw(raw, "fallback", 3);
  assert.equal(result.scenario, "fallback");
  assert.equal(result.rounds, 3);
  assert.deepEqual(result.findings, []);
});
