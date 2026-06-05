import assert from "node:assert/strict";
import { mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildSimulationPrompt, normalizeSampleSize } from "../src/prompt.ts";
import { createRunLogger } from "../src/observability.ts";

test("survey prompts include sample size, questions, segments, and aggregate JSON fields", () => {
  const prompt = buildSimulationPrompt({
    kind: "survey",
    scenario: "Evaluate extension pricing",
    sampleSize: 25,
    surveyQuestions: ["Would you install it?", "What blocks adoption?"],
    segments: ["maintainers", "solo developers"],
    stimuli: ["README excerpt", "pricing page"],
  });

  assert.match(prompt, /Simulation kind:\nSurvey/);
  assert.match(prompt, /Sample size:\n25/);
  assert.match(prompt, /Would you install it\?/);
  assert.match(prompt, /maintainers/);
  assert.match(prompt, /surveySummary/);
  assert.match(prompt, /segmentBreakdown/);
});

test("normalizeSampleSize clamps to survey-safe range", () => {
  assert.equal(normalizeSampleSize(undefined), undefined);
  assert.equal(normalizeSampleSize(0), 1);
  assert.equal(normalizeSampleSize(10.9), 10);
  assert.equal(normalizeSampleSize(10000), 500);
});

test("run logger writes event log, state, prompt, and report artifacts", async () => {
  const root = await mkdtemp(join(tmpdir(), "pi-troupe-test-"));
  const logger = await createRunLogger({ rootDir: root, cwd: root, scenario: "S", kind: "focus_group" });

  await logger.writePrompt("Prompt body");
  await logger.event("started", { model: "sonnet" });
  await logger.event("finished", { exitCode: 0 });
  await logger.writeReport("Report body");

  const state = JSON.parse(await readFile(join(logger.runDir, "state.json"), "utf8"));
  const events = await readFile(join(logger.runDir, "events.jsonl"), "utf8");
  const index = JSON.parse(await readFile(join(root, "runs", "index.json"), "utf8"));

  assert.equal(state.status, "finished");
  assert.match(events, /"type":"started"/);
  assert.match(await readFile(join(logger.runDir, "prompt.md"), "utf8"), /Prompt body/);
  assert.match(await readFile(join(logger.runDir, "report.md"), "utf8"), /Report body/);
  assert.equal(index.runs[0].id, logger.runId);
  assert.ok((await stat(logger.runDir)).isDirectory());
});
