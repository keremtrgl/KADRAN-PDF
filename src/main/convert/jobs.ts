import { randomUUID } from 'node:crypto'
import { lstat, mkdir, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { removeTree, removeTreeSync, type RemoveRetries } from '../safeRemove'

/**
 * Temporary job folders for the conversions that run in other processes.
 * Every job works in a folder of its own, `<root>/job-<uuid>`, which is
 * removed when the job ends however it ends. Nothing here ever removes a
 * path outside the root: a job removes its own folder, and the sweep looks
 * only at the root's own `job-*` folders. Removal never follows a link or
 * junction (see safeRemove.ts).
 *
 * Loading the module does nothing, and initConvertTemp only sets a timer
 * (§5.2): the root is created by the first job, and old leftovers are swept
 * once, by the first job or some seconds after the start, whichever comes
 * first. (Someone who converted a file once and never again would otherwise
 * keep a copy of it in the temp folder after a crash.)
 */
export interface Job {
  /** The job's folder. */
  dir: string
  /** The path of a file directly in the job's folder. */
  file(name: string): string
  /** Removes the job's folder and all in it. Never rejects: a folder that cannot go yet is retried at quit. */
  remove(): Promise<void>
}

/** Job folders from earlier runs that were last changed longer ago than this are swept. */
const STALE_MS = 60 * 60 * 1000
/** The sweep without a job runs this long after the start, when the first files are open. */
const SWEEP_AFTER_MS = 10_000
/** A file a killed process held a moment ago may still refuse to go. */
const RETRIES: RemoveRetries = { retries: 5, delayMs: 200 }

let root: string | null = null
let swept = false
let sweepTimer: ReturnType<typeof setTimeout> | undefined
/** The folders of this run's jobs that are not removed yet. */
const open = new Set<string>()

/** Sets the folder the jobs go in, and when it is swept without a job. Creates nothing. */
export function initConvertTemp(path: string): void {
  root = path
  swept = false
  clearTimeout(sweepTimer)
  sweepTimer = setTimeout(() => void sweepOnce(path), SWEEP_AFTER_MS)
  // Never keeps the program running.
  sweepTimer.unref()
}

/** Sweeps old leftovers, once in a run. */
async function sweepOnce(base: string): Promise<void> {
  if (swept) return
  swept = true
  await sweep(base)
}

/** Removes the root's `job-*` folders older than STALE_MS. Any failure is let go: the next run tries again. */
async function sweep(base: string): Promise<void> {
  let entries
  try {
    entries = await readdir(base, { withFileTypes: true })
  } catch {
    return
  }
  const oldest = Date.now() - STALE_MS
  for (const entry of entries) {
    // A link (or junction) is never followed, whatever its name.
    if (!entry.isDirectory() || entry.isSymbolicLink() || !entry.name.startsWith('job-')) continue
    const path = join(base, entry.name)
    if (open.has(path)) continue
    try {
      const info = await lstat(path)
      if (info.isDirectory() && info.mtimeMs < oldest) await removeTree(path, RETRIES)
    } catch {
      // Held by a process that still runs, or gone already.
    }
  }
}

/** True for a plain file name: no folder part, no drive, no stream. */
function isPlainName(name: string): boolean {
  return name !== '' && name !== '.' && name !== '..' && !/[\\/:]/.test(name)
}

/** Starts a job in a new folder of its own; old leftovers are swept first, unless they were in this run. */
export async function newJob(): Promise<Job> {
  const base = root
  if (base === null) throw new Error('The conversion folder is not set.')
  await mkdir(base, { recursive: true })
  await sweepOnce(base)
  const dir = join(base, `job-${randomUUID()}`)
  await mkdir(dir)
  open.add(dir)
  return {
    dir,
    file(name) {
      if (!isPlainName(name)) throw new Error('Not a plain file name.')
      return join(dir, name)
    },
    async remove() {
      try {
        await removeTree(dir, RETRIES)
        open.delete(dir)
      } catch {
        // Still held: kept for removeJobsSync at quit, or a later run's sweep.
      }
    }
  }
}

/** Removes the folders of this run's jobs that are still there; for will-quit, so synchronous. */
export function removeJobsSync(): void {
  for (const dir of open) {
    try {
      removeTreeSync(dir, RETRIES)
    } catch {
      // Left for the sweep of a later run.
    }
  }
  open.clear()
}
