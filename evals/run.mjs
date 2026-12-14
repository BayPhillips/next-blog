#!/usr/bin/env node
// Coding-model evals. See evals/README.md.
//
//   npm run eval                                   # default models × all tasks
//   npm run eval -- --models claude-opus-5.5,deepseek-v4.1-flash --tasks reading-time
//   npm run eval -- --models noop,reference        # check the harness and tasks
//   npm run eval -- --list

import fs from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { AGENTS } from './agents/index.mjs'
import { HIDDEN_DIR, resolveChecks, runChecks, score } from './lib/checks.mjs'
import { markdownReport, markdownTable, summarize } from './lib/report.mjs'
import { REPO_ROOT, copyInto, createSandbox } from './lib/sandbox.mjs'
import { exec } from './lib/exec.mjs'

const EVALS = import.meta.dirname

const { values: opts } = parseArgs({
  options: {
    models: { type: 'string' },
    tasks: { type: 'string' },
    trials: { type: 'string', default: '1' },
    concurrency: { type: 'string', default: '1' },
    ref: { type: 'string', default: 'HEAD' },
    timeout: { type: 'string' },
    keep: { type: 'boolean', default: false },
    list: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
})

if (opts.help) {
  console.log(`Usage: npm run eval -- [options]

  --models a,b     model ids from evals/models.json, or "all" (default: its "default" list)
  --tasks a,b      task ids from evals/tasks/ (default: all)
  --trials n       runs per model × task (default 1)
  --concurrency n  runs at once (default 1; keep 1 for local models)
  --ref <git ref>  commit to test against (default HEAD; uncommitted changes are not included)
  --timeout <sec>  agent time limit, overriding each task's timeoutSec
  --keep           keep sandboxes in $TMPDIR/next-blog-evals for inspection
  --list           list models and tasks, then exit`)
  process.exit(0)
}

const PREAMBLE = `You are working in the repository in the current directory: a Next.js + TypeScript blog.
Resolve the issue below by editing files in this directory.
- Dependencies are already installed. Do not install, upgrade or remove packages.
- Don't ask clarifying questions; make reasonable assumptions and finish the task.
- Stop when you are done.

Issue:
`

async function loadTasks() {
  const dirs = (await fs.readdir(path.join(EVALS, 'tasks'), { withFileTypes: true })).filter((d) =>
    d.isDirectory(),
  )
  return Promise.all(
    dirs.map(async (d) => {
      const dir = path.join(EVALS, 'tasks', d.name)
      const task = JSON.parse(await fs.readFile(path.join(dir, 'task.json'), 'utf8'))
      return { id: d.name, timeoutSec: 600, ...task, dir }
    }),
  )
}

function pick(all, wanted, kind) {
  if (!wanted) return all
  const ids = wanted.split(',').map((s) => s.trim())
  const missing = ids.filter((id) => !all.some((x) => x.id === id))
  if (missing.length) {
    console.error(`Unknown ${kind}: ${missing.join(', ')}. Try --list.`)
    process.exit(1)
  }
  return all.filter((x) => ids.includes(x.id))
}

const config = JSON.parse(await fs.readFile(path.join(EVALS, 'models.json'), 'utf8'))
const allTasks = await loadTasks()

if (opts.list) {
  console.log('Models (evals/models.json):')
  for (const m of config.models)
    console.log(`  ${config.default.includes(m.id) ? '*' : ' '} ${m.id.padEnd(28)} ${m.agent.padEnd(10)} ${m.model}`)
  console.log('  (* = default)\n\nTasks (evals/tasks/):')
  for (const t of allTasks) console.log(`    ${t.id.padEnd(28)} ${(t.difficulty ?? '').padEnd(10)} ${t.title ?? ''}`)
  process.exit(0)
}

const models = opts.models === 'all' ? config.models : pick(config.models, opts.models ?? config.default.join(','), 'model')
const tasks = pick(allTasks, opts.tasks, 'task')
for (const m of models) if (!AGENTS[m.agent]) throw new Error(`Model ${m.id}: unknown agent "${m.agent}"`)

const trials = Number(opts.trials)
const ref = (await exec('git', ['rev-parse', '--short', opts.ref], { cwd: REPO_ROOT })).stdout.trim()
const startedAt = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const outDir = path.join(EVALS, 'results', startedAt)
await fs.mkdir(outDir, { recursive: true })

const jobs = models.flatMap((model) =>
  tasks.flatMap((task) => Array.from({ length: trials }, (_, i) => ({ model, task, trial: i + 1 }))),
)
console.log(`Running ${jobs.length} job(s): ${models.length} model(s) × ${tasks.length} task(s) × ${trials} trial(s) at ${ref}\n`)

async function runJob({ model, task, trial }) {
  const label = `${model.id}/${task.id}#${trial}`
  const jobDir = path.join(outDir, model.id, `${task.id}-${trial}`)
  await fs.mkdir(jobDir, { recursive: true })
  const sandbox = await createSandbox({ ref: opts.ref, label: `${model.id}-${task.id}` })

  try {
    const agent = await AGENTS[model.agent].run({
      prompt: PREAMBLE + task.prompt.trim(),
      cwd: sandbox.dir,
      model: model.model,
      options: model.options,
      timeoutMs: Number(opts.timeout ?? task.timeoutSec) * 1000,
      task,
    })
    const { patch, stat } = await sandbox.diff()

    // Hidden tests go in only after the agent is done (so it never sees them)
    // and after the checks that should judge only the agent's code.
    const allChecks = resolveChecks(task)
    const checks = await runChecks(allChecks.filter((c) => !c.needsHidden), sandbox.dir)
    // evals/shared/ holds helpers for hidden tests (e.g. the fake Sanity), copied in alongside them.
    for (const src of [path.join(EVALS, 'shared'), path.join(task.dir, 'hidden')]) {
      if (await fs.stat(src).catch(() => null)) await copyInto(src, path.join(sandbox.dir, HIDDEN_DIR))
    }
    checks.unshift(...(await runChecks(allChecks.filter((c) => c.needsHidden), sandbox.dir)))

    const result = {
      modelId: model.id,
      agentName: model.agent,
      model: model.model,
      taskId: task.id,
      trial,
      score: score(checks),
      solved: checks.every((c) => c.passed),
      diffStat: stat,
      agent: {
        durationMs: agent.durationMs,
        exitCode: agent.code,
        timedOut: agent.timedOut,
        costUsd: agent.costUsd,
        inputTokens: agent.inputTokens,
        outputTokens: agent.outputTokens,
        turns: agent.turns,
        error: agent.error,
      },
      checks,
    }
    await Promise.all([
      fs.writeFile(path.join(jobDir, 'agent.log'), agent.log ?? ''),
      fs.writeFile(path.join(jobDir, 'diff.patch'), patch),
      fs.writeFile(path.join(jobDir, 'checks.log'), checks.map((c) => `### ${c.name}: ${c.passed ? 'PASS' : 'FAIL'}\n${c.output}\n`).join('\n')),
      fs.writeFile(path.join(jobDir, 'result.json'), JSON.stringify(result, null, 2)),
    ])
    const marks = checks.map((c) => `${c.passed ? '✓' : '✗'}${c.name}`).join(' ')
    console.log(`${result.solved ? 'PASS' : 'FAIL'} ${label.padEnd(48)} ${String(Math.round(result.score * 100)).padStart(3)}%  ${(agent.durationMs / 1000).toFixed(0).padStart(4)}s  ${marks}${agent.error ? `  [agent: ${agent.error}]` : ''}`)
    return result
  } catch (err) {
    console.error(`ERR  ${label}: ${err.stack ?? err}`)
    return null
  } finally {
    if (opts.keep) console.log(`     sandbox kept: ${sandbox.dir}`)
    else await sandbox.cleanup()
  }
}

// Simple worker pool.
const results = []
const queue = [...jobs]
await Promise.all(
  Array.from({ length: Math.max(1, Number(opts.concurrency)) }, async () => {
    while (queue.length) {
      const r = await runJob(queue.shift())
      if (r) results.push(r)
    }
  }),
)

const taskIds = tasks.map((t) => t.id)
const report = { startedAt, ref, trials, models, taskIds, results }
await fs.writeFile(path.join(outDir, 'results.json'), JSON.stringify(report, null, 2))
await fs.writeFile(path.join(outDir, 'summary.md'), markdownReport({ startedAt, ref, trials, results, taskIds }))

console.log(`\n${markdownTable(summarize(results, taskIds), taskIds)}\n`)
console.log(`Full results: ${path.relative(process.cwd(), outDir)}/summary.md`)
