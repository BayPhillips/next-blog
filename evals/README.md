# Coding evals

Compare coding models on real tasks in this repo. Each run gives a model a task
through a coding-agent CLI (Claude Code or opencode) in a throwaway copy of the
repo, then grades the result with tests the agent never saw.

```bash
npm run eval -- --list                       # models and tasks
npm run eval                                 # default models × every task
npm run eval -- --models claude-opus-5.5,deepseek-v4.1-flash --tasks reading-time --trials 3
npm run eval -- --models all --concurrency 3
npm run eval -- --models noop,reference      # check the harness itself (free, about 1 minute)
```

Results go to `evals/results/<timestamp>/` (gitignored):

- `summary.md`: the comparison table, plus one line per run
- `results.json`: everything, for your own analysis
- `<model>/<task>-<trial>/`: `diff.patch` (what the agent changed), `agent.log`, `checks.log`

## How a run works

1. **Sandbox.** `git archive <ref>` into `$TMPDIR/next-blog-evals/…`, with `evals/` removed so
   hidden tests and solutions can't leak. It gets a fresh git repo so the diff is exact, and
   `node_modules` is symlinked from this checkout. Only **committed** code is used, so commit
   (or pass `--ref`) before running.
2. **Agent.** The task prompt goes to the agent CLI with permission prompts off. Claude Code loads
   only project settings, so your personal hooks and plugins don't skew results.
3. **Checks.** `typecheck`, `lint` and `tests` (the repo's own suite) run against the agent's code.
   Then the task's `hidden/` tests are copied to `__tests__/__eval__/` and run.
4. **Score.** The weighted share of checks passed: hidden tests weigh 3, the others 1 each.
   "Solved" means every check passed. Doing nothing scores 50% (the regression checks pass), so
   read **solved** as the headline number and score as partial credit.

## Adding a model

Add an entry to `models.json`:

```json
{ "id": "qwen3-coder-lmstudio", "agent": "opencode", "model": "lmstudio/qwen/qwen3-coder-30b" }
```

- `agent: "claude"`: `model` is anything `claude --model` accepts.
- `agent: "opencode"`: `model` is `provider/model` as `opencode models` lists it. That includes the
  Ollama models in the repo's `opencode.json`, LM Studio, opencode's free models, and any provider
  you've added with `opencode auth login`.
- Optional `options`: `{ "maxBudgetUsd": 1 }` (claude), `{ "variant": "high" }` (opencode),
  `{ "extraArgs": [...] }` (both).

Put ids in `default` to run them when `--models` is left out.

## Adding a task

Create `tasks/<id>/` with:

- `task.json`: `title`, `difficulty`, `prompt` (written as an issue; see below), optional `timeoutSec` (default 600), and
  `checks` (default `["hidden", "tests", "typecheck", "lint"]`). A check is a preset name from
  `lib/checks.mjs` or a custom `{ "name", "cmd", "weight", "timeoutSec" }` run from the sandbox root.
- `hidden/`: test files copied to `__tests__/__eval__/` after the agent finishes. Import code by
  the paths the prompt names (`@/lib/utils`).
- `solution/`: a known-good version of the changed files, laid out at their repo paths.

### Testing code that talks to Sanity

`shared/` is copied next to every task's hidden tests. Its fake Sanity runs each query for real
with [groq-js](https://github.com/sanity-io/groq-js) against `shared/dataset.json` (23 posts with
tags, one without a slug). Tests then judge what an agent's query *returns*, not how it's written:

```ts
jest.mock('next-sanity', () => require('./next-sanity-mock.cjs'))   // jest can't load the ESM package
jest.mock('@/sanity/lib/fetch', () => require('./fake-sanity.cjs'))
const { runGroq, setDataset, dataset } = require('./fake-sanity.cjs')
```

`setDataset([...dataset, extraDoc])` adds documents for a single test file. Helpers in `shared/` must
use `.cjs`, `.mjs` or `.json`, because jest treats any `.ts` or `.js` file under `__tests__/` as a test.

Then check that the task works: `npm run eval -- --models noop,reference --tasks <id>`.
The `noop` run must fail `hidden` and the `reference` run must pass everything.

Write prompts as GitHub issues: the symptom, a user's view, an example or two. Don't write a
step-by-step spec. The agent should have to find the right files and make the design calls. The
prompt names only what the hidden tests import (module paths, exports, `data-testid`s), plus any
exact output they check that the agent couldn't work out from the codebase. Everything else is
for the agent to discover. For example, `time-ago-edge-cases` expects `'Invalid date'` because
`formatDate` already returns it.

If a test would fail a sensible solution that the issue allows, relax the test rather than spell
out the detail in the prompt. Otherwise you're measuring the prompt, not the model.

## Adding an agent

Write `agents/<name>.mjs` exporting `{ name, run({ prompt, cwd, model, timeoutMs, options, task }) }`
that edits files in `cwd` and returns `{ code, timedOut, durationMs, log, costUsd?, inputTokens?,
outputTokens?, turns?, error? }`. Then register it in `agents/index.mjs`. Codex, Aider or a
hand-rolled AI SDK loop would each fit here.

## Caveats

- Agents run with permissions bypassed. They're confined to the sandbox only by convention, so
  run evals on a machine where that's acceptable.
- `node_modules` is shared through a symlink. An agent that ignores the "don't install packages"
  instruction can change your real `node_modules`; `npm ci` restores it.
- One trial is noisy. Use `--trials 3` or more before drawing conclusions.
- Costs come from what each CLI reports. opencode reports $0 for free and local models.
