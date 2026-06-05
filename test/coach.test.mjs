import assert from "node:assert/strict";
import test from "node:test";
import { buildCoachRequest } from "../src/coach.ts";
import { getStarter } from "../src/starters.ts";

test("custom starter is conversational setup", () => {
  const starter = getStarter("custom");
  assert.equal(starter?.label, "Custom");
  assert.match(starter?.description ?? "", /agent helps you shape/i);
});

test("coach request asks questions before running troupe_simulate", () => {
  const prompt = buildCoachRequest("I want to test if developers like my npm package");
  assert.match(prompt, /Pi Troupe setup coach/);
  assert.match(prompt, /Ask follow-up questions/);
  assert.match(prompt, /troupe_simulate/);
  assert.match(prompt, /do not call troupe_simulate until/i);
});
