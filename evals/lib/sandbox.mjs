import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { exec, sh } from './exec.mjs'

export const REPO_ROOT = path.resolve(import.meta.dirname, '../..')

/**
 * Make an isolated copy of the repo at `ref` for one agent run.
 *
 * - Exported with `git archive`, so uncommitted changes and gitignored files
 *   (.env, .next, …) never leak in, and the agent can't touch this repo's git.
 * - The evals/ folder is removed, so agents can't read hidden tests or solutions.
 * - node_modules is symlinked from the main checkout (1+ GB, too slow to copy).
 *   Agents are told not to install packages; see evals/README.md.
 * - A fresh git repo with one commit lets us diff exactly what the agent changed.
 */
export async function createSandbox({ ref = 'HEAD', label = 'run' } = {}) {
  const base = path.join(os.tmpdir(), 'next-blog-evals')
  await fs.mkdir(base, { recursive: true })
  const dir = await fs.mkdtemp(path.join(base, `${label.replace(/[^\w.-]+/g, '_')}-`))

  const archive = await sh(`git archive ${ref} | tar -x -C "${dir}"`, { cwd: REPO_ROOT })
  if (archive.code !== 0) throw new Error(`git archive ${ref} failed: ${archive.stderr}`)

  await fs.rm(path.join(dir, 'evals'), { recursive: true, force: true })
  await fs.symlink(path.join(REPO_ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'dir')

  const git = (...args) => exec('git', args, { cwd: dir })
  await git('init', '-q')
  await git('add', '-A')
  await git('-c', 'user.name=eval', '-c', 'user.email=eval@localhost', 'commit', '-q', '-m', 'baseline')

  return {
    dir,
    /** Unified diff of everything the agent changed, new files included. */
    async diff() {
      await git('add', '-A')
      const patch = await git('diff', '--cached', 'HEAD')
      const stat = await git('diff', '--cached', '--shortstat', 'HEAD')
      return { patch: patch.stdout, stat: stat.stdout.trim() }
    },
    async cleanup() {
      await fs.rm(dir, { recursive: true, force: true })
    },
  }
}

/** Copy a file or folder tree into the sandbox. */
export async function copyInto(from, to) {
  await fs.mkdir(path.dirname(to), { recursive: true })
  await fs.cp(from, to, { recursive: true })
}
