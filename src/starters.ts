import type { SimulationKind } from "./types.ts";

export type ExportDefault = "markdown" | "csv" | "json";

export interface StarterConfig {
  id: string;
  label: string;
  description: string;
  kind: SimulationKind;
  objective: string;
  rounds: number;
  exportDefault: ExportDefault;
  primaryPrompt: string;
  primaryPlaceholder: string;
  secondaryPrompt?: string;
  secondaryPlaceholder?: string;
  defaultSampleSize?: number;
  defaultBatchSize?: number;
}

export interface StarterRequestInput {
  primaryInput: string;
  secondaryInput?: string;
  objective?: string;
  details?: string;
  rounds?: number;
  exportDefault?: ExportDefault;
}

const STARTERS: StarterConfig[] = [
  {
    id: "survey",
    label: "Survey — collect synthetic response rows",
    description: "Best when you want CSV/JSONL rows: segments, ratings, quotes, objections, recommendations.",
    kind: "survey",
    objective: "Collect synthetic customer reactions, objections, willingness, and recommendations as response rows.",
    rounds: 1,
    exportDefault: "csv",
    primaryPrompt: "Who are the synthetic respondents?",
    primaryPlaceholder: "Example: indie hackers, startup CTOs, open-source maintainers",
    secondaryPrompt: "What decision or question should the survey answer?",
    secondaryPlaceholder: "Example: Would they pay $12/mo for a Pi simulation extension?",
    defaultSampleSize: 50,
    defaultBatchSize: 10,
  },
  {
    id: "focus-group",
    label: "Focus group — hear personas debate",
    description: "Best for reactions, disagreement, tradeoffs, feature/landing-page critique, and quotes.",
    kind: "focus_group",
    objective: "Moderate a synthetic focus group, surface disagreement, objections, quotes, and next-step recommendations.",
    rounds: 3,
    exportDefault: "markdown",
    primaryPrompt: "What should the focus group react to?",
    primaryPlaceholder: "Example: README for a Pi extension, new pricing page, onboarding flow idea",
  },
  {
    id: "interview",
    label: "Interview — ask deeper follow-up questions",
    description: "Best for needs, pains, motivations, objections, and qualitative quotes from one persona at a time.",
    kind: "interview",
    objective: "Run synthetic interviews with follow-up questions to uncover needs, pains, motivations, and objections.",
    rounds: 3,
    exportDefault: "markdown",
    primaryPrompt: "Who or what should be interviewed about?",
    primaryPlaceholder: "Example: first-time users trying a terminal AI extension",
  },
  {
    id: "screenshot-ui",
    label: "Screenshot/UI review — evaluate a visual screen",
    description: "Best for UI screenshots, ads, landing pages, first-click expectations, hierarchy, CTA, and trust gaps.",
    kind: "software_testing",
    objective: "Evaluate visual hierarchy, likely first click, confusion, trust blockers, accessibility risks, and concrete UI fixes.",
    rounds: 2,
    exportDefault: "json",
    primaryPrompt: "Paste local image path or describe the screen",
    primaryPlaceholder: "Example: ./checkout.png or 'settings modal with API key form'",
  },
  {
    id: "ad-market-research",
    label: "Ad / market research — test message or concept",
    description: "Best for ad creatives, concept tests, launch copy, positioning, buying objections, and segment response.",
    kind: "market_research",
    objective: "Evaluate hook clarity, positioning, trust, CTA, segment fit, likely objections, and recommended changes.",
    rounds: 2,
    exportDefault: "csv",
    primaryPrompt: "Paste ad/concept text or image paths",
    primaryPlaceholder: "Example: ./ad-a.png\n./ad-b.png\nConcept: AI user simulation inside terminal",
  },
  {
    id: "brainstorm",
    label: "Brainstorm — generate and critique ideas",
    description: "Best for roadmap ideas, product concepts, names, launch angles, and divergent/convergent thinking.",
    kind: "brainstorm",
    objective: "Generate divergent ideas, critique them through personas, then converge on promising bets.",
    rounds: 4,
    exportDefault: "markdown",
    primaryPrompt: "What should the group brainstorm?",
    primaryPlaceholder: "Example: viral templates for a Pi simulation extension",
  },
  {
    id: "validation",
    label: "Persona validation — check if personas are useful",
    description: "Best for testing persona definitions, contradictions, weak incentives, stereotypes, and missing constraints.",
    kind: "validation",
    objective: "Validate persona quality, identify contradictions or stereotypes, and propose improved persona definitions.",
    rounds: 2,
    exportDefault: "markdown",
    primaryPrompt: "Paste persona definitions or describe target audience",
    primaryPlaceholder: "Example: power-user developer, skeptical maintainer, PM buyer",
  },
  {
    id: "world",
    label: "Small world — simulate a situation over time",
    description: "Best for stakeholder dynamics, decision journeys, community reactions, and emergent behavior over rounds.",
    kind: "world",
    objective: "Simulate people acting in a small world over time, including incentives, memory, tensions, and emergent behavior.",
    rounds: 4,
    exportDefault: "markdown",
    primaryPrompt: "Describe the world and situation",
    primaryPlaceholder: "Example: enterprise buyer committee deciding whether to adopt our devtool",
  },
  {
    id: "custom",
    label: "Custom",
    description: "Custom setup — agent helps you shape the simulation conversationally.",
    kind: "world",
    objective: "Discover insights, tensions, likely behavior, and useful next actions.",
    rounds: 3,
    exportDefault: "markdown",
    primaryPrompt: "Tell Pi Troupe what you want to understand or decide",
    primaryPlaceholder: "Example: I’m launching an npm package and want to know what would block developers from using it.",
  },
];

export function listStarters(): StarterConfig[] {
  return [...STARTERS];
}

export function getStarter(idOrLabel: string): StarterConfig | undefined {
  return STARTERS.find((starter) => starter.id === idOrLabel || starter.label === idOrLabel);
}

export function exportLabel(exportDefault: ExportDefault): string {
  switch (exportDefault) {
    case "csv":
      return "CSV table + Markdown report";
    case "json":
      return "JSON transcript + Markdown report";
    case "markdown":
    default:
      return "Markdown report";
  }
}

function imagePathLines(value: string): string[] {
  return value
    .split(/\n|,/)
    .map((line) => line.trim())
    .filter((line) => /^@?\.?.*\.(png|jpe?g|gif|webp)$/i.test(line));
}

export function buildStarterRequest(starter: StarterConfig, input: StarterRequestInput): string {
  const exportChoice = input.exportDefault ?? starter.exportDefault;
  const exportResponses = exportChoice === "csv" || starter.kind === "survey";
  const imagePaths = imagePathLines(input.primaryInput);
  const lines = [
    `Simulation area: ${starter.label}`,
    `What this area is for: ${starter.description}`,
    `Simulation kind: ${starter.kind}`,
    `Scenario/input: ${input.primaryInput}`,
    `Objective: ${input.objective || starter.objective}`,
    `Rounds: ${input.rounds ?? starter.rounds}`,
    `Output artifacts: ${exportLabel(exportChoice)}`,
    `Export responses: ${exportResponses ? "true" : "false"}`,
    `Dataset mode: ${exportResponses ? "full" : "summary"}`,
  ];

  if (starter.kind === "survey") {
    lines.push(`Synthetic respondents: ${input.primaryInput}`);
    if (input.secondaryInput) lines.push(`Decision/question: ${input.secondaryInput}`);
    lines.push(`Sample size: ${starter.defaultSampleSize ?? 50}`);
    lines.push(`Batch size: ${starter.defaultBatchSize ?? 10}`);
  }

  if (imagePaths.length) lines.push(`Image paths:\n${imagePaths.join("\n")}`);
  if (input.secondaryInput && starter.kind !== "survey") lines.push(`Additional input:\n${input.secondaryInput}`);
  if (input.details?.trim()) lines.push(`Extra context / personas / constraints:\n${input.details.trim()}`);

  lines.push("Synthetic simulation only; not statistically valid user research. Include assumptions, limitations, traceable transcript, and next-step real validation ideas.");
  lines.push("After the run, tell the user they can inspect `/troupe logs`, `/troupe share`, and `/troupe export csv` when CSV exists.");
  return lines.join("\n\n");
}
