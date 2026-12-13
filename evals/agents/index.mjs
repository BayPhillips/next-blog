import fs from 'node:fs/promises'
import path from 'node:path'
import claude from './claude.mjs'
import opencode from './opencode.mjs'

/**
 * An agent takes a prompt and a sandbox folder and edits files there.
 *
 *   run({ prompt, cwd, model, timeoutMs, options, task }) => Promise<{
 *     code, timedOut, durationMs, log,            // required
 *     costUsd?, inputTokens?, outputTokens?, turns?, error?,
 *   }>
 *
 * To add one (Codex, Aider, a hand-rolled AI SDK loop, …), write a module
 * like claude.mjs and register it here.
 */

/** Does nothing. Every task should fail its hidden tests with this agent. */
const noop = {
  name: 'noop',
  async run() {
    return { code: 0, timedOut: false, durationMs: 0, log: '' }
  },
}

/** Copies the task's solution/ files over the repo. Every task should pass with this agent. */
const reference = {
  name: 'reference',
  async run({ cwd, task }) {
    const started = Date.now()
    const src = path.join(task.dir, 'solution')
    await fs.cp(src, cwd, { recursive: true })
    return { code: 0, timedOut: false, durationMs: Date.now() - started, log: `copied ${src}` }
  },
}

export const AGENTS = Object.fromEntries([claude, opencode, noop, reference].map((a) => [a.name, a]))
