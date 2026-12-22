import { spawn, type ChildProcess } from 'node:child_process'
import { win32 } from 'node:path'

/**
 * Runs a conversion helper in a process of its own (the PDF to Word helper,
 * PowerShell driving Word, LibreOffice). Always without a shell and hidden,
 * with an array of arguments that reaches the program as given. Its stdout
 * carries the protocol, one JSON object per line; anything else there is
 * dropped. Its stderr is kept only as a short tail for the developer, never
 * for the user. A run that is cancelled, falls silent for too long or takes
 * too long in all has its whole process tree killed.
 */

/** One line of the helper's protocol: a JSON object with a string `type`. */
export type ProtocolLine = { type: string; [key: string]: unknown }

/** Lines longer than this are not protocol lines. */
const MAX_LINE = 4096
/** How much of the end of stderr is kept. */
export const MAX_STDERR_TAIL = 16 * 1024
/** setTimeout's longest delay; longer ones would fire at once. */
const MAX_DELAY = 2_147_483_647
/** After the process exits, how long its pipes may stay open (held by a process it left behind). */
const CLOSE_GRACE_MS = 1000

/** The line as a protocol line (a JSON object with a string `type`); null for any other, or one longer than `maxLine`. */
export function protocolLine(line: string, maxLine = MAX_LINE): ProtocolLine | null {
  if (line.length > maxLine) return null
  let value: unknown
  try {
    value = JSON.parse(line)
  } catch {
    return null
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  if (typeof (value as { type?: unknown }).type !== 'string') return null
  return value as ProtocolLine
}

/** Keys of the app's own environment that would change how Node, Electron or Python run in the child. */
const DROPPED = /^(NODE_|ELECTRON_|PYTHON)/i

/**
 * The child's environment: the app's own without the NODE_*, ELECTRON_* and
 * PYTHON* keys (in any case), then `extra` (the only way ELECTRON_RUN_AS_NODE
 * can get in), and always Python's UTF-8 mode.
 */
export function childEnv(base: NodeJS.ProcessEnv, extra: Record<string, string>): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(base)) {
    if (value !== undefined && !DROPPED.test(key)) env[key] = value
  }
  Object.assign(env, extra)
  env['PYTHONIOENCODING'] = 'utf-8'
  env['PYTHONUTF8'] = '1'
  return env
}

export interface RunSpec {
  /** An absolute path; PATH is not searched. */
  command: string
  args: string[]
  env: Record<string, string>
  cwd: string
  /**
   * The longest time without a stdout line, in ms; 0 for no limit.
   * runProcess throws a TypeError for NaN, a negative or an infinite value.
   */
  idleMs: number
  /** The longest time the run may take, in ms; 0 for no limit. Checked as idleMs is. */
  totalMs: number
}

export type RunOutcome =
  | { kind: 'exited'; code: number | null; stderrTail: string }
  | { kind: 'cancelled' }
  | { kind: 'timeout' }
  | { kind: 'spawn-failed' }

export interface RunHandle {
  readonly pid: number | undefined
  /** Settles once the process has really exited (or could not start); never rejects. */
  readonly done: Promise<RunOutcome>
  cancel(): void
  /**
   * A process the helper started outside its own tree (Word, which DCOM
   * starts): killed with the helper on a cancel or a timeout.
   */
  alsoKill(pid: number): void
}

const running = new Set<RunHandle>()
/** How each running run starts its time limits over (restartAllRunTimers). */
const restarts = new Map<RunHandle, () => void>()

function isPid(pid: unknown): pid is number {
  return typeof pid === 'number' && Number.isSafeInteger(pid) && pid > 0
}

/** Windows' own folder: SystemRoot when that is an absolute path on a drive, else C:\Windows. */
export function windowsFolder(systemRoot: string | undefined): string {
  return systemRoot !== undefined && /^[A-Za-z]:[\\/]/.test(systemRoot) ? systemRoot : 'C:\\Windows'
}

/** Windows' own taskkill: in SystemRoot when that is an absolute path on a drive, else in C:\Windows. */
export function taskkillPath(systemRoot: string | undefined): string {
  return win32.join(windowsFolder(systemRoot), 'System32', 'taskkill.exe')
}

/** Kills a process and all it started, with Windows' own taskkill. Never rejects. */
export function killTree(pid: number): Promise<void> {
  if (!isPid(pid)) return Promise.resolve()
  return new Promise((resolve) => {
    try {
      const killer = spawn(taskkillPath(process.env['SystemRoot']), ['/PID', String(pid), '/T', '/F'], {
        shell: false,
        windowsHide: true,
        stdio: 'ignore'
      })
      killer.on('error', () => resolve())
      killer.once('close', () => resolve())
    } catch {
      resolve()
    }
  })
}

/** Cancels every run that is still going (will-quit). */
export function cancelAllRuns(): void {
  for (const run of [...running]) run.cancel()
}

/**
 * Starts the time limits (idleMs, totalMs) of every run still going over
 * from now: the computer woke from sleep, which must not count as time the
 * run took. A run already ended (cancelled or timed out) is left as it is.
 */
export function restartAllRunTimers(): void {
  for (const restart of [...restarts.values()]) restart()
}

/** A limit is a finite number of milliseconds, 0 or more; 0 is no limit. */
function checkLimit(name: string, ms: unknown): void {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
    throw new TypeError(`${name} must be a finite number of milliseconds, 0 for no limit.`)
  }
}

function timer(ms: number, fn: () => void): ReturnType<typeof setTimeout> | undefined {
  return ms > 0 ? setTimeout(fn, Math.min(ms, MAX_DELAY)) : undefined
}

export function runProcess(
  spec: RunSpec,
  onLine: (line: ProtocolLine) => void,
  deps: { spawn?: typeof spawn; killTree?: (pid: number) => Promise<void> } = {}
): RunHandle {
  checkLimit('idleMs', spec.idleMs)
  checkLimit('totalMs', spec.totalMs)
  const start = deps.spawn ?? spawn
  const kill = deps.killTree ?? killTree

  let settle!: (outcome: RunOutcome) => void
  const done = new Promise<RunOutcome>((resolve) => (settle = resolve))
  let settled = false
  /** Why the run was ended from here, if it was. */
  let ended: 'cancelled' | 'timeout' | null = null
  const others = new Set<number>()

  let child: ChildProcess | null = null
  try {
    child = start(spec.command, spec.args, {
      cwd: spec.cwd,
      env: spec.env,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })
  } catch {
    child = null
  }

  let idleTimer: ReturnType<typeof setTimeout> | undefined
  let totalTimer: ReturnType<typeof setTimeout> | undefined
  let graceTimer: ReturnType<typeof setTimeout> | undefined
  const stopTimers = (): void => {
    clearTimeout(idleTimer)
    clearTimeout(totalTimer)
    idleTimer = totalTimer = undefined
  }

  const finish = (outcome: RunOutcome): void => {
    if (settled) return
    settled = true
    stopTimers()
    clearTimeout(graceTimer)
    running.delete(handle)
    restarts.delete(handle)
    settle(outcome)
  }

  /** Set on 'exit'; exitCode or signalCode may not be set yet then. */
  let exited = false
  /**
   * Once the child has exited Windows may give its PID to another process:
   * from then on it is never killed by PID.
   */
  const childGone = (): boolean => exited || !child || child.exitCode !== null || child.signalCode !== null

  const end = (why: 'cancelled' | 'timeout'): void => {
    if (settled || ended) return
    ended = why
    stopTimers()
    const target = child
    if (target && isPid(target.pid) && !childGone()) {
      void kill(target.pid).then(() => {
        // taskkill could not end it (it should): Node's own kill as a last resort.
        if (!childGone()) target.kill()
      })
    }
    for (const pid of others) void kill(pid)
  }

  const handle: RunHandle = {
    get pid() {
      return child?.pid
    },
    done,
    cancel: () => end('cancelled'),
    alsoKill(pid) {
      if (!isPid(pid)) return
      others.add(pid)
      if (ended && !settled) void kill(pid)
    }
  }

  if (!child) {
    finish({ kind: 'spawn-failed' })
    return handle
  }
  const proc = child
  running.add(handle)

  const armIdle = (): void => {
    clearTimeout(idleTimer)
    idleTimer = timer(spec.idleMs, () => end('timeout'))
  }
  armIdle()
  totalTimer = timer(spec.totalMs, () => end('timeout'))
  restarts.set(handle, () => {
    if (ended || exited) return
    armIdle()
    clearTimeout(totalTimer)
    totalTimer = timer(spec.totalMs, () => end('timeout'))
  })

  const take = (raw: string): void => {
    // A run that was cancelled or timed out reports nothing more.
    if (ended) return
    const line = protocolLine(raw.endsWith('\r') ? raw.slice(0, -1) : raw)
    if (!line) return
    try {
      onLine(line)
    } catch {
      // Nothing of the error: it may carry the line, a path or a user name.
      console.error('A conversion progress handler failed.')
    }
  }

  // stdout, split into lines. A line that grows past MAX_LINE before its end
  // is dropped as it comes, so a helper that never ends a line cannot fill memory.
  let pending = ''
  let overlong = false
  proc.stdout?.setEncoding('utf8')
  proc.stdout?.on('data', (chunk: string) => {
    pending += chunk
    let newline: number
    while ((newline = pending.indexOf('\n')) !== -1) {
      const raw = pending.slice(0, newline)
      pending = pending.slice(newline + 1)
      if (!ended) armIdle()
      if (overlong) overlong = false
      else take(raw)
    }
    if (pending.length > MAX_LINE) {
      overlong = true
      pending = ''
    }
  })

  // stderr: only the last MAX_STDERR_TAIL bytes.
  let tail: Buffer[] = []
  let tailBytes = 0
  proc.stderr?.on('data', (chunk: Buffer) => {
    tail.push(chunk)
    tailBytes += chunk.length
    if (tailBytes > 2 * MAX_STDERR_TAIL) {
      const kept = Buffer.concat(tail).subarray(-MAX_STDERR_TAIL)
      tail = [kept]
      tailBytes = kept.length
    }
  })

  const closed = (code: number | null): void => {
    if (pending !== '' && !overlong) take(pending)
    pending = ''
    if (ended) {
      finish({ kind: ended })
      return
    }
    const stderrTail = Buffer.concat(tail).subarray(-MAX_STDERR_TAIL).toString('utf8')
    finish({ kind: 'exited', code, stderrTail })
  }

  // A broken pipe is no reason to stop: the run ends with the process.
  proc.stdout?.on('error', () => {})
  proc.stderr?.on('error', () => {})
  proc.on('error', () => {
    // Only a process that never started; a failed kill of a running one is
    // not the end of it.
    if (proc.pid === undefined) finish({ kind: 'spawn-failed' })
  })
  proc.once('exit', (code) => {
    exited = true
    stopTimers()
    // The pipes normally close right after; a process the helper left
    // behind may hold them open, which must not hold the run.
    graceTimer = setTimeout(() => {
      proc.stdout?.destroy()
      proc.stderr?.destroy()
      closed(code)
    }, CLOSE_GRACE_MS)
  })
  proc.once('close', (code) => closed(code))

  return handle
}
