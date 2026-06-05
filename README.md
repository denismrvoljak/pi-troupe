# Pi Troupe

**Run TinyTroupe-style user simulations inside Pi — focus groups, surveys, interviews, brainstorming, UX tests, and shareable reports using your existing Pi model setup.**

```text
/troupe demo roast-my-readme
```

Pi Troupe turns a vague product question into synthetic personas, a small simulated world, a traceable transcript, findings, tensions, and next steps. It is built for developer-tool builders who want fast hypothesis generation without wiring separate TinyTroupe/OpenAI credentials.

> Synthetic hypotheses, not real user research. Use Pi Troupe to think better and design real experiments, not to replace real users.

## 30-second quickstart

```bash
pi install npm:pi-troupe
pi
```

Then run:

```text
/troupe demo roast-my-readme
/troupe templates
/troupe status
/troupe logs
/troupe share
```

Local development install:

```bash
pi install /Users/denis/programming_personal/pi-troupe
```

## What makes it different?

- **Pi-native**: child `pi -p` runs use your active Pi provider/model/subscription.
- **No tool leakage**: simulation children run with `--no-tools --no-session`.
- **Auditable**: each run writes prompt, event log, state, report, and run index.
- **Guided**: `/troupe` starts with clear simulation areas, descriptions, smart defaults, optional customization, and explicit artifact choices.
- **Dataset exports**: every run writes `responses.csv` and `responses.jsonl` for simulated response rows.
- **Honest survey progress**: full-export surveys run in batches and log `completed/total` persisted responses.
- **Visual evals**: pass screenshot/ad/UI image paths through `imagePaths` for vision-capable Pi models.
- **Shareable**: `/troupe share` generates compact social/report copy without exposing local paths.
- **Viral demos**: built-in templates like “roast my README,” ad creative tests, screenshot UX tests, and Product Hunt launch roasts.

## Demo templates

```text
/troupe demo roast-my-readme          # auto-ingests current README.md when present
/troupe demo pricing-survey
/troupe demo ad-creative-test
/troupe demo screenshot-usability-test
/troupe demo product-hunt-launch-roast
/troupe demo pricing-page-review
/troupe demo landing-page-focus-group
/troupe demo feature-prioritization
/troupe demo onboarding-ux-test
```

See [docs/RECIPES.md](docs/RECIPES.md).

## Example output

See [examples/roast-my-readme.sample.md](examples/roast-my-readme.sample.md).

Short version:

```md
# Sample: Roast my README

- Above-the-fold demo matters more than architecture explanation.
- Users need one command plus visible output before they trust the project.
- Responsible framing increases credibility: “synthetic hypothesis generator,” not “real research.”

Impatient Hacker: “If I do not see a GIF and one command in ten seconds, I am gone.”
Skeptical Engineer: “Show prompt, model, logs, and limitations.”
```

## Commands

| Command | Purpose |
| --- | --- |
| `/troupe` | guided TUI flow with clear simulation areas, smart defaults, export + image decisions |
| `/troupe <request>` | natural-language simulation |
| `/troupe demo [id]` | run bundled template |
| `/troupe templates` | list templates |
| `/troupe status` | list recent runs |
| `/troupe logs [id]` | inspect state/events/report |
| `/troupe share [id]` | generate share card |
| `/troupe export [csv\|jsonl] [id]` | print response dataset export |

## Simulation kinds

- `world`
- `focus_group`
- `interview`
- `survey`
- `brainstorm`
- `validation`
- `story`
- `market_research`
- `software_testing`

## Tool API

```ts
{
  scenario: string;
  kind?: "world" | "focus_group" | "interview" | "survey" | "brainstorm" | "validation" | "story" | "market_research" | "software_testing";
  objective?: string;
  world?: string;
  personas?: Array<{
    name: string;
    role?: string;
    background?: string;
    traits?: string[];
    goals?: string[];
    constraints?: string[];
  }>;
  rounds?: number;              // clamped 1-12
  sampleSize?: number;          // survey synthetic respondents, clamped 1-500
  segments?: string[];
  surveyQuestions?: string[];
  interviewQuestions?: string[];
  stimuli?: string[];
  successCriteria?: string[];
  imagePaths?: string[];         // screenshot/ad/UI image paths, attached to child Pi
  exportResponses?: boolean;     // force full responseRows where feasible
  datasetMode?: "summary" | "full";
  batchSize?: number;            // survey progress batch size; auto 10 or 25
  model?: string;               // e.g. "sonnet:high"
  thinking?: "off" | "minimal" | "low" | "medium" | "high" | "xhigh";
  outputPath?: string;
  logDir?: string;
}
```

## Observability

Default root:

```text
~/.pi/troupe/<project-slug>/runs/<run-id>/
  state.json      # status, scenario, kind, timestamps
  events.jsonl    # child process events, stdout/stderr previews, lifecycle
  prompt.md       # exact prompt sent to child Pi
  report.md       # markdown report without machine JSON
  manifest.json   # model/settings/input artifact hashes
  responses.csv   # simulated response rows
  responses.jsonl # same rows, machine-friendly
  survey-manifest.json # batch statuses and completed response count for full-export surveys
~/.pi/troupe/<project-slug>/runs/index.json
```

Override:

```bash
PI_TROUPE_DIR=/tmp/pi-troupe pi
```

Or pass `logDir` in `troupe_simulate`.

## Safety

Read [docs/SAFETY.md](docs/SAFETY.md) and [docs/EVALS.md](docs/EVALS.md).

Key points:

- Output is synthetic.
- Child simulations use `--no-tools`.
- Prompt data goes to your configured Pi model/provider.
- Logs are local by default.
- Validate important findings with real users/data.

## Development

```bash
npm install
npm run check
npm run pack:smoke
```

## Release checklist

```bash
npm run check
npm run pack:smoke
npm publish --access public
```

Recommended before public launch:

- add real GIF/screenshot from terminal run
- set GitHub social preview from `assets/pi-troupe-social.svg` converted to PNG 1280×640
- push GitHub repo with CI enabled
- run manual smoke from [docs/EVALS.md](docs/EVALS.md)
- publish `0.2.0` after smoke testing installed package

## License

MIT
