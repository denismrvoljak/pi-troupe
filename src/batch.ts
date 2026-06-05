import { buildSimulationPrompt } from "./prompt.ts";
import type { ResponseRow, SimulationSpec } from "./types.ts";

export interface SurveyBatch {
  batchNumber: number;
  start: number;
  end: number;
  count: number;
}

export interface SurveyBatchManifestEntry extends SurveyBatch {
  status: "pending" | "running" | "finished" | "failed";
  startedAt?: string;
  finishedAt?: string;
  rows?: number;
  error?: string;
}

export interface SurveyBatchManifest {
  version: 1;
  totalResponses: number;
  completedResponses: number;
  batchSize: number;
  batches: SurveyBatchManifestEntry[];
}

export function defaultSurveyBatchSize(sampleSize: number): number {
  return sampleSize >= 100 ? 25 : 10;
}

export function buildSurveyBatches(sampleSize: number, batchSize = defaultSurveyBatchSize(sampleSize)): SurveyBatch[] {
  const size = Math.max(1, Math.floor(batchSize));
  const batches: SurveyBatch[] = [];
  for (let start = 1, batchNumber = 1; start <= sampleSize; start += size, batchNumber += 1) {
    const end = Math.min(sampleSize, start + size - 1);
    batches.push({ batchNumber, start, end, count: end - start + 1 });
  }
  return batches;
}

function respondentId(value: number): string {
  return `R${String(value).padStart(3, "0")}`;
}

export function buildSurveyBatchPrompt(spec: SimulationSpec, batch: SurveyBatch, totalResponses: number): string {
  const base = buildSimulationPrompt({ ...spec, sampleSize: batch.count, exportResponses: true, datasetMode: "full" });
  return `${base}

Batched survey execution instructions:
- This is survey batch ${batch.batchNumber}.
- Total target responses across all batches: ${totalResponses}.
- Generate exactly ${batch.count} responseRows for respondent IDs ${respondentId(batch.start)} through ${respondentId(batch.end)}.
- Do not summarize away individual rows.
- Each responseRows item must include respondentId, segment, persona, rating, quote, concern, recommendation, answers, and scores when possible.
- Keep findings brief and batch-local.
- The parent process will merge batches and produce CSV/JSONL artifacts.`;
}

export function createSurveyBatchManifest(sampleSize: number, batchSize?: number): SurveyBatchManifest {
  const size = batchSize ?? defaultSurveyBatchSize(sampleSize);
  return {
    version: 1,
    totalResponses: sampleSize,
    completedResponses: 0,
    batchSize: size,
    batches: buildSurveyBatches(sampleSize, size).map((batch) => ({ ...batch, status: "pending" })),
  };
}

export function mergeBatchRows(batches: ResponseRow[][]): ResponseRow[] {
  const seen = new Set<string>();
  const rows: ResponseRow[] = [];
  for (const batch of batches) {
    for (const row of batch) {
      const key = row.respondentId || `${row.persona ?? "unknown"}:${row.quote ?? rows.length}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(row);
    }
  }
  return rows;
}
