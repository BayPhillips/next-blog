import { exec } from '../lib/exec.mjs'

/**
 * Claude Code in headless mode. `model` is anything `claude --model` accepts
 * (e.g. "claude-sonnet-5-5", or an alias like "sonnet").
 *
 * Only project settings load (--setting-sources project), so your personal
 * hooks, plugins and permissions don't skew the comparison; the repo's
 * CLAUDE.md is still read, as it would be in real use.
 */
const claude = {
  name: 'claude',
  async run({ prompt, cwd, model, timeoutMs, options = {} }) {
    const args = [
      '-p', prompt,
      '--model', model,
      '--output-format', 'json',
      '--dangerously-skip-permissions',
      '--setting-sources', 'project',
      '--strict-mcp-config',
      '--no-session-persistence',
      ...(options.maxBudgetUsd ? ['--max-budget-usd', String(options.maxBudgetUsd)] : []),
      ...(options.extraArgs ?? []),
    ]
    const r = await exec('claude', args, { cwd, timeoutMs })

    let usage = {}
    try {
      const out = JSON.parse(r.stdout)
      usage = {
        costUsd: out.total_cost_usd,
        turns: out.num_turns,
        inputTokens:
          (out.usage?.input_tokens ?? 0) +
          (out.usage?.cache_read_input_tokens ?? 0) +
          (out.usage?.cache_creation_input_tokens ?? 0),
        outputTokens: out.usage?.output_tokens,
        error: out.is_error ? out.subtype : undefined,
      }
    } catch {
      usage.error = r.timedOut ? 'timeout' : `exit ${r.code}`
    }
    return { ...r, ...usage, log: `${r.stdout}\n${r.stderr}` }
  },
}

export default claude
