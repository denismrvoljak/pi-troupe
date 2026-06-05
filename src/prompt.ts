import type { PersonaSpec, SimulationKind, SimulationSpec } from "./types.ts";

const DEFAULT_ROUNDS = 3;
const MAX_ROUNDS = 12;
const MAX_SAMPLE_SIZE = 500;

const KIND_LABELS: Record<SimulationKind, string> = {
  world: "Open world",
  focus_group: "Focus group",
  interview: "Interview",
  survey: "Survey",
  brainstorm: "Brainstorm",
  validation: "Persona validation",
  story: "Story",
  market_research: "Market research",
  software_testing: "Software testing",
};

export function normalizeRounds(rounds: number | undefined): number {
  if (!Number.isFinite(rounds)) return DEFAULT_ROUNDS;
  return Math.max(1, Math.min(MAX_ROUNDS, Math.floor(rounds ?? DEFAULT_ROUNDS)));
}

export function normalizeSampleSize(sampleSize: number | undefined): number | undefined {
  if (sampleSize === undefined) return undefined;
  if (!Number.isFinite(sampleSize)) return undefined;
  return Math.max(1, Math.min(MAX_SAMPLE_SIZE, Math.floor(sampleSize)));
}

function bulletList(values: string[] | undefined, fallback = "- unspecified"): string {
  if (!values || values.length === 0) return fallback;
  return values.map((value) => `- ${value}`).join("\n");
}

function formatPersona(persona: PersonaSpec, index: number): string {
  return [
    `### Persona ${index + 1}: ${persona.name}`,
    `Role: ${persona.role ?? "unspecified"}`,
    `Background: ${persona.background ?? "unspecified"}`,
    "Traits:",
    bulletList(persona.traits),
    "Goals:",
    bulletList(persona.goals),
    "Constraints:",
    bulletList(persona.constraints),
  ].join("\n");
}

function kindInstructions(kind: SimulationKind, spec: SimulationSpec): string {
  switch (kind) {
    case "survey":
      return `Survey mode:
- Simulate ${normalizeSampleSize(spec.sampleSize) ?? 20} respondents, not one group conversation.
- Create compact respondent personas across requested segments.
- Answer each survey question per respondent internally, then aggregate.
- Report distribution, representative quotes, segment differences, outliers, and confidence caveats.
- Do not list every respondent unless sample size <= 10; summarize otherwise.`;
    case "focus_group":
      return `Focus group mode:
- Moderate discussion among personas.
- Let participants react to each other, change minds, object, and reveal tradeoffs.
- End with moderator synthesis and unresolved disagreements.`;
    case "interview":
      return `Interview mode:
- Conduct one-on-one or rotating interviews.
- Ask follow-up questions when answers expose ambiguity.
- Capture direct quotes, needs, pains, buying/adoption triggers, and objections.`;
    case "brainstorm":
      return `Brainstorm mode:
- Separate problem discovery from solution generation.
- Generate divergent ideas, critique them through personas, then converge on promising concepts.`;
    case "validation":
      return `Persona validation mode:
- Validate whether personas are coherent, differentiated, useful, and scenario-fit.
- Flag contradictions, missing incentives, stereotypes, and weak constraints.
- Propose improved persona definitions.`;
    case "story":
      return `Story mode:
- Produce a narrative timeline of events in the world.
- Keep causality, character consistency, and decision points explicit.
- End with analytical lessons from the story.`;
    case "market_research":
      return `Market research mode:
- Segment audience, compare alternatives, map adoption drivers/barriers.
- Include willingness-to-pay or adoption likelihood when relevant.
- Produce actionable market hypotheses.`;
    case "software_testing":
      return `Software testing mode:
- Simulate users trying workflows, generating test inputs and failure cases.
- Identify confusion, edge cases, abuse cases, and UX/API defects.
- Return prioritized test scenarios.`;
    case "world":
    default:
      return `Open world mode:
- Simulate people acting in the environment across rounds.
- Include emergent behavior, incentives, memory, and group dynamics.`;
  }
}

export function buildSimulationPrompt(spec: SimulationSpec): string {
  const kind = spec.kind ?? "world";
  const rounds = normalizeRounds(spec.rounds);
  const sampleSize = normalizeSampleSize(spec.sampleSize);
  const personas = spec.personas?.length ? spec.personas.map(formatPersona).join("\n\n") : "No explicit personas. Infer 3-5 useful TinyPerson-style personas from scenario, or a respondent population for survey mode.";

  return `You are Pi Troupe, a Pi-native multi-persona simulation engine inspired by TinyTroupe.

Goal: simulate believable people with distinct goals, memories, tensions, and incentives inside a small world. Use roleplay only as method; final output must be analytical and useful.

Simulation kind:
${KIND_LABELS[kind]}

Simulation scenario:
${spec.scenario}

Objective:
${spec.objective ?? "Discover insights, tensions, likely behavior, and useful next actions."}

World / environment:
${spec.world ?? "Infer compact world rules from scenario. State assumptions."}

Sample size:
${sampleSize ?? "not applicable"}

Segments:
${bulletList(spec.segments, "- infer useful segments if needed")}

Stimuli / artifacts shown to personas:
${bulletList(spec.stimuli, "- none supplied")}

Survey questions:
${bulletList(spec.surveyQuestions, kind === "survey" ? "- infer 5 concise survey questions from objective" : "- not applicable")}

Interview / moderator questions:
${bulletList(spec.interviewQuestions, "- infer useful questions from objective")}

Success / validation criteria:
${bulletList(spec.successCriteria, "- infer from objective")}

Attached image artifacts:
${bulletList(spec.imagePaths, "- none supplied")}

Full response dataset:
${spec.exportResponses || spec.datasetMode === "full" ? "Required. Return one responseRows item per simulated respondent/persona reaction, up to 200 rows." : "Optional. Return compact responseRows for key persona reactions when useful."}

Personas:
${personas}

Mode-specific instructions:
${kindInstructions(kind, spec)}

Run rules:
- Run exactly ${rounds} rounds unless scenario needs fewer to avoid repetition.
- Each round: world event or prompt, then relevant personas/respondents react.
- Keep each persona consistent with goals, constraints, and private incentives.
- Include disagreement, tradeoffs, misunderstandings, and emergent behavior.
- Avoid pretending output is real human research. Label assumptions and synthetic limitations.
- If attached image artifacts are present, evaluate the visual artifact shown to you. If image content is unavailable, say so and use supplied text/path context only.
- For visual/ad/UI evaluation, score clarity, hierarchy, trust, CTA, likely first click, objections, and recommendation.
- Do not use external tools. Simulate internally.

Human report style:
- Write for skim-first terminal reading.
- Start with the answer, not methodology.
- Use short plain headings and concrete bullets.
- Prefer verbs over abstract nouns.
- Avoid consultant/research theater and academic framing unless the user explicitly asked for it.
- Keep the synthetic caveat to one direct sentence.
- Omit long transcript by default; include only 3-6 short persona quotes when they add color.
- Avoid repeating the same finding in different words.
- Make next steps specific enough to act on.

Output format:
1. Markdown report with these sections, in this order: Bottom line, What matters, Persona reactions, Tradeoffs, Try next, Caveat.
   - Bottom line: 1-3 bullets with the answer.
   - What matters: deduplicated key insights and objections.
   - Persona reactions: optional short quotes or respondent summary. Keep it brief.
   - Tradeoffs: only real disagreements or decision tensions. Omit if none.
   - Try next: concrete actions.
   - Caveat: one sentence: synthetic simulation, useful for ideation, not proof.
2. Then final machine-readable JSON inside markers exactly:
BEGIN_PI_TROUPE_JSON
{
  "scenario": string,
  "kind": "${kind}",
  "objective": string,
  "rounds": number,
  "sampleSize": number,
  "personas": string[],
  "transcript": [{"round": number, "speaker": string, "action": string, "utterance": string, "notes": string}],
  "surveySummary": {"sampleSize": number, "responses": [], "aggregates": {}, "segmentBreakdown": {}},
  "responseRows": [{"respondentId": string, "segment": string, "persona": string, "responseType": string, "rating": number, "quote": string, "concern": string, "recommendation": string, "firstClickTarget": string, "answers": {}, "scores": {}}],
  "findings": string[],
  "tensions": string[],
  "opportunities": string[],
  "recommendedNextSteps": string[]
}
END_PI_TROUPE_JSON`;
}
