import type { ResponseRow, SimulationResult } from "./types.ts";

const CSV_COLUMNS = [
  "respondentId",
  "segment",
  "persona",
  "responseType",
  "rating",
  "quote",
  "concern",
  "recommendation",
  "firstClickTarget",
  "answers",
  "scores",
  "source",
];

function stringValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function csvEscape(value: unknown): string {
  const text = stringValue(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function recordToRow(record: Record<string, unknown>, index: number, source: string): ResponseRow {
  return {
    respondentId: stringValue(record.respondentId || record.id || `R${String(index + 1).padStart(3, "0")}`),
    segment: stringValue(record.segment),
    persona: stringValue(record.persona || record.name),
    responseType: stringValue(record.responseType || record.type || "survey"),
    rating: typeof record.rating === "number" ? record.rating : typeof record.score === "number" ? record.score : undefined,
    quote: stringValue(record.quote || record.utterance || record.answer),
    concern: stringValue(record.concern || record.objection || record.risk),
    recommendation: stringValue(record.recommendation || record.nextStep || record.suggestion),
    firstClickTarget: stringValue(record.firstClickTarget || record.firstClick || record.clickTarget),
    answers: record.answers,
    scores: record.scores,
    source,
  };
}

export function buildResponseRows(result: SimulationResult): ResponseRow[] {
  if (result.responseRows?.length) return result.responseRows;

  const surveyResponses = result.surveySummary?.responses;
  if (surveyResponses?.length) {
    return surveyResponses.map((response, index) => recordToRow(response, index, "surveySummary.responses"));
  }

  if (result.transcript.length) {
    return result.transcript.map((turn, index) => ({
      respondentId: `T${String(index + 1).padStart(3, "0")}`,
      persona: turn.speaker,
      responseType: turn.action || "transcript",
      quote: turn.utterance,
      recommendation: turn.notes,
      source: "transcript",
    }));
  }

  return result.findings.map((finding, index) => ({
    respondentId: `F${String(index + 1).padStart(3, "0")}`,
    responseType: "finding",
    quote: finding,
    source: "findings",
  }));
}

export function responseRowsToCsv(rows: ResponseRow[]): string {
  const header = CSV_COLUMNS.join(",");
  const body = rows.map((row) => CSV_COLUMNS.map((column) => csvEscape((row as Record<string, unknown>)[column])).join(","));
  return [header, ...body].join("\n") + "\n";
}

export function responseRowsToJsonl(rows: ResponseRow[]): string {
  return rows.map((row) => JSON.stringify(row)).join("\n") + (rows.length ? "\n" : "");
}
