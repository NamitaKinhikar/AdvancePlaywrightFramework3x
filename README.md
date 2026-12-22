# Advance Playwright Framework 3x

An end-to-end browser testing framework built with [Playwright](https://playwright.dev/) and TypeScript. It currently includes a Page Object Model login test, environment-based base URL configuration, reusable test-data utilities, and Playwright's HTML report alongside a custom TTA report.

## Tech stack

- Playwright Test
- TypeScript
- dotenv for optional local environment configuration
- Custom TTA and Playwright HTML reporters
- CSV, YAML, Excel, and MySQL utility dependencies

## Project structure

```text
.
├── docs/                    # Project documentation
├── rules/                   # Project rules
├── src/
│   ├── ai/                  # AI-related helpers
│   ├── api/                 # API support
│   ├── config/              # Configuration
│   ├── fixtures/            # Playwright fixtures
│   ├── pages/               # Page objects
│   ├── testdata/            # Test data
│   ├── tests/               # Playwright test specs
│   └── utils/               # Reporters, data readers, and helpers
├── playwright.config.ts
├── package.json
└── tsconfig.json
```

## Prerequisites

- Node.js and npm

## Installation

```bash
npm ci
npx playwright install chromium
```

## Running tests

Run the complete suite:

```bash
npx playwright test
```

Run a specific spec:

```bash
npx playwright test src/tests/login.spec.ts
```

Run with a visible browser:

```bash
npx playwright test --headed
```

The configured browser project is Chromium. The current login test uses the TTACart training application at `https://app.thetestingacademy.com/playwright/ttacart/`.

## Configuration

`playwright.config.ts` loads a `.env` file when present. You can set `BASE_URL` directly or select a target with `TTA_ENV`:

| `TTA_ENV` value | Base URL override |
|---|---|
| `qa` (default) | `QA_BASE_URL` |
| `dev` or `local` | `DEV_BASE_URL` |
| `stg`, `stage`, or `staging` | `STG_BASE_URL` |
| `prod` or `production` | `PROD_BASE_URL` |
| `api` | `API_BASE_URL` |

If a target-specific variable is not set, the configuration uses its built-in default URL. Keep credentials and other private values in your local `.env` file; do not commit them.

## AI agents

The AI features share one provider-agnostic gateway and one agent factory:

```text
Playwright test / fixture / reporter
        -> agent.run(prompt variables)
        -> agentFactory loads a prompt and validates its JSON output
        -> LLMGateway sends the request to the configured provider
        -> validated result is returned or attached to the test report
```

`src/ai/LLMGateway.ts` handles provider selection, HTTP requests, retries, and JSON parsing. `src/ai/agents/agentFactory.ts` reads prompts from `src/ai/prompts/`, substitutes `{{PLACEHOLDER}}` values, adds the agent's JSON Schema to the request, validates the response with AJV, and optionally attaches the JSON to the running test.

### Implemented LLM agents

| Agent | Prompt and output | Where it runs | Report |
|---|---|---|---|
| Checkout customer data (`checkoutCustomerAgent`) | `checkoutCustomer.prompt.md`; returns `firstName`, `lastName`, and a five-digit `postalCode` | `DataGenerator.checkoutCustomerAI()` during checkout tests | **AI Data** (`ai-data` attachment) |
| Root-cause analysis (`rcaAgent`) | `rca.prompt.md`; returns a root cause, severity, priority, and fixes | The custom reporter analyzes failed tests at the end of a run; it falls back to a heuristic verdict if the LLM is unavailable | **AI Verdict** |
| Self-healing locator (`selfHealAgent`) | `selfHeal.prompt.md`; returns candidate selectors, their strategies, and reasons | The automatic fixture in `src/fixtures/test-base.ts` calls it after a locator failure, providing the failed selector and a compact snapshot of visible interactive page elements. Candidates are checked against the live page and must match exactly one visible element. | **Self-Heal** (`self-heal` attachment) |

Self-healing is suggestion-only: it does not change test code or hide the original failure. Failed and rejected suggestions, as well as LLM-unavailable details, are shown in the report.

`src/ai/agents/flakyAnalyzer.ts` is **not** an LLM agent: it deterministically compares consecutive build snapshots and feeds the **Flaky** tab. DeFlaky results can also appear in that tab when run through the DeFlaky workflow.

### Adding an agent

1. Add a prompt under `src/ai/prompts/`. Use `{{PLACEHOLDER}}` for values supplied at runtime.
2. Define a TypeScript output type and JSON Schema, then call `createAgent<T>()` in `src/ai/agents/`. Set `attachAs` when the result should flow through a test attachment to the report.
3. Call `agent.run({ PLACEHOLDER: value })` from the test, fixture, or reporter. The factory checks that every prompt variable is supplied and validates the model's JSON against the schema.
4. Use the existing attachment name and report tab when one already fits; otherwise, add only the report rendering needed for the new result.

For example:

```ts
// ExampleOutput and EXAMPLE_SCHEMA represent the new agent's output contract.
export const exampleAgent = createAgent<ExampleOutput>({
    name: 'example',
    prompt: 'example.prompt.md',
    schema: EXAMPLE_SCHEMA,
    attachAs: 'ai-data',
});

const result = await exampleAgent.run({ TEST_TITLE: testTitle });
```

### Provider configuration and demos

Set a provider API key in the local `.env` file. Optionally set `LLM_PROVIDER` to choose a provider; otherwise the gateway auto-detects an available one. Supported provider names are `groq`, `openrouter`, `deepseek`, `openai`, and `anthropic`; the matching key variables are `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`, and `ANTHROPIC_API_KEY`. Never commit API keys.

Run an individual AI demo with the normal Playwright configuration so the custom reporter runs:

```bash
npx playwright test src/tests/aiTests/e2e-checkout_DataGenAI.spec.ts --project=chromium
npx playwright test src/tests/aiTests/e2e-checkout-failure.spec.ts --project=chromium
npx playwright test src/tests/aiTests/e2e-checkout-selfheal.spec.ts --project=chromium
```

The failure and self-heal demos deliberately fail a test to exercise their report tabs. After a run, open `tta-report/index.html` and select **AI Data**, **AI Verdict**, or **Self-Heal**. The self-heal demo needs a working LLM provider with available API quota to show locator suggestions.

## Reports and artifacts

Each test run is configured to collect screenshots, video, and trace data. Playwright's HTML report and the custom TTA report are also configured. After a run, open the Playwright report with:

```bash
npx playwright show-report
```

Generated reports and test artifacts are written to `playwright-report/`, `tta-report/`, and `test-results/`.
