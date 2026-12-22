import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const BOM = 0xfeff

/**
 * Reads and validates a JSON file. A missing file yields `fallback`. A file
 * that does not parse, or that `validate` rejects by throwing, is moved aside
 * to `<file>.bak` so the next write starts clean and the broken content stays
 * available for inspection. Any other read error (EACCES, EBUSY, EISDIR, ...)
 * is rethrown: the file may be perfectly fine, so the caller must not go on
 * to overwrite it. See `loadJson`.
 */
export function readJson<T>(file: string, fallback: T, validate: (x: unknown) => T): T {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return fallback
    throw error
  }
  if (text.charCodeAt(0) === BOM) text = text.slice(1)
  try {
    return validate(JSON.parse(text))
  } catch {
    try {
      // Another program (a virus scanner, the search indexer) may hold the file for a moment.
      renameWithRetry(file, `${file}.bak`, renameSync)
    } catch {
      // The backup is best effort; the caller still gets a usable value.
    }
    return fallback
  }
}

/**
 * `readJson` for a store that is written back later. When the file exists but
 * cannot be read, the store runs on `fallback` in memory and reports
 * `writable: false`; the caller must then skip every write for this run so
 * the user's file is never clobbered.
 */
export function loadJson<T>(
  file: string,
  fallback: T,
  validate: (x: unknown) => T
): { value: T; writable: boolean } {
  try {
    return { value: readJson(file, fallback, validate), writable: true }
  } catch (error) {
    console.warn(`Could not read ${file}; using defaults and not saving changes this run.`, error)
    return { value: fallback, writable: false }
  }
}

/** Rename errors that are usually brief on Windows: a virus scanner or indexer has the file open. */
export const TRANSIENT_FS_ERRORS: ReadonlySet<string> = new Set(['EPERM', 'EBUSY', 'EACCES'])
/** The waits between the tries of a rename that failed transiently (ms); five tries in all. */
const RETRY_DELAYS_MS = [10, 20, 40, 80]

/** Blocks the thread for `ms` (the writes are synchronous by design, and short). */
function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function renameWithRetry(from: string, to: string, rename: (from: string, to: string) => void): void {
  for (let attempt = 0; ; attempt++) {
    try {
      rename(from, to)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= RETRY_DELAYS_MS.length || code === undefined || !TRANSIENT_FS_ERRORS.has(code)) throw error
      sleepSync(RETRY_DELAYS_MS[attempt])
    }
  }
}

/**
 * Writes JSON through `<file>.tmp` and a rename, so a crash mid-write never
 * leaves a truncated file behind. The temp file is synced to disk before the
 * rename: without it a power cut could leave the renamed file empty or
 * zero-filled (the rename reached the disk, the bytes not yet). On Windows
 * another program (a virus scanner, the search indexer) may hold the target
 * for a moment; a rename that fails with EPERM, EBUSY or EACCES is tried
 * again a few times before the error is thrown. `rename` and `fsync` are for
 * tests.
 */
export function writeJsonAtomic(
  file: string,
  data: unknown,
  {
    rename = renameSync,
    fsync = fsyncSync
  }: { rename?: (from: string, to: string) => void; fsync?: (fd: number) => void } = {}
): void {
  const tmp = `${file}.tmp`
  mkdirSync(dirname(file), { recursive: true })
  try {
    const fd = openSync(tmp, 'w')
    try {
      // Given the descriptor, writeFileSync writes every byte (writeSync may write fewer).
      writeFileSync(fd, JSON.stringify(data, null, 2), 'utf8')
      fsync(fd)
    } finally {
      closeSync(fd)
    }
    renameWithRetry(tmp, file, rename)
  } catch (error) {
    rmSync(tmp, { force: true })
    throw error
  }
}
