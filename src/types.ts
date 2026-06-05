export type TroupeThinking = "off" | "minimal" | "low" | "medium" | "high" | "xhigh";

export type SimulationKind =
  | "world"
  | "focus_group"
  | "interview"
  | "survey"
  | "brainstorm"
  | "validation"
  | "story"
  | "market_research"
  | "software_testing";

export interface PersonaSpec {
  name: string;
  role?: string;
  background?: string;
  traits?: string[];
  goals?: string[];
  constraints?: string[];
}

export interface SimulationSpec {
  scenario: string;
  kind?: SimulationKind;
  objective?: string;
  world?: string;
  personas?: PersonaSpec[];
  rounds?: number;
  sampleSize?: number;
  segments?: string[];
  surveyQuestions?: string[];
  interviewQuestions?: string[];
  stimuli?: string[];
  successCriteria?: string[];
  imagePaths?: string[];
  exportResponses?: boolean;
  datasetMode?: "summary" | "full";
  batchSize?: number;
  model?: string;
  thinking?: TroupeThinking;
  outputPath?: string;
  logDir?: string;
}

export interface SimulationTranscriptTurn {
  round: number;
  speaker: string;
  action: string;
  utterance: string;
  notes?: string;
}

export interface SurveySummary {
  sampleSize?: number;
  responses?: Array<Record<string, unknown>>;
  aggregates?: Record<string, unknown>;
  segmentBreakdown?: Record<string, unknown>;
}

export interface ResponseRow {
  respondentId?: string;
  segment?: string;
  persona?: string;
  responseType?: string;
  rating?: number;
  quote?: string;
  concern?: string;
  recommendation?: string;
  firstClickTarget?: string;
  answers?: unknown;
  scores?: unknown;
  source?: string;
}

export interface InputArtifact {
  path: string;
  sha256?: string;
  bytes?: number;
  kind: "image" | "text" | "unknown";
}

export interface SimulationResult {
  scenario: string;
  kind?: SimulationKind;
  objective?: string;
  rounds: number;
  sampleSize?: number;
  personas: string[];
  transcript: SimulationTranscriptTurn[];
  surveySummary?: SurveySummary;
  responseRows?: ResponseRow[];
  inputArtifacts?: InputArtifact[];
  findings: string[];
  tensions: string[];
  opportunities: string[];
  recommendedNextSteps: string[];
  rawText: string;
  outputPath?: string;
  runId?: string;
  runDir?: string;
}

export type TroupeRunStatus = "created" | "running" | "finished" | "failed";

export interface TroupeRunState {
  id: string;
  status: TroupeRunStatus;
  scenario: string;
  kind: SimulationKind;
  cwd: string;
  runDir: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
  model?: string;
  exitCode?: number | null;
  error?: string;
}
