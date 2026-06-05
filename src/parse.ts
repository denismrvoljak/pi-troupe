import type { ResponseRow, SimulationKind, SimulationResult, SurveySummary } from "./types.ts";

const START = "BEGIN_PI_TROUPE_JSON";
const END = "END_PI_TROUPE_JSON";

export function extractTroupeJson(text: string): any | undefined {
  const start = text.lastIndexOf(START);
  const end = text.lastIndexOf(END);
  if (start === -1 || end === -1 || end <= start) return undefined;

  const jsonText = text.slice(start + START.length, end).trim();
  if (!jsonText) return undefined;
  try {
    return JSON.parse(jsonText);
  } catch {
    return undefined;
  }
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseSurveySummary(value: unknown): SurveySummary | undefined {
  if (!isRecord(value)) return undefined;
  return {
    sampleSize: typeof value.sampleSize === "number" ? value.sampleSize : undefined,
    responses: Array.isArray(value.responses) ? value.responses.filter(isRecord) : undefined,
    aggregates: isRecord(value.aggregates) ? value.aggregates : undefined,
    segmentBreakdown: isRecord(value.segmentBreakdown) ? value.segmentBreakdown : undefined,
  };
}

function parseResponseRows(value: unknown): ResponseRow[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter(isRecord).map((item) => ({
    respondentId: typeof item.respondentId === "string" ? item.respondentId : undefined,
    segment: typeof item.segment === "string" ? item.segment : undefined,
    persona: typeof item.persona === "string" ? item.persona : undefined,
    responseType: typeof item.responseType === "string" ? item.responseType : undefined,
    rating: typeof item.rating === "number" ? item.rating : undefined,
    quote: typeof item.quote === "string" ? item.quote : undefined,
    concern: typeof item.concern === "string" ? item.concern : undefined,
    recommendation: typeof item.recommendation === "string" ? item.recommendation : undefined,
    firstClickTarget: typeof item.firstClickTarget === "string" ? item.firstClickTarget : undefined,
    answers: item.answers,
    scores: item.scores,
    source: "responseRows",
  }));
}

function parseKind(value: unknown): SimulationKind | undefined {
  const allowed = new Set([
    "world",
    "focus_group",
    "interview",
    "survey",
    "brainstorm",
    "validation",
    "story",
    "market_research",
    "software_testing",
  ]);
  return typeof value === "string" && allowed.has(value) ? (value as SimulationKind) : undefined;
}

export function buildResultFromRaw(rawText: string, fallbackScenario: string, fallbackRounds: number): SimulationResult {
  const parsed = extractTroupeJson(rawText);
  const data = isRecord(parsed) ? parsed : {};

  const transcript = Array.isArray(data.transcript)
    ? data.transcript
        .filter(isRecord)
        .map((item) => ({
          round: typeof item.round === "number" ? item.round : 0,
          speaker: typeof item.speaker === "string" ? item.speaker : "unknown",
          action: typeof item.action === "string" ? item.action : "",
          utterance: typeof item.utterance === "string" ? item.utterance : "",
          notes: typeof item.notes === "string" ? item.notes : undefined,
        }))
    : [];

  return {
    scenario: typeof data.scenario === "string" ? data.scenario : fallbackScenario,
    kind: parseKind(data.kind),
    objective: typeof data.objective === "string" ? data.objective : undefined,
    rounds: typeof data.rounds === "number" ? data.rounds : fallbackRounds,
    sampleSize: typeof data.sampleSize === "number" ? data.sampleSize : undefined,
    personas: stringArray(data.personas),
    transcript,
    surveySummary: parseSurveySummary(data.surveySummary),
    responseRows: parseResponseRows(data.responseRows),
    findings: stringArray(data.findings),
    tensions: stringArray(data.tensions),
    opportunities: stringArray(data.opportunities),
    recommendedNextSteps: stringArray(data.recommendedNextSteps),
    rawText,
  };
}

export function stripMachineJson(text: string): string {
  const start = text.lastIndexOf(START);
  const end = text.lastIndexOf(END);
  if (start === -1 || end === -1 || end <= start) return text.trim();
  return `${text.slice(0, start).trim()}\n`.trim();
}
