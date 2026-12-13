import { spawn } from 'node:child_process'

const MAX_OUTPUT = 2 * 1024 * 1024 // keep at most 2 MiB of output per stream

/**
 * Run a command and capture its output. Never rejects: failures and timeouts
 * come back as a result so one bad run can't take down the whole eval.
 *
 * @param {string} cmd       executable (or a full shell command when `shell` is true)
 * @param {string[]} args
 * @param {{ cwd?: string, timeoutMs?: number, shell?: boolean, env?: Record<string,string>, input?: string }} opts
 */
export function exec(cmd, args = [], opts = {}) {
  const { cwd, timeoutMs = 10 * 60_000, shell = false, env, input } = opts
  const started = Date.now()

  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd,
      shell,
      env: { ...process.env, CI: '1', FORCE_COLOR: '0', ...env },
      // Own process group, so a timeout can kill the agent and everything it spawned.
      detached: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let stdout = ''
    let stderr = ''
    let timedOut = false
    const append = (buf, chunk) => (buf.length < MAX_OUTPUT ? buf + chunk : buf)
    child.stdout.on('data', (d) => (stdout = append(stdout, d.toString())))
    child.stderr.on('data', (d) => (stderr = append(stderr, d.toString())))

    const timer = setTimeout(() => {
      timedOut = true
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        child.kill('SIGKILL')
      }
    }, timeoutMs)

    const finish = (code, error) => {
      clearTimeout(timer)
      resolve({
        code: timedOut ? null : code,
        stdout,
        stderr: error ? `${stderr}\n${error.message}` : stderr,
        timedOut,
        durationMs: Date.now() - started,
      })
    }
    child.on('error', (err) => finish(null, err))
    child.on('close', (code) => finish(code))

    if (input != null) child.stdin.write(input)
    child.stdin.end()
  })
}

/** Like exec, but through the shell: for check commands written as strings in task.json. */
export function sh(command, opts = {}) {
  return exec(command, [], { ...opts, shell: true })
}
