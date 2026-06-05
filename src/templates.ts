import type { SimulationKind, SimulationSpec } from "./types.ts";

export interface TroupeTemplate {
  id: string;
  title: string;
  description: string;
  kind: SimulationKind;
  spec: Omit<SimulationSpec, "model" | "thinking" | "outputPath" | "logDir">;
}

const DISCLAIMER = "Synthetic hypothesis generator, not real user research. Include assumptions, limitations, traceable transcript, and next-step experiments.";

const TEMPLATES: TroupeTemplate[] = [
  {
    id: "roast-my-readme",
    title: "Roast my README",
    description: "Developers, PM, skeptic, and maintainer critique a GitHub README for star potential.",
    kind: "focus_group",
    spec: {
      kind: "focus_group",
      scenario: "Simulate users roasting a GitHub README for a developer tool. Find what kills interest, what creates a star/share moment, and what must be above the fold.",
      objective: "Produce brutally useful README improvements and viral demo hooks.",
      rounds: 4,
      stimuli: ["README", "install instructions", "first demo command", "example output"],
      successCriteria: ["clear 30-second wow demo", "credible responsible claims", "low-friction install", "shareable output"],
      personas: [
        { name: "Impatient Hacker", role: "AI power user", traits: ["impatient", "demo-driven"], goals: ["find wow moment fast"], constraints: ["won't read long docs"] },
        { name: "Skeptical Engineer", role: "senior engineer", traits: ["security-conscious", "evidence-driven"], goals: ["avoid misleading claims"], constraints: ["rejects black-box magic"] },
        { name: "Product Operator", role: "product manager", traits: ["outcome-focused"], goals: ["turn output into decisions"], constraints: ["needs guided workflow"] },
        { name: "OSS Maintainer", role: "open-source maintainer", traits: ["pragmatic"], goals: ["assess repo quality"], constraints: ["won't star unpolished repos"] },
      ],
    },
  },
  {
    id: "pricing-survey",
    title: "Pricing survey",
    description: "Synthetic survey across user segments for willingness-to-pay and adoption blockers.",
    kind: "survey",
    spec: {
      kind: "survey",
      scenario: "Evaluate pricing and packaging for a developer productivity tool.",
      objective: "Estimate adoption drivers, objections, willingness-to-pay bands, and segment differences.",
      rounds: 1,
      sampleSize: 80,
      segments: ["solo developers", "startup teams", "enterprise team leads", "open-source maintainers"],
      surveyQuestions: ["Would you try this tool this week?", "What would block adoption?", "Which pricing model feels fair?", "What would you pay monthly?", "What proof would make you trust it?"],
    },
  },
  {
    id: "ad-creative-test",
    title: "Ad creative test",
    description: "Simulated audience panel evaluates screenshot/ad clarity, hook, trust, CTA, objections, and first-click expectation.",
    kind: "market_research",
    spec: {
      kind: "market_research",
      scenario: "Evaluate an ad creative or visual campaign asset with a simulated target audience panel.",
      objective: "Score clarity, hook strength, trust, CTA, likely objections, and next creative changes.",
      rounds: 2,
      exportResponses: true,
      stimuli: ["attached ad screenshot or pasted ad copy"],
      successCriteria: ["clear value proposition", "strong first impression", "credible proof", "specific CTA", "low confusion"],
    },
  },
  {
    id: "screenshot-usability-test",
    title: "Screenshot usability test",
    description: "Personas inspect a UI screenshot and predict first click, confusion, trust blockers, and task success.",
    kind: "software_testing",
    spec: {
      kind: "software_testing",
      scenario: "Run a first-click and usability critique on a product UI screenshot.",
      objective: "Find visual hierarchy issues, likely first-click targets, confusing controls, trust blockers, and UX fixes.",
      rounds: 2,
      exportResponses: true,
      stimuli: ["attached UI screenshot or pasted UI description"],
      successCriteria: ["task intent obvious", "primary CTA visible", "labels understandable", "state and next action clear"],
    },
  },
  {
    id: "product-hunt-launch-roast",
    title: "Product Hunt launch roast",
    description: "Launch-day personas critique tagline, gallery, first comment, objections, and shareability.",
    kind: "focus_group",
    spec: {
      kind: "focus_group",
      scenario: "Simulate Product Hunt visitors evaluating a launch page for a developer tool.",
      objective: "Find tagline weaknesses, gallery gaps, objections, first-comment improvements, and share triggers.",
      rounds: 3,
      exportResponses: true,
      stimuli: ["tagline", "gallery screenshots", "launch description", "first comment"],
    },
  },
  {
    id: "pricing-page-review",
    title: "Pricing page review",
    description: "Buyer personas review pricing page clarity, plan fit, objections, and willingness to pay.",
    kind: "survey",
    spec: {
      kind: "survey",
      scenario: "Evaluate a pricing page with synthetic buyer segments.",
      objective: "Extract price objections, plan confusion, willingness-to-pay bands, and copy fixes.",
      rounds: 1,
      sampleSize: 60,
      exportResponses: true,
      segments: ["solo users", "startup teams", "enterprise buyers", "open-source maintainers"],
      surveyQuestions: ["Which plan would you choose?", "What feels confusing?", "What feels too expensive?", "What proof do you need?", "What would make you upgrade?"],
    },
  },
  {
    id: "landing-page-focus-group",
    title: "Landing page focus group",
    description: "Personas react to landing page messaging, credibility, and CTA clarity.",
    kind: "focus_group",
    spec: {
      kind: "focus_group",
      scenario: "Target users review a landing page for a technical product.",
      objective: "Find confusing claims, missing proof, strongest value props, and CTA fixes.",
      rounds: 3,
      stimuli: ["headline", "hero section", "feature list", "pricing", "CTA"],
    },
  },
  {
    id: "feature-prioritization",
    title: "Feature prioritization panel",
    description: "Stakeholders argue over roadmap priorities and tradeoffs.",
    kind: "brainstorm",
    spec: {
      kind: "brainstorm",
      scenario: "A product team must prioritize the next 5 features for a developer tool.",
      objective: "Generate, critique, and rank feature bets by user value, feasibility, and viral potential.",
      rounds: 4,
    },
  },
  {
    id: "onboarding-ux-test",
    title: "Onboarding UX test",
    description: "Simulated users try first-run workflow and expose confusion or drop-off.",
    kind: "software_testing",
    spec: {
      kind: "software_testing",
      scenario: "New users install and run a CLI/agent extension for the first time.",
      objective: "Find first-run failures, confusing prompts, missing docs, and test cases.",
      rounds: 3,
      successCriteria: ["install succeeds", "first command obvious", "output useful", "next action clear"],
    },
  },
];

export function listTemplates(): TroupeTemplate[] {
  return [...TEMPLATES];
}

export function getTemplate(id: string): TroupeTemplate | undefined {
  return TEMPLATES.find((template) => template.id === id);
}

export function buildDemoRequest(id = "roast-my-readme", artifactText?: string): string {
  const template = getTemplate(id) ?? getTemplate("roast-my-readme")!;
  const spec = template.spec;
  const parts = [
    `Run Pi Troupe demo template "${template.title}" (id=${template.id}, kind=${template.kind}).`,
    spec.scenario,
    `Objective: ${spec.objective ?? "infer"}`,
    `Rounds: ${spec.rounds ?? 3}`,
  ];
  if (artifactText?.trim()) {
    parts.push(`Artifact to evaluate:\n${artifactText.trim().slice(0, 12000)}`);
  }
  if (spec.sampleSize) parts.push(`Sample size: ${spec.sampleSize}`);
  if (spec.exportResponses) parts.push("Export full response dataset as responseRows for CSV/JSONL.");
  if (spec.segments?.length) parts.push(`Segments:\n${spec.segments.join("\n")}`);
  if (spec.surveyQuestions?.length) parts.push(`Survey questions:\n${spec.surveyQuestions.join("\n")}`);
  if (spec.stimuli?.length) parts.push(`Stimuli:\n${spec.stimuli.join("\n")}`);
  parts.push(DISCLAIMER);
  return parts.join("\n\n");
}
