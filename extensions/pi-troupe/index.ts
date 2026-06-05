import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { StringEnum } from "@earendil-works/pi-ai";
import { DynamicBorder, getMarkdownTheme, type ExtensionAPI, type ExtensionCommandContext, withFileMutationQueue } from "@earendil-works/pi-coding-agent";
import { Container, Markdown, SelectList, Text, type SelectItem } from "@earendil-works/pi-tui";
import { Type, type Static } from "typebox";
import { buildSurveyBatchPrompt, createSurveyBatchManifest, mergeBatchRows } from "../../src/batch.ts";
import { buildCoachRequest } from "../../src/coach.ts";
import { buildResponseRows, responseRowsToCsv, responseRowsToJsonl } from "../../src/export.ts";
import { createRunLogger, listRuns, readRunArtifacts } from "../../src/observability.ts";
import { buildResultFromRaw, stripMachineJson } from "../../src/parse.ts";
import { buildSimulationPrompt, normalizeRounds, normalizeSampleSize } from "../../src/prompt.ts";
import { buildShareCard } from "../../src/share.ts";
import { buildStarterRequest, exportLabel, getStarter, listStarters, type ExportDefault } from "../../src/starters.ts";
import { buildDemoRequest, listTemplates } from "../../src/templates.ts";
import { buildUrlSimulationRequest, extractUrls, ingestUrl } from "../../src/url-ingestion.ts";
import { runPiPrint } from "../../src/runner.ts";
import type { InputArtifact, SimulationKind, SimulationResult, SimulationSpec } from "../../src/types.ts";

const TROUPE_RESULT_TYPE = "pi-troupe-result";
const TROUPE_TOOL_NAME = "troupe_simulate";
const TROUPE_STATUS_KEY = "pi-troupe";
const KIND_VALUES = ["world", "focus_group", "interview", "survey", "brainstorm", "validation", "story", "market_research", "software_testing"] as const;

const personaSchema = Type.Object({
  name: Type.String({ description: "Persona name" }),
  role: Type.Optional(Type.String({ description: "Persona role or archetype" })),
  background: Type.Optional(Type.String({ description: "Relevant persona backstory" })),
  traits: Type.Optional(Type.Array(Type.String(), { description: "Stable behavioral traits" })),
  goals: Type.Optional(Type.Array(Type.String(), { description: "Persona goals in simulation" })),
  constraints: Type.Optional(Type.Array(Type.String(), { description: "Limits, incentives, fears, rules" })),
});

const simulationSchema = Type.Object({
  scenario: Type.String({ minLength: 1, description: "What situation should be simulated?" }),
  kind: Type.Optional(StringEnum(KIND_VALUES)),
  objective: Type.Optional(Type.String({ description: "What should simulation help decide or understand?" })),
  world: Type.Optional(Type.String({ description: "Environment, rules, setting, market, organization, product, or social context" })),
  personas: Type.Optional(Type.Array(personaSchema, { description: "Explicit TinyPerson-style personas. Omit to infer." })),
  rounds: Type.Optional(Type.Number({ description: "Simulation rounds, clamped to 1-12" })),
  sampleSize: Type.Optional(Type.Number({ description: "Survey/respondent sample size, clamped to 1-500. Simulated aggregate, not real humans." })),
  segments: Type.Optional(Type.Array(Type.String(), { description: "Population segments to sample or compare" })),
  surveyQuestions: Type.Optional(Type.Array(Type.String(), { description: "Survey questions for survey mode" })),
  interviewQuestions: Type.Optional(Type.Array(Type.String(), { description: "Interview/moderator questions" })),
  stimuli: Type.Optional(Type.Array(Type.String(), { description: "Concepts, ads, docs, prototypes, or artifacts shown to personas" })),
  successCriteria: Type.Optional(Type.Array(Type.String(), { description: "Validation criteria or target outcomes" })),
  imagePaths: Type.Optional(Type.Array(Type.String(), { description: "Local screenshot/ad/UI image paths to attach to the child Pi simulation" })),
  exportResponses: Type.Optional(Type.Boolean({ description: "Write responseRows plus responses.csv and responses.jsonl artifacts" })),
  datasetMode: Type.Optional(StringEnum(["summary", "full"] as const)),
  batchSize: Type.Optional(Type.Number({ description: "Survey batch size for progress logging. Defaults to 10 under n=100, else 25." })),
  model: Type.Optional(Type.String({ description: "Optional Pi model pattern for child print-mode process, e.g. sonnet:high" })),
  thinking: Type.Optional(StringEnum(["off", "minimal", "low", "medium", "high", "xhigh"] as const)),
  outputPath: Type.Optional(Type.String({ description: "Optional markdown report path, relative to cwd unless absolute" })),
  logDir: Type.Optional(Type.String({ description: "Optional run log root directory. Defaults to ~/.pi/troupe/<project>/runs/<run-id>" })),
});

type SimulationInput = Static<typeof simulationSchema>;

function formatSummary(result: SimulationResult): string {
  const lines = [
    `Pi Troupe ${result.kind ?? "world"} complete: ${result.personas.length || "inferred"} persona(s), ${result.rounds} round(s)${result.sampleSize ? `, n=${result.sampleSize}` : ""}.`,
  ];
  if (result.findings.length) lines.push(`Findings: ${result.findings.slice(0, 3).join("; ")}`);
  if (result.runDir) lines.push(`Logs: ${result.runDir}`);
  if (result.outputPath) lines.push(`Saved: ${result.outputPath}`);
  return lines.join("\n");
}

async function fileSha256(filePath: string): Promise<string> {
  return createHash("sha256").update(await readFile(filePath)).digest("hex");
}

async function resolveImageArtifacts(cwd: string, imagePaths: string[] | undefined): Promise<InputArtifact[]> {
  const artifacts: InputArtifact[] = [];
  for (const imagePath of imagePaths ?? []) {
    const absolute = resolve(cwd, imagePath.replace(/^@/, ""));
    const info = await stat(absolute);
    artifacts.push({ path: absolute, sha256: await fileSha256(absolute), bytes: info.size, kind: "image" });
  }
  return artifacts;
}

async function saveReport(ctxCwd: string, outputPath: string, markdown: string): Promise<string> {
  const absolute = resolve(ctxCwd, outputPath.replace(/^@/, ""));
  await withFileMutationQueue(absolute, async () => {
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, markdown.endsWith("\n") ? markdown : `${markdown}\n`, "utf8");
  });
  return absolute;
}

async function runBatchedSurvey(spec: SimulationSpec, cwd: string, logger: Awaited<ReturnType<typeof createRunLogger>>, prompt: string, imageArtifacts: InputArtifact[], signal?: AbortSignal, onStatus?: (text: string) => void): Promise<SimulationResult> {
  const sampleSize = normalizeSampleSize(spec.sampleSize) ?? 50;
  const manifest = createSurveyBatchManifest(sampleSize, spec.batchSize);
  const batchRows = [] as ReturnType<typeof buildResponseRows>[];
  const findings: string[] = [];

  await logger.writeArtifact("survey-manifest.json", JSON.stringify(manifest, null, 2));

  for (const batch of manifest.batches) {
    const startedAt = new Date().toISOString();
    batch.status = "running";
    batch.startedAt = startedAt;
    await logger.writeArtifact("survey-manifest.json", JSON.stringify(manifest, null, 2));
    await logger.event("survey_batch_started", { batch: batch.batchNumber, start: batch.start, end: batch.end, completed: manifest.completedResponses, total: sampleSize });
    onStatus?.(`survey ${manifest.completedResponses}/${sampleSize} · batch ${batch.batchNumber}/${manifest.batches.length}`);

    try {
      const batchPrompt = buildSurveyBatchPrompt(spec, batch, sampleSize);
      const run = await runPiPrint({
        cwd,
        prompt: batchPrompt,
        model: spec.model,
        thinking: spec.thinking,
        signal,
        timeoutMs: 20 * 60 * 1000,
        attachments: imageArtifacts.map((artifact) => artifact.path),
        onEvent: (type, details) => logger.event(`batch_${batch.batchNumber}_child_${type}`, details),
      });
      const rawText = `${run.stdout}${run.stderr ? `\n\n[stderr]\n${run.stderr}` : ""}`.trim();
      if (run.exitCode !== 0) throw new Error(`batch ${batch.batchNumber} failed with exit code ${run.exitCode}: ${rawText.slice(0, 2000)}`);
      const batchResult = buildResultFromRaw(rawText, spec.scenario, normalizeRounds(spec.rounds));
      const rows = buildResponseRows(batchResult).slice(0, batch.count);
      batchRows.push(rows);
      findings.push(...batchResult.findings.slice(0, 3));
      batch.status = "finished";
      batch.finishedAt = new Date().toISOString();
      batch.rows = rows.length;
      manifest.completedResponses += rows.length;
      const mergedRows = mergeBatchRows(batchRows);
      await logger.writeArtifact("responses.jsonl", responseRowsToJsonl(mergedRows));
      await logger.writeArtifact("responses.csv", responseRowsToCsv(mergedRows));
      await logger.writeArtifact("survey-manifest.json", JSON.stringify(manifest, null, 2));
      await logger.event("survey_batch_finished", { batch: batch.batchNumber, rows: rows.length, completed: manifest.completedResponses, total: sampleSize });
    } catch (error) {
      batch.status = "failed";
      batch.finishedAt = new Date().toISOString();
      batch.error = error instanceof Error ? error.message : String(error);
      await logger.writeArtifact("survey-manifest.json", JSON.stringify(manifest, null, 2));
      await logger.event("survey_batch_failed", { batch: batch.batchNumber, completed: manifest.completedResponses, total: sampleSize, error: batch.error });
      throw error;
    }
  }

  const rows = mergeBatchRows(batchRows);
  const uniqueFindings = Array.from(new Set(findings.map((finding) => finding.trim()).filter(Boolean))).slice(0, 6);
  const markdown = [
    `## Bottom line`,
    `- Synthetic survey complete: ${rows.length}/${sampleSize} responses persisted.`,
    ...(uniqueFindings.length ? uniqueFindings.slice(0, 3).map((finding) => `- ${finding}`) : [`- Review the exported rows for patterns before making product decisions.`]),
    ``,
    `## What matters`,
    ...uniqueFindings.slice(3, 6).map((finding) => `- ${finding}`),
    ...(uniqueFindings.length <= 3 ? [`- Full response rows are available for deeper sorting and filtering.`] : []),
    ``,
    `## Try next`,
    `1. Open \`responses.csv\` to inspect respondent-level answers.`,
    `2. Check \`survey-manifest.json\` if you need batch/progress details.`,
    `3. Validate the strongest signals with real users or usage data.`,
    ``,
    `## Caveat`,
    `Synthetic simulation, useful for ideation, not proof.`,
  ].join("\n");
  const result: SimulationResult = {
    scenario: spec.scenario,
    kind: "survey",
    objective: spec.objective,
    rounds: normalizeRounds(spec.rounds),
    sampleSize,
    personas: [],
    transcript: [],
    responseRows: rows,
    inputArtifacts: imageArtifacts,
    findings: uniqueFindings,
    tensions: [],
    opportunities: [],
    recommendedNextSteps: ["Inspect responses.csv", "Validate strongest hypotheses with real users"],
    rawText: markdown,
    runId: logger.runId,
    runDir: logger.runDir,
  };
  await logger.writeReport(markdown);
  return result;
}

async function runSimulation(spec: SimulationSpec, cwd: string, signal?: AbortSignal, onStatus?: (text: string) => void): Promise<SimulationResult> {
  const rounds = normalizeRounds(spec.rounds);
  const sampleSize = normalizeSampleSize(spec.sampleSize);
  const imageArtifacts = await resolveImageArtifacts(cwd, spec.imagePaths);
  const normalizedSpec: SimulationSpec = { ...spec, rounds, sampleSize, imagePaths: imageArtifacts.map((artifact) => artifact.path) };
  const trimmedScenario = spec.scenario.trim();
  if (!trimmedScenario) throw new Error("Pi Troupe scenario cannot be empty.");
  const prompt = buildSimulationPrompt({ ...normalizedSpec, scenario: trimmedScenario });
  const logger = await createRunLogger({ rootDir: spec.logDir, cwd, scenario: spec.scenario, kind: spec.kind ?? "world" });
  await logger.writePrompt(prompt);
  await logger.writeArtifact("manifest.json", JSON.stringify({
    version: 1,
    scenario: trimmedScenario,
    kind: spec.kind ?? "world",
    createdAt: new Date().toISOString(),
    model: spec.model,
    thinking: spec.thinking,
    rounds,
    sampleSize,
    exportResponses: spec.exportResponses ?? spec.datasetMode === "full",
    inputArtifacts: imageArtifacts,
  }, null, 2));
  await logger.event("started", { model: spec.model, thinking: spec.thinking, rounds, sampleSize, imageCount: imageArtifacts.length });
  onStatus?.(`running ${logger.runId}`);

  try {
    if ((spec.kind === "survey" || normalizedSpec.kind === "survey") && (spec.exportResponses || spec.datasetMode === "full") && sampleSize && sampleSize > 1) {
      const result = await runBatchedSurvey(normalizedSpec, cwd, logger, prompt, imageArtifacts, signal, onStatus);
      await logger.event("finished", { exitCode: 0, findings: result.findings.length, completedResponses: result.responseRows?.length ?? 0 });
      return result;
    }

    const run = await runPiPrint({
      cwd,
      prompt,
      model: spec.model,
      thinking: spec.thinking,
      signal,
      timeoutMs: 20 * 60 * 1000,
      attachments: imageArtifacts.map((artifact) => artifact.path),
      onEvent: (type, details) => logger.event(`child_${type}`, details),
    });

    const rawText = `${run.stdout}${run.stderr ? `\n\n[stderr]\n${run.stderr}` : ""}`.trim();
    if (run.exitCode !== 0) {
      await logger.event("failed", { exitCode: run.exitCode, error: rawText.slice(0, 4000) });
      throw new Error(`pi print simulation failed with exit code ${run.exitCode}: ${rawText.slice(0, 4000)}`);
    }

    const result = buildResultFromRaw(rawText, spec.scenario, rounds);
    result.kind = result.kind ?? spec.kind ?? "world";
    result.sampleSize = result.sampleSize ?? sampleSize;
    result.runId = logger.runId;
    result.runDir = logger.runDir;
    result.inputArtifacts = imageArtifacts;
    result.responseRows = buildResponseRows(result);
    await logger.writeReport(stripMachineJson(rawText));
    await logger.writeArtifact("responses.csv", responseRowsToCsv(result.responseRows));
    await logger.writeArtifact("responses.jsonl", responseRowsToJsonl(result.responseRows));
    await logger.event("finished", { exitCode: run.exitCode, findings: result.findings.length });
    return result;
  } catch (error) {
    await logger.event("failed", { error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

function buildNaturalLanguageToolRequest(kind: SimulationKind | undefined, text: string): string {
  const kindHint = kind ? ` kind=${kind}.` : "";
  return `Use ${TROUPE_TOOL_NAME} to run this Pi Troupe simulation request.${kindHint} Infer personas/world/questions if missing. Return concise analysis after tool result.\n\n${text}`;
}

function parseLines(text: string | undefined): string[] | undefined {
  const values = text?.split("\n").map((line) => line.trim()).filter(Boolean);
  return values?.length ? values : undefined;
}

async function selectPretty(ctx: ExtensionCommandContext, title: string, items: SelectItem[]): Promise<string | undefined> {
  if (!ctx.hasUI) return ctx.ui.select(title, items.map((item) => item.value));

  return ctx.ui.custom<string | undefined>((tui, theme, _keybindings, done) => {
    const container = new Container();
    container.addChild(new DynamicBorder((text: string) => theme.fg("accent", text)));
    container.addChild(new Text(theme.fg("accent", theme.bold(title)), 1, 0));
    container.addChild(new Text(theme.fg("dim", "↑↓ navigate • enter select • esc cancel"), 1, 0));

    const selectList = new SelectList(items, Math.min(items.length, 10), {
      selectedPrefix: (text: string) => theme.fg("accent", text),
      selectedText: (text: string) => theme.fg("accent", theme.bold(text)),
      description: (text: string) => theme.fg("muted", text),
      scrollInfo: (text: string) => theme.fg("dim", text),
      noMatch: (text: string) => theme.fg("warning", text),
    }, {
      minPrimaryColumnWidth: 18,
      maxPrimaryColumnWidth: 34,
    });
    selectList.onSelect = (item) => done(item.value);
    selectList.onCancel = () => done(undefined);
    container.addChild(selectList);
    container.addChild(new DynamicBorder((text: string) => theme.fg("accent", text)));

    return {
      render: (width: number) => container.render(width),
      invalidate: () => container.invalidate(),
      handleInput: (data: string) => {
        selectList.handleInput(data);
        tui.requestRender();
      },
    };
  });
}

async function showRuns(ctx: ExtensionCommandContext): Promise<void> {
  const runs = await listRuns(ctx.cwd);
  const text = runs.length
    ? runs.slice(0, 20).map((run) => `${run.status.padEnd(8)} ${run.id}\n  ${run.kind} · ${run.scenario}\n  ${run.runDir}`).join("\n")
    : "No Pi Troupe runs logged yet.";
  if (ctx.hasUI) ctx.ui.notify(text, "info");
  else console.log(text);
}

async function showRunLog(args: string, ctx: ExtensionCommandContext): Promise<void> {
  const id = args.trim().replace(/^logs\s*/, "").trim();
  const runs = await listRuns(ctx.cwd);
  const run = id ? runs.find((candidate) => candidate.id.startsWith(id) || candidate.runDir === id) : runs[0];
  if (!run) {
    const message = id ? `No Pi Troupe run matches: ${id}` : "No run found";
    if (ctx.hasUI) ctx.ui.notify(message, "warning");
    else console.log(message);
    return;
  }
  const artifacts = await readRunArtifacts(run.runDir);
  const text = [artifacts.state, artifacts.events, artifacts.report].filter(Boolean).join("\n---\n");
  if (ctx.hasUI) await ctx.ui.editor(`Pi Troupe logs: ${run.id}`, text || "No artifacts found.");
  else console.log(text);
}

function templateListText(): string {
  return listTemplates().map((template) => `${template.id.padEnd(24)} ${template.kind.padEnd(16)} ${template.title}\n  ${template.description}`).join("\n");
}

async function showTemplates(ctx: ExtensionCommandContext): Promise<void> {
  const text = `Pi Troupe templates:\n${templateListText()}\n\nRun: /troupe demo <id>`;
  if (ctx.hasUI) ctx.ui.notify(text, "info");
  else console.log(text);
}

async function showExport(args: string, ctx: ExtensionCommandContext): Promise<void> {
  const rest = args.trim().replace(/^export\s*/, "").trim();
  const [format = "csv", id = ""] = rest.split(/\s+/, 2);
  const runs = await listRuns(ctx.cwd);
  const run = id ? runs.find((candidate) => candidate.id.startsWith(id) || candidate.runDir === id) : runs[0];
  if (!run) {
    const message = id ? `No Pi Troupe run matches: ${id}` : "No run found";
    if (ctx.hasUI) ctx.ui.notify(message, "warning");
    else console.log(message);
    return;
  }
  const artifacts = await readRunArtifacts(run.runDir);
  const text = format === "jsonl" ? artifacts.responsesJsonl : artifacts.responsesCsv;
  if (!text) {
    const message = `No ${format} export found for ${run.id}`;
    if (ctx.hasUI) ctx.ui.notify(message, "warning");
    else console.log(message);
    return;
  }
  if (ctx.hasUI) await ctx.ui.editor(`Pi Troupe ${format} export: ${run.id}`, text);
  else console.log(text);
}

async function showShareCard(args: string, ctx: ExtensionCommandContext): Promise<void> {
  const id = args.trim().replace(/^share\s*/, "").trim();
  const runs = await listRuns(ctx.cwd);
  const run = id ? runs.find((candidate) => candidate.id.startsWith(id) || candidate.runDir === id) : runs[0];
  if (!run) {
    const message = id ? `No Pi Troupe run matches: ${id}` : "No run found";
    if (ctx.hasUI) ctx.ui.notify(message, "warning");
    else console.log(message);
    return;
  }
  const artifacts = await readRunArtifacts(run.runDir);
  if (!artifacts.state) {
    if (ctx.hasUI) ctx.ui.notify("Run state missing; cannot build share card", "warning");
    return;
  }
  const state = JSON.parse(artifacts.state) as { scenario: string; kind?: SimulationKind; runDir?: string };
  const report = artifacts.report ?? "";
  const findings = [...report.matchAll(/^[-*]\s+(.+)$/gm)].map((match) => match[1]).slice(0, 6);
  const card = buildShareCard({
    scenario: state.scenario,
    kind: state.kind,
    rounds: 1,
    personas: [],
    transcript: [],
    findings,
    tensions: [],
    opportunities: [],
    recommendedNextSteps: [],
    rawText: report,
    runDir: run.runDir,
  });
  if (ctx.hasUI) await ctx.ui.editor(`Pi Troupe share card: ${run.id}`, card);
  else console.log(card);
}

async function handleTroupeCommand(pi: ExtensionAPI, args: string, ctx: ExtensionCommandContext): Promise<void> {
  const text = args.trim();
  const urlCommandText = text.startsWith("url ") ? text.replace(/^url\s+/, "").trim() : undefined;
  if (text === "status" || text === "runs") {
    await showRuns(ctx);
    return;
  }
  if (text === "templates") {
    await showTemplates(ctx);
    return;
  }
  if (text.startsWith("logs")) {
    await showRunLog(text, ctx);
    return;
  }
  if (text.startsWith("share")) {
    await showShareCard(text, ctx);
    return;
  }
  if (text.startsWith("export")) {
    await showExport(text, ctx);
    return;
  }
  if (text.startsWith("demo")) {
    const id = text.replace(/^demo\s*/, "").trim() || "roast-my-readme";
    let artifactText: string | undefined;
    if (id === "roast-my-readme") {
      artifactText = await readFile(resolve(ctx.cwd, "README.md"), "utf8").catch(() => undefined);
      if (!artifactText && ctx.hasUI) {
        artifactText = await ctx.ui.editor("Paste README or landing-page text to roast", "");
      }
    }
    pi.sendUserMessage(buildNaturalLanguageToolRequest(undefined, buildDemoRequest(id, artifactText)));
    return;
  }
  if (text) {
    const urls = extractUrls(urlCommandText ?? text);
    if (urls.length) {
      const url = urls[0];
      const status = `Fetching ${url} before simulation...`;
      if (ctx.hasUI) ctx.ui.notify(status, "info");
      else console.log(status);
      try {
        const page = await ingestUrl(url, { signal: ctx.signal });
        const request = buildUrlSimulationRequest(text, page);
        const message = page.warning ? `Fetched ${url}, but extraction was thin; running text-only review.` : `Fetched ${url}; running text-only landing page review.`;
        if (ctx.hasUI) ctx.ui.notify(message, page.warning ? "warning" : "info");
        else console.log(message);
        pi.sendUserMessage(buildNaturalLanguageToolRequest("market_research", request));
      } catch (error) {
        const message = `Could not fetch ${url}: ${error instanceof Error ? error.message : String(error)}\nPaste the page text or provide a screenshot path, and Pi Troupe can review that instead.`;
        if (ctx.hasUI) ctx.ui.notify(message, "warning");
        else console.log(message);
      }
      return;
    }
    pi.sendUserMessage(buildNaturalLanguageToolRequest(undefined, text));
    return;
  }

  if (!ctx.hasUI) {
    pi.sendUserMessage(buildNaturalLanguageToolRequest("world", "Run a compact product/user simulation. Ask for missing scenario if needed."));
    return;
  }

  const starterId = await selectPretty(ctx, "Choose simulation area", listStarters().map((starter) => ({
    value: starter.id,
    label: starter.label,
    description: starter.description,
  })));
  if (!starterId) return;
  const starter = getStarter(starterId);
  if (!starter) return;

  const primaryInput = await ctx.ui.editor(starter.primaryPrompt, starter.primaryPlaceholder);
  if (!primaryInput?.trim()) return;

  if (starter.id === "custom") {
    ctx.ui.notify("Pi Troupe coach will ask follow-up questions, choose settings, then run when ready.", "info");
    pi.sendUserMessage(buildCoachRequest(primaryInput.trim()));
    return;
  }

  const secondaryInput = starter.secondaryPrompt ? await ctx.ui.input(starter.secondaryPrompt, starter.secondaryPlaceholder ?? "") : undefined;

  const exportDefault = await selectPretty(ctx, "Choose output artifacts", [
    { value: starter.exportDefault, label: `${exportLabel(starter.exportDefault)} (recommended)`, description: "Best default for this simulation area." },
    { value: "markdown", label: "Markdown report", description: "Readable summary with transcript, findings, tensions, and next steps." },
    { value: "csv", label: "CSV table + Markdown report", description: "Adds response rows for surveys, ad tests, and structured feedback." },
    { value: "json", label: "JSON transcript + Markdown report", description: "Best for auditability and downstream processing." },
  ]) as ExportDefault | undefined;
  if (!exportDefault) return;

  const customize = await selectPretty(ctx, "Customize details?", [
    { value: "defaults", label: "Run with smart defaults", description: "Fast path: use recommended objective, rounds, and artifacts." },
    { value: "edit", label: "Edit goal, context, and rounds", description: "Add more detail when the decision or audience needs precision." },
  ]);
  if (!customize) return;

  let objective: string | undefined;
  let details: string | undefined;
  let rounds: number | undefined;
  if (customize === "edit") {
    objective = await ctx.ui.input("Objective", starter.objective);
    const roundsText = await ctx.ui.input("Rounds", String(starter.rounds));
    rounds = roundsText ? Number.parseInt(roundsText, 10) : starter.rounds;
    details = await ctx.ui.editor("Extra context, personas, constraints (optional)", "");
  }

  const request = buildStarterRequest(starter, { primaryInput, secondaryInput, objective, details, rounds, exportDefault });
  const summary = [
    `Pi Troupe will run: ${starter.label}`,
    `Output: ${exportLabel(exportDefault)}`,
    `Rounds: ${rounds ?? starter.rounds}`,
    `Area: ${starter.description}`,
    "Synthetic simulation only — not real user research.",
    "Artifacts: report, logs, manifest, and response exports when selected.",
  ].join("\n");
  ctx.ui.notify(summary, "info");
  pi.sendUserMessage(buildNaturalLanguageToolRequest(starter.kind, request));
}

export default function piTroupe(pi: ExtensionAPI) {
  pi.registerMessageRenderer(TROUPE_RESULT_TYPE, (message, _options, _theme) => {
    const markdown = typeof message.content === "string" ? message.content : JSON.stringify(message.content, null, 2);
    return new Markdown(markdown, 0, 0, getMarkdownTheme());
  });

  pi.registerCommand("troupe", {
    description: "Run or inspect TinyTroupe-style Pi simulations. Args: demo [id] | templates | status | logs [id] | share [id] | export [csv|jsonl] [id] | <natural request>",
    handler: (args, ctx) => handleTroupeCommand(pi, args, ctx),
  });

  pi.registerTool({
    name: TROUPE_TOOL_NAME,
    label: "Pi Troupe",
    description: "Run a TinyTroupe-style multi-persona world, focus group, interview, survey, visual ad/UI evaluation, brainstorm, validation, story, market research, or software testing simulation using child pi -p. Logs prompt, events, state, CSV/JSONL responses, manifest, and report artifacts.",
    promptSnippet: "Run TinyTroupe-style persona/world/survey simulations using Pi print mode with logs.",
    promptGuidelines: [
      "Use troupe_simulate when the user asks to simulate people, personas, users, stakeholders, markets, communities, surveys, focus groups, interviews, brainstorming, validation, or a small world.",
      "troupe_simulate should prefer explicit personas when supplied and infer useful personas, questions, segments, and world assumptions when not supplied.",
      "troupe_simulate survey results are synthetic hypotheses, not real user research; label limits.",
    ],
    parameters: simulationSchema,
    async execute(_toolCallId, params: SimulationInput, signal, onUpdate, ctx) {
      const status = (text: string) => {
        if (ctx.hasUI) ctx.ui.setStatus(TROUPE_STATUS_KEY, text);
        onUpdate?.({ content: [{ type: "text", text }], details: {} });
      };
      try {
        status("starting Pi Troupe simulation...");
        const result = await runSimulation(params, ctx.cwd, signal, status);
        const markdown = stripMachineJson(result.rawText);

        if (params.outputPath) {
          result.outputPath = await saveReport(ctx.cwd, params.outputPath, markdown);
        }

        if (ctx.hasUI) ctx.ui.setStatus(TROUPE_STATUS_KEY, `done ${result.runId ?? ""}`.trim());
        pi.sendMessage({
          customType: TROUPE_RESULT_TYPE,
          content: markdown,
          display: true,
          details: result,
        });

        return {
          content: [{ type: "text", text: `${formatSummary(result)}\n\n${markdown}` }],
          details: result,
        };
      } catch (error) {
        if (ctx.hasUI) ctx.ui.setStatus(TROUPE_STATUS_KEY, "failed");
        throw error;
      }
    },
    renderCall(args, theme) {
      const scenario = typeof args.scenario === "string" ? args.scenario : "simulation";
      const kind = typeof args.kind === "string" ? args.kind : "world";
      const short = scenario.length > 80 ? `${scenario.slice(0, 77)}...` : scenario;
      return new Text(`${theme.fg("toolTitle", "pi-troupe")} ${theme.fg("accent", kind)} ${theme.fg("muted", short)}`, 0, 0);
    },
    renderResult(result, _options, theme) {
      const details = result.details as SimulationResult | undefined;
      if (!details) return new Text(theme.fg("success", "✓ simulation complete"), 0, 0);
      return new Text(theme.fg("success", "✓ ") + formatSummary(details), 0, 0);
    },
  });
}

export { parseLines };
