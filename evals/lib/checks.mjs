import { sh } from './exec.mjs'

/** Where a task's hidden/ files land in the sandbox, after the agent has finished. */
export const HIDDEN_DIR = '__tests__/__eval__'

/**
 * Checks without `needsHidden` run before the hidden tests are copied in, so
 * typecheck and lint judge only the agent's code.
 *
 * Reusable checks a task can name in its "checks" list. A task can also give a
 * custom check: { "name": "...", "cmd": "...", "weight": 2 }.
 */
export const PRESETS = {
  // The task's hidden tests: the main signal of whether the task was done.
  hidden: { cmd: `npx jest --ci ${HIDDEN_DIR}`, weight: 3, needsHidden: true },
  // The repo's own unit tests still pass (no regressions).
  tests: {
    cmd: `npx jest --ci --testPathIgnorePatterns /tests/e2e/ /node_modules/ /__eval__/ --passWithNoTests`,
    weight: 1,
  },
  typecheck: { cmd: 'npx tsc --noEmit --incremental false', weight: 1 },
  lint: { cmd: 'npx eslint .', weight: 1 },
}

export function resolveChecks(task) {
  return (task.checks ?? ['hidden', 'tests', 'typecheck', 'lint']).map((c) => {
    if (typeof c === 'string') {
      if (!PRESETS[c]) throw new Error(`Task ${task.id}: unknown check preset "${c}"`)
      return { name: c, ...PRESETS[c] }
    }
    if (c.preset) return { name: c.preset, ...PRESETS[c.preset], ...c }
    return { weight: 1, ...c }
  })
}

const tail = (s, n = 4000) => (s.length > n ? '…' + s.slice(-n) : s)

/** Run every check in the sandbox. Checks are independent: one failing doesn't skip the rest. */
export async function runChecks(checks, cwd) {
  const results = []
  for (const check of checks) {
    const r = await sh(check.cmd, { cwd, timeoutMs: (check.timeoutSec ?? 300) * 1000 })
    results.push({
      name: check.name,
      weight: check.weight,
      passed: r.code === 0,
      timedOut: r.timedOut,
      durationMs: r.durationMs,
      output: tail(`${r.stdout}\n${r.stderr}`.trim()),
    })
  }
  return results
}

export function score(checkResults) {
  const total = checkResults.reduce((s, c) => s + c.weight, 0)
  const earned = checkResults.reduce((s, c) => s + (c.passed ? c.weight : 0), 0)
  return total ? earned / total : 0
}
