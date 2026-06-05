import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import type { SimulationKind, TroupeRunState } from "./types.ts";

interface RunLoggerOptions {
  rootDir?: string;
  cwd: string;
  scenario: string;
  kind?: SimulationKind;
}

interface RunIndexEntry {
  id: string;
  status: TroupeRunState["status"];
  scenario: string;
  kind: SimulationKind;
  cwd: string;
  runDir: string;
  updatedAt: string;
}

interface RunIndex {
  version: 1;
  runs: RunIndexEntry[];
}

export interface RunLogger {
  runId: string;
  runDir: string;
  stateFile: string;
  eventsFile: string;
  event(type: string, details?: Record<string, unknown>): Promise<void>;
  update(patch: Partial<TroupeRunState>): Promise<void>;
  writePrompt(prompt: string): Promise<void>;
  writeReport(markdown: string): Promise<void>;
  writeArtifact(fileName: string, content: string): Promise<void>;
}

function nowIso(): string {
  return new Date().toISOString();
}

function slugify(value: string): string {
  const slug = value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return slug || "simulation";
}

function defaultRootDir(cwd: string): string {
  return process.env.PI_TROUPE_DIR || join(homedir(), ".pi", "troupe", slugify(basename(cwd) || "root"));
}

async function readIndex(rootDir: string): Promise<RunIndex> {
  try {
    const parsed = JSON.parse(await readFile(join(rootDir, "runs", "index.json"), "utf8"));
    if (parsed?.version === 1 && Array.isArray(parsed.runs)) return parsed;
  } catch {
    // empty/new index
  }
  return { version: 1, runs: [] };
}

let indexQueue = Promise.resolve();

async function writeState(stateFile: string, state: TroupeRunState): Promise<void> {
  await writeFile(stateFile, JSON.stringify(state, null, 2) + "\n", "utf8");
}

async function upsertIndex(rootDir: string, state: TroupeRunState): Promise<void> {
  indexQueue = indexQueue.then(async () => {
    const runsDir = join(rootDir, "runs");
    await mkdir(runsDir, { recursive: true });
    const index = await readIndex(rootDir);
    const entry: RunIndexEntry = {
      id: state.id,
      status: state.status,
      scenario: state.scenario,
      kind: state.kind,
      cwd: state.cwd,
      runDir: state.runDir,
      updatedAt: state.updatedAt,
    };
    const withoutCurrent = index.runs.filter((run) => run.id !== state.id);
    await writeFile(join(runsDir, "index.json"), JSON.stringify({ version: 1, runs: [entry, ...withoutCurrent].slice(0, 100) }, null, 2) + "\n", "utf8");
  });
  await indexQueue;
}

export function resolveTroupeRoot(cwd: string, requested?: string): string {
  return requested ? resolve(cwd, requested.replace(/^@/, "")) : defaultRootDir(cwd);
}

export async function createRunLogger(options: RunLoggerOptions): Promise<RunLogger> {
  const rootDir = resolveTroupeRoot(options.cwd, options.rootDir);
  const runsDir = join(rootDir, "runs");
  await mkdir(runsDir, { recursive: true });

  const createdAt = nowIso();
  const runId = `${createdAt.replace(/[:.]/g, "-")}-${slugify(options.scenario)}`;
  const runDir = join(runsDir, runId);
  await mkdir(runDir, { recursive: true });

  const stateFile = join(runDir, "state.json");
  const eventsFile = join(runDir, "events.jsonl");
  let state: TroupeRunState = {
    id: runId,
    status: "created",
    scenario: options.scenario,
    kind: options.kind ?? "world",
    cwd: options.cwd,
    runDir,
    createdAt,
    updatedAt: createdAt,
  };

  await writeState(stateFile, state);
  await upsertIndex(rootDir, state);

  async function update(patch: Partial<TroupeRunState>): Promise<void> {
    state = { ...state, ...patch, updatedAt: nowIso() };
    await writeState(stateFile, state);
    await upsertIndex(rootDir, state);
  }

  async function event(type: string, details: Record<string, unknown> = {}): Promise<void> {
    const timestamp = nowIso();
    await appendFile(eventsFile, JSON.stringify({ ts: timestamp, type, runId, ...details }) + "\n", "utf8");
    if (type === "started") await update({ status: "running", startedAt: timestamp, model: typeof details.model === "string" ? details.model : undefined });
    if (type === "finished") await update({ status: "finished", finishedAt: timestamp, exitCode: typeof details.exitCode === "number" ? details.exitCode : null });
    if (type === "failed") await update({ status: "failed", finishedAt: timestamp, error: typeof details.error === "string" ? details.error : undefined });
  }

  return {
    runId,
    runDir,
    stateFile,
    eventsFile,
    event,
    update,
    async writePrompt(prompt: string): Promise<void> {
      await writeFile(join(runDir, "prompt.md"), prompt.endsWith("\n") ? prompt : `${prompt}\n`, "utf8");
    },
    async writeReport(markdown: string): Promise<void> {
      await writeFile(join(runDir, "report.md"), markdown.endsWith("\n") ? markdown : `${markdown}\n`, "utf8");
    },
    async writeArtifact(fileName: string, content: string): Promise<void> {
      await writeFile(join(runDir, fileName), content.endsWith("\n") ? content : `${content}\n`, "utf8");
    },
  };
}

export async function listRuns(cwd: string, rootDir?: string): Promise<RunIndexEntry[]> {
  const root = resolveTroupeRoot(cwd, rootDir);
  return (await readIndex(root)).runs;
}

export async function readRunArtifacts(runDir: string): Promise<{ state?: string; events?: string; report?: string; manifest?: string; responsesCsv?: string; responsesJsonl?: string }> {
  async function optional(file: string): Promise<string | undefined> {
    try {
      return await readFile(join(runDir, file), "utf8");
    } catch {
      return undefined;
    }
  }
  return {
    state: await optional("state.json"),
    events: await optional("events.jsonl"),
    report: await optional("report.md"),
    manifest: await optional("manifest.json"),
    responsesCsv: await optional("responses.csv"),
    responsesJsonl: await optional("responses.jsonl"),
  };
}
