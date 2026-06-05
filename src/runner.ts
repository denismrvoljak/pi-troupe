import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import type { TroupeThinking } from "./types.ts";

export interface PiRunOptions {
  cwd: string;
  prompt: string;
  model?: string;
  thinking?: TroupeThinking;
  signal?: AbortSignal;
  timeoutMs?: number;
  attachments?: string[];
  onEvent?: (type: string, details?: Record<string, unknown>) => void | Promise<void>;
}

export interface PiRunResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
}

function getPiInvocation(args: string[]): { command: string; args: string[] } {
  const currentScript = process.argv[1];
  const isBunVirtualScript = currentScript?.startsWith("/$bunfs/root/");
  if (currentScript && !isBunVirtualScript) {
    const execName = basename(process.execPath).toLowerCase();
    const isPiLike = !/^(node|bun)(\.exe)?$/.test(execName);
    if (isPiLike) return { command: process.execPath, args };
  }
  return { command: "pi", args };
}

export async function runPiPrint(options: PiRunOptions): Promise<PiRunResult> {
  const tempDir = await mkdtemp(join(tmpdir(), "pi-troupe-"));
  const promptFile = join(tempDir, "prompt.md");
  await writeFile(promptFile, options.prompt, "utf8");

  const args = ["-p", "--no-tools", "--no-session", `@${promptFile}`, ...(options.attachments ?? []).map((attachment) => `@${attachment}`)];
  if (options.model) args.splice(1, 0, "--model", options.model);
  if (options.thinking) args.splice(1, 0, "--thinking", options.thinking);

  const invocation = getPiInvocation(args);

  return new Promise<PiRunResult>((resolve, reject) => {
    let settled = false;
    let stdout = "";
    let stderr = "";

    const timeout = options.timeoutMs
      ? setTimeout(() => {
          child.kill("SIGTERM");
          if (!settled) {
            settled = true;
            reject(new Error(`Pi Troupe simulation timed out after ${options.timeoutMs}ms`));
          }
        }, options.timeoutMs)
      : undefined;

    void options.onEvent?.("spawn", { command: invocation.command, args: invocation.args.map((arg) => (arg.startsWith("@/") ? `@${basename(arg.slice(1))}` : arg)) });

    const child = spawn(invocation.command, invocation.args, {
      cwd: options.cwd,
      stdio: ["ignore", "pipe", "pipe"],
      signal: options.signal,
      env: { ...process.env },
    });

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      void options.onEvent?.("stdout", { bytes: Buffer.byteLength(chunk), preview: String(chunk).slice(0, 500) });
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      void options.onEvent?.("stderr", { bytes: Buffer.byteLength(chunk), preview: String(chunk).slice(0, 500) });
    });
    child.on("error", async (error) => {
      if (timeout) clearTimeout(timeout);
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
      void options.onEvent?.("error", { error: error.message });
      if (!settled) {
        settled = true;
        reject(error);
      }
    });
    child.on("close", async (exitCode) => {
      if (timeout) clearTimeout(timeout);
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
      void options.onEvent?.("close", { exitCode });
      if (!settled) {
        settled = true;
        resolve({ stdout, stderr, exitCode });
      }
    });
  });
}
