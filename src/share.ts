import type { SimulationResult } from "./types.ts";

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function bullets(values: string[], max: number): string {
  return values.slice(0, max).map((value) => `• ${oneLine(value)}`).join("\n");
}

export function buildShareCard(result: SimulationResult): string {
  const kind = result.kind ?? "world";
  const sample = result.sampleSize ? `, n=${result.sampleSize}` : "";
  const headline = `🧪 Pi Troupe simulated ${kind.replace(/_/g, " ")} (${result.rounds} round${result.rounds === 1 ? "" : "s"}${sample})`;
  const scenario = oneLine(result.scenario).slice(0, 180);
  const findings = result.findings.length ? bullets(result.findings, 4) : "• No structured findings extracted; inspect report.";
  const next = result.recommendedNextSteps.length ? `\n\nNext:\n${bullets(result.recommendedNextSteps, 2)}` : "";
  const logs = result.runDir ? "\n\nTrace saved locally. Run `/troupe logs` to inspect." : "";
  const caveat = "\n\nSynthetic hypotheses, not real user research.";

  return [headline, scenario, "", "Top findings:", findings, next, logs, caveat]
    .filter(Boolean)
    .join("\n")
    .slice(0, 1190);
}
