# Changelog

## 0.2.0 - 2026-06-05

- Add guided `/troupe` UI flow.
- Add simulation templates and `/troupe demo <id>`.
- Add `/troupe templates`, `/troupe status`, `/troupe logs`, `/troupe share`.
- Add observability artifacts: state, event log, prompt, report, run index.
- Add survey mode with synthetic sample size, segments, questions, aggregates.
- Add share-card generation without leaking local run paths.
- Add response dataset exports: `responses.csv` and `responses.jsonl`.
- Add batched survey runner with honest `completedResponses / totalResponses` progress logs and `survey-manifest.json`.
- Add run `manifest.json` with input artifact metadata.
- Add visual input support through `imagePaths` attachments for child Pi.
- Redesign `/troupe` guided UI around clear simulation areas with descriptions, smart defaults, artifact labels, and optional customization.
- Make Custom a conversational setup coach that asks follow-up questions and then runs `troupe_simulate`.
- Add ad creative, screenshot usability, Product Hunt launch, and pricing page templates.
- Add safety, evals, recipes, CI, issue templates, and sample output docs.
- Add `roast-my-readme` artifact ingestion from current `README.md`.
- Improve JSON drift tolerance and failure status.

## 0.1.0

- Initial Pi-native TinyTroupe-style simulation tool.
