import path from 'node:path'
import { exec } from '../lib/exec.mjs'
import { REPO_ROOT } from '../lib/sandbox.mjs'

/**
 * opencode in headless mode. `model` is "provider/model" as `opencode models`
 * lists it: e.g. "ollama/qwen3:latest" (from this repo's opencode.json),
 * "lmstudio/qwen/qwen3-coder-30b", or "opencode/deepseek-v4.1-flash-free".
 *
 * --pure skips your global opencode plugins (fairer, and some keep the process
 * alive after the run). Providers come from this checkout's opencode.json, so a
 * newly added local server works without committing first.
 */
const opencode = {
  name: 'opencode',
  async run({ prompt, cwd, model, timeoutMs, options = {} }) {
    const args = [
      'run',
      '-m', model,
      '--format', 'json',
      '--auto',
      '--pure',
      '--dir', cwd,
      ...(options.variant ? ['--variant', options.variant] : []),
      ...(options.extraArgs ?? []),
      prompt,
    ]
    const r = await exec('opencode', args, {
      cwd,
      timeoutMs,
      env: { OPENCODE_CONFIG: path.join(REPO_ROOT, 'opencode.json') },
    })

    // stdout is one JSON event per line; each step_finish carries that step's tokens and cost.
    let costUsd = 0
    let inputTokens = 0
    let outputTokens = 0
    let turns = 0
    let error
    for (const line of r.stdout.split('\n')) {
      let ev
      try {
        ev = JSON.parse(line)
      } catch {
        continue
      }
      if (ev.type === 'step_finish' && ev.part) {
        turns++
        costUsd += ev.part.cost ?? 0
        const t = ev.part.tokens ?? {}
        inputTokens += (t.input ?? 0) + (t.cache?.read ?? 0) + (t.cache?.write ?? 0)
        outputTokens += (t.output ?? 0) + (t.reasoning ?? 0)
      } else if (ev.type === 'error') {
        error = ev.error?.data?.message ?? ev.error?.name ?? 'error'
      }
    }
    if (r.timedOut) error = 'timeout'
    else if (r.code !== 0 && !error) error = `exit ${r.code}`

    return { ...r, costUsd, inputTokens, outputTokens, turns, error, log: `${r.stdout}\n${r.stderr}` }
  },
}

export default opencode
