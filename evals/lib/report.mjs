const pct = (x) => `${Math.round(x * 100)}%`
const secs = (ms) => `${(ms / 1000).toFixed(0)}s`
const usd = (x) => (x ? `$${x.toFixed(3)}` : '–')
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
/** Mean of a field over the runs whose agent reported it, or undefined if none did. */
const meanOf = (runs, pick) => {
  const xs = runs.map(pick).filter((x) => typeof x === 'number')
  return xs.length ? mean(xs) : undefined
}
const tokens = (x) => {
  if (x == null) return '–'
  if (x >= 1e6) return `${(x / 1e6).toFixed(1)}M`
  if (x >= 1e3) return `${Math.round(x / 1e3)}k`
  return String(Math.round(x))
}
const count = (x) => (x == null ? '–' : x.toFixed(0))

/** One row per model: per-task score (mean over trials), then totals. */
export function summarize(results, taskIds) {
  const byModel = new Map()
  for (const r of results) {
    if (!byModel.has(r.modelId)) byModel.set(r.modelId, [])
    byModel.get(r.modelId).push(r)
  }
  return [...byModel].map(([modelId, runs]) => ({
    modelId,
    perTask: Object.fromEntries(
      taskIds.map((t) => [t, mean(runs.filter((r) => r.taskId === t).map((r) => r.score))]),
    ),
    score: mean(runs.map((r) => r.score)),
    solved: runs.filter((r) => r.solved).length,
    runs: runs.length,
    meanAgentMs: mean(runs.map((r) => r.agent.durationMs)),
    meanTurns: meanOf(runs, (r) => r.agent.turns),
    meanInputTokens: meanOf(runs, (r) => r.agent.inputTokens),
    meanOutputTokens: meanOf(runs, (r) => r.agent.outputTokens),
    costUsd: runs.reduce((s, r) => s + (r.agent.costUsd ?? 0), 0),
    errors: runs.filter((r) => r.agent.error).length,
  }))
}

export function markdownTable(summary, taskIds) {
  const head = ['model', ...taskIds, 'score', 'solved', 'avg time', 'avg turns', 'avg tokens in / out', 'cost', 'agent errors']
  const rows = summary
    .toSorted((a, b) => b.score - a.score)
    .map((s) => [
      s.modelId,
      ...taskIds.map((t) => pct(s.perTask[t])),
      `**${pct(s.score)}**`,
      `${s.solved}/${s.runs}`,
      secs(s.meanAgentMs),
      count(s.meanTurns),
      `${tokens(s.meanInputTokens)} / ${tokens(s.meanOutputTokens)}`,
      usd(s.costUsd),
      String(s.errors),
    ])
  return [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n')
}

export function markdownReport({ startedAt, ref, trials, results, taskIds }) {
  const summary = summarize(results, taskIds)
  const details = results
    .map((r) => {
      const checks = r.checks.map((c) => `${c.passed ? '✅' : '❌'} ${c.name}`).join(' · ')
      const err = r.agent.error ? ` · agent error: \`${r.agent.error}\`` : ''
      const usage = r.agent.turns != null ? ` · ${r.agent.turns} turns · ${tokens(r.agent.inputTokens)} in / ${tokens(r.agent.outputTokens)} out` : ''
      return `- **${r.modelId}** / ${r.taskId} #${r.trial}: ${pct(r.score)} · ${secs(r.agent.durationMs)}${usage} · ${r.diffStat || 'no changes'}${err}\n  ${checks}`
    })
    .join('\n')
  return `# Eval run ${startedAt}

Ref: \`${ref}\` · trials per task: ${trials}

${markdownTable(summary, taskIds)}

Score is the weighted share of checks passed (hidden tests count 3×), averaged over trials. "Solved" means every check passed. Turns and tokens are per run, as each agent CLI reports them; input tokens include cached context re-read on every turn.

## Runs

${details}
`
}
