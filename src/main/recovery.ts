import { createHash } from 'node:crypto'
import { createReadStream, renameSync, writeFileSync } from 'node:fs'
import * as fsp from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { MAX_SOURCES, type FileStamp, type RecoveryLog, type RecoveryOffer, type SourceId } from '../shared/ipc'
import { isRecord } from '../shared/util'
import { isDocumentPathShape, volumeOf } from './docPath'
import { MAX_FILE_BYTES, allowPath, allowWrite, isAllowed, isWriteAllowed, toStamp } from './files'
import { writeJsonAtomic } from './jsonStore'
import { removeTree, removeTreeSync, type RemoveRetries } from './safeRemove'
import { readBounded } from './signatures'

/**
 * Auto-recovery logs: the unsaved edits of each tab, one action per line, in
 * `<userData>/recovery/<tab id>/log.jsonl`, with `meta.json` beside it:
 * `{ version: 1, path, stamp, sha256, writable, createdAt, updatedAt,
 * truncated, sources?, saved? }`. `path` and `stamp` name the file the edits apply
 * to (the tab's base) and `sha256` its bytes when the log began, so a log
 * is offered for replay only onto that very file. `writable` is whether the
 * main process let the page write that file when the log began (as for the
 * session, the page has no say), and it is given back exactly so.
 *
 * `saved` is there once the edits were written into that file (`noteSave`):
 * the stamp the file got and how long the log was. After a crash between the
 * save and the page's word that the log is done, such a log is not offered.
 *
 * The page only appends; a line is written whole with its line break and
 * synced to disk, so after a crash at most the last line is cut short (and
 * left out when read). A log that would grow past MAX_LOG_BYTES, a line
 * longer than MAX_LINE_BYTES or a write that failed stops the log: it is
 * marked `truncated` and takes no more lines, since a log with a gap must
 * never be replayed (the page stops a log so too, see `recoveryStop`). The
 * user's own file is only ever read.
 *
 * Pages inserted from another PDF need that PDF to be replayed: the page
 * sends its bytes once per log (`recoveryAddSource`), and they are kept
 * beside the log as `src-<n>.pdf`, written whole before meta.json's
 * `sources` names them (`{ id, file, size }`, the id being their SHA-256,
 * checked as they come and as they are read back). They count against
 * MAX_LOG_BYTES with the lines.
 *
 * A log that is discarded (cleared) first loses its meta.json (renamed to
 * `discarded`, or a `discarded` marker is written beside it), then its
 * folder is removed. A folder another program holds open cannot be removed
 * at once; with the marker it is still never offered or read again, and it
 * goes at a later list or start.
 *
 * The logs hold the user's notes and the paths of their files: nothing of
 * them is logged, and no error leaves this module (the IPC handlers answer
 * plain results). Every argument from the page is checked here before the
 * file system is touched: an id must be a UUID, which is all a folder is
 * named after, and a log begins only for a file the page may read.
 */

export const RECOVERY_DIR = 'recovery'
/** One line (one action, a stamp's image as base64 included) in UTF-8 bytes, at most. */
export const MAX_LINE_BYTES = 32 * 1024 ** 2
/** One log, at most. */
export const MAX_LOG_BYTES = 256 * 1024 ** 2
/** Logs on disk, at most; another one does not begin. */
export const MAX_LOGS = 100

const META_FILE = 'meta.json'
const LOG_FILE = 'log.jsonl'
const DISCARDED = 'discarded'
/** A folder in use (a virus scanner, the indexer) is tried again a few times; links in it are never followed. */
const RETRIES: RemoveRetries = { retries: 3, delayMs: 50 }
const ID = /^[0-9a-f-]{36}$/
const SHA256 = /^[0-9a-f]{64}$/
const SOURCE_FILE = /^src-\d{1,4}\.pdf$/

/** A source PDF kept beside a log: its SHA-256, its file in the log's folder and its size. */
interface SourceEntry {
  id: SourceId
  file: string
  size: number
}

interface Meta {
  version: 1
  path: string
  stamp: FileStamp
  sha256: string
  writable: boolean
  createdAt: number
  updatedAt: number
  truncated: boolean
  /** Left out of a log without sources (and of logs written before there were any). */
  sources?: SourceEntry[]
  /** The log's first `size` bytes are in the file, which had this stamp then (noteSave). Left out until a save. */
  saved?: SavedNote
}

interface SavedNote {
  stamp: FileStamp
  size: number
}

let root: string | null = null
/** How long the list waits for the next bytes of a file it hashes, and for all of them (hashWithin). */
export const HASH_STALL_MS = 5000
export const HASH_TOTAL_MS = 60_000

let limits = {
  maxLineBytes: MAX_LINE_BYTES,
  maxLogBytes: MAX_LOG_BYTES,
  hashStallMs: HASH_STALL_MS,
  hashTotalMs: HASH_TOTAL_MS
}
/**
 * The logs the page now loaded began (or is beginning), and those a log it
 * began replaces: a quit on the page's word removes them (see
 * `clearPageLogsSync`).
 */
const pageLogs = new Set<string>()
/** The page's logs were removed for a quit: no log begins or grows any more. */
let closing = false

/** Where the logs live from now on: `<userData>/recovery`. Nothing is created. `options` are for tests. */
export function initRecovery(userData: string, options: Partial<typeof limits> = {}): void {
  root = resolve(userData, RECOVERY_DIR)
  limits = {
    maxLineBytes: options.maxLineBytes ?? MAX_LINE_BYTES,
    maxLogBytes: options.maxLogBytes ?? MAX_LOG_BYTES,
    hashStallMs: options.hashStallMs ?? HASH_STALL_MS,
    hashTotalMs: options.hashTotalMs ?? HASH_TOTAL_MS
  }
  closing = false
}

function recoveryRoot(): string {
  if (root === null) throw new Error('initRecovery must be called first')
  return root
}

/** The folder of log `id`; null unless `id` is a UUID-like id and the folder stays in the recovery folder. */
function folderOf(id: unknown): string | null {
  if (typeof id !== 'string' || !ID.test(id)) return null
  const base = recoveryRoot()
  const dir = resolve(base, id)
  return dirname(dir) === base ? dir : null
}

const isTime = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0

function isStamp(x: unknown): x is FileStamp {
  return (
    isRecord(x) &&
    typeof x.size === 'number' &&
    Number.isSafeInteger(x.size) &&
    x.size >= 0 &&
    isTime(x.mtimeMs) &&
    typeof x.ino === 'string' &&
    /^\d{1,20}$/.test(x.ino)
  )
}

const sameStamp = (a: FileStamp, b: FileStamp): boolean => a.size === b.size && a.mtimeMs === b.mtimeMs && a.ino === b.ino

/** The stamp of the file at `path` now; null when it is not there (or not a file). */
async function stampNow(path: string): Promise<FileStamp | null> {
  try {
    const info = await fsp.stat(path, { bigint: true })
    return info.isFile() ? toStamp(info) : null
  } catch {
    return null
  }
}

/**
 * How long the list waits for a file's first answer before it offers the log
 * as out of reach: a server that is gone (or a drive that sleeps) must not hold up
 * the start, which waits for the list.
 */
export const LIST_STAT_LIMIT_MS = 2000

/**
 * The file's stamp, null when it is not there, or 'late' when it has not
 * answered within LIST_STAT_LIMIT_MS. A volume (drive or share) that did not answer is noted
 * in `dead` and not asked again in the same list: the question still going
 * holds a thread of Node's file system pool.
 */
async function stampWithin(path: string, dead: Set<string>): Promise<FileStamp | null | 'late'> {
  const volume = volumeOf(path)
  if (volume !== null && dead.has(volume)) return 'late'
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), LIST_STAT_LIMIT_MS)
  })
  const result = await Promise.race([stampNow(path), late])
  clearTimeout(timer)
  if (result !== 'late') return result
  if (volume !== null) dead.add(volume)
  return 'late'
}

/** A hash that is watched: `signal` ends it, `alive` is called whenever the file answered. */
interface HashWatch {
  signal: AbortSignal
  alive(): void
}

/** The SHA-256 of the file's bytes, as hex; null when it cannot be read. */
async function hashFile(path: string, watch?: HashWatch): Promise<string | null> {
  try {
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(path, { signal: watch?.signal })) {
      watch?.alive()
      hash.update(chunk as Buffer)
    }
    return hash.digest('hex')
  } catch {
    return null
  }
}

/** The file is still as `stamp` says (checked before and after it is hashed); its hash, else null. */
async function hashIfStill(path: string, stamp: FileStamp, watch?: HashWatch): Promise<string | null> {
  const before = await stampNow(path)
  watch?.alive()
  if (!before || !sameStamp(before, stamp) || before.size > MAX_FILE_BYTES) return null
  const sha256 = await hashFile(path, watch)
  const after = await stampNow(path)
  return sha256 !== null && after && sameStamp(after, stamp) ? sha256 : null
}

/**
 * `hashIfStill` for the list, which the start waits for: 'late' when the
 * file's bytes stop coming for HASH_STALL_MS, or take longer than
 * HASH_TOTAL_MS in all (a share that is slow or gone). Its volume is then
 * given up for the rest of the list (`dead`), as in `stampWithin`.
 */
async function hashWithin(path: string, stamp: FileStamp, dead: Set<string>): Promise<string | null | 'late'> {
  const reading = new AbortController()
  let giveUp!: (late: 'late') => void
  const late = new Promise<'late'>((resolve) => (giveUp = resolve))
  let stall: ReturnType<typeof setTimeout> | undefined
  const alive = (): void => {
    clearTimeout(stall)
    if (!reading.signal.aborted) stall = setTimeout(() => giveUp('late'), limits.hashStallMs)
  }
  const total = setTimeout(() => giveUp('late'), limits.hashTotalMs)
  alive()
  const result = await Promise.race([hashIfStill(path, stamp, { signal: reading.signal, alive }), late])
  // Ends a read that is still going; one that is done is not touched.
  reading.abort()
  clearTimeout(stall)
  clearTimeout(total)
  const volume = volumeOf(path)
  if (result === 'late' && volume !== null) dead.add(volume)
  return result
}

/** The sources of a meta.json; null unless each is well formed and named once. */
function validSources(x: unknown): SourceEntry[] | null {
  if (!Array.isArray(x)) return null
  const sources: SourceEntry[] = []
  for (let i = 0; i < x.length; i++) {
    const entry: unknown = x[i]
    if (!isRecord(entry)) return null
    const { id, file, size } = entry
    if (typeof id !== 'string' || !SHA256.test(id) || typeof file !== 'string' || !SOURCE_FILE.test(file)) return null
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) return null
    if (sources.some((s) => s.id === id || s.file === file)) return null
    sources.push({ id, file, size })
  }
  return sources
}

/** The note of a save (noteSave); undefined when there is none, or none that can be trusted. */
function validSaved(x: unknown): SavedNote | undefined {
  if (!isRecord(x) || !isStamp(x.stamp) || typeof x.size !== 'number' || !Number.isSafeInteger(x.size)) return undefined
  return { stamp: { size: x.stamp.size, mtimeMs: x.stamp.mtimeMs, ino: x.stamp.ino }, size: x.size }
}

function validMeta(x: unknown): Meta | null {
  if (!isRecord(x) || x.version !== 1) return null
  const { path, stamp, sha256, writable, createdAt, updatedAt, truncated } = x
  if (typeof path !== 'string' || !isDocumentPathShape(path) || !isStamp(stamp)) return null
  if (typeof sha256 !== 'string' || !SHA256.test(sha256) || typeof writable !== 'boolean') return null
  if (!isTime(createdAt) || !isTime(updatedAt) || typeof truncated !== 'boolean') return null
  const sources = x.sources === undefined ? undefined : validSources(x.sources)
  if (sources === null) return null
  const saved = validSaved(x.saved)
  return {
    version: 1,
    path,
    stamp: { size: stamp.size, mtimeMs: stamp.mtimeMs, ino: stamp.ino },
    sha256,
    writable,
    createdAt,
    updatedAt,
    truncated,
    ...(sources === undefined ? {} : { sources }),
    ...(saved === undefined ? {} : { saved })
  }
}

/** The bytes the sources beside a log take. */
const sourceBytes = (meta: Meta): number => (meta.sources ?? []).reduce((sum, s) => sum + s.size, 0)

const sha256Of = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

const isMissing = (error: unknown): boolean => isRecord(error) && error.code === 'ENOENT'

/**
 * Whether the log's `discarded` marker is there: 'unknown' when that
 * cannot be told now (a passing EPERM, too many open files).
 */
async function discardMark(dir: string): Promise<'yes' | 'no' | 'unknown'> {
  try {
    await fsp.lstat(join(dir, DISCARDED))
    return 'yes'
  } catch (error) {
    return isMissing(error) ? 'no' : 'unknown'
  }
}

/**
 * Taken as discarded unless known not to be: such a log is not read or
 * written. It is only ever removed when its marker is known to be there.
 */
const isDiscarded = async (dir: string): Promise<boolean> => (await discardMark(dir)) !== 'no'

async function readMeta(dir: string): Promise<Meta | null> {
  try {
    if (await isDiscarded(dir)) return null
    return validMeta(JSON.parse(await fsp.readFile(join(dir, META_FILE), 'utf8')))
  } catch {
    return null
  }
}

const writeMeta = (dir: string, meta: Meta): void => writeJsonAtomic(join(dir, META_FILE), meta)

/**
 * The lines of a log; a last line cut short (no line break, and not JSON)
 * is left out. Null when there is no log, or one larger than a log can be.
 */
async function readLines(dir: string): Promise<string[] | null> {
  const file = join(dir, LOG_FILE)
  try {
    const info = await fsp.stat(file)
    if (!info.isFile() || info.size > limits.maxLogBytes + limits.maxLineBytes) return null
    const parts = (await fsp.readFile(file, 'utf8')).split('\n')
    const last = parts.pop() ?? ''
    if (last !== '') {
      try {
        JSON.parse(last)
        parts.push(last)
      } catch {
        // Cut short by a crash as it was written.
      }
    }
    return parts
  } catch {
    return null
  }
}

/** Runs the jobs of one log one after the other, in the order they were asked for. */
const queues = new Map<string, Promise<unknown>>()
function serial<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const run = (queues.get(id) ?? Promise.resolve()).then(fn, fn)
  const tail = run.catch(() => {})
  queues.set(id, tail)
  void tail.then(() => {
    if (queues.get(id) === tail) queues.delete(id)
  })
  return run
}

/** How many log folders there are, those in `except` not counted. */
async function countLogs(except: string[]): Promise<number> {
  let names: string[]
  try {
    names = (await fsp.readdir(recoveryRoot())).filter((name) => ID.test(name) && !except.includes(name))
  } catch {
    return 0
  }
  let count = 0
  // A folder that can never be offered and is old does not count: it goes at the next list.
  for (const name of names) if (!(await isDeadLog(name, join(recoveryRoot(), name)))) count++
  return count
}

/** A folder that can never be offered is removed once nothing in it changed for this long (30 days). */
export const DEAD_LOG_AGE_MS = 30 * 24 * 60 * 60 * 1000

/** When anything in the folder last changed (the folder, meta.json, the log); 0 when that cannot be told. */
async function lastChanged(dir: string): Promise<number> {
  let latest = 0
  for (const path of [dir, join(dir, META_FILE), join(dir, LOG_FILE)]) {
    try {
      latest = Math.max(latest, (await fsp.lstat(path)).mtimeMs)
    } catch {
      // Not there.
    }
  }
  return latest
}

/** The meta of folder `dir`; 'broken' when meta.json is missing or no valid meta, null when it cannot be read now. */
async function metaState(dir: string): Promise<Meta | 'broken' | null> {
  let text: string
  try {
    text = await fsp.readFile(join(dir, META_FILE), 'utf8')
  } catch (error) {
    return isMissing(error) ? 'broken' : null
  }
  try {
    return validMeta(JSON.parse(text)) ?? 'broken'
  } catch {
    return 'broken'
  }
}

/** How much of a log `logState` reads to find its first line break. */
const LOG_HEAD_BYTES = 64 * 1024

/**
 * What the log of folder `dir` holds, as `readLines` would take it, without
 * reading it through: 'none' when there is no log (or none a log can be),
 * 'empty' when it has no line, 'lines' when it has one; null when it cannot
 * be read now. Only its head is read, unless its first line is longer.
 */
async function logState(dir: string): Promise<'none' | 'empty' | 'lines' | null> {
  const file = join(dir, LOG_FILE)
  let handle: fsp.FileHandle | null = null
  try {
    const info = await fsp.stat(file)
    if (!info.isFile() || info.size > limits.maxLogBytes + limits.maxLineBytes) return 'none'
    if (info.size === 0) return 'empty'
    handle = await fsp.open(file, 'r')
    const head = Buffer.alloc(Math.min(info.size, LOG_HEAD_BYTES))
    const { bytesRead } = await handle.read(head, 0, head.length, 0)
    if (head.subarray(0, bytesRead).includes(0x0a)) return 'lines'
    if (info.size > bytesRead) {
      const lines = await readLines(dir)
      return lines === null ? null : lines.length > 0 ? 'lines' : 'empty'
    }
    try {
      // One line with no break after it: kept when it is whole (see readLines).
      JSON.parse(head.subarray(0, bytesRead).toString('utf8'))
      return 'lines'
    } catch {
      return 'empty'
    }
  } catch (error) {
    return isMissing(error) ? 'none' : null
  } finally {
    await handle?.close().catch(() => {})
  }
}

/**
 * True for a log folder that can never be offered (meta.json broken or
 * missing, no log, or an empty log that is not marked truncated: a crash
 * before the first edit was written), that this run's page did not begin,
 * and in which nothing changed for DEAD_LOG_AGE_MS. A folder whose time,
 * meta.json or log cannot be read now is not; a log is not read through.
 */
async function isDeadLog(name: string, dir: string): Promise<boolean> {
  if (pageLogs.has(name)) return false
  // The age first: it is cheap, and a young folder is never read through.
  const changed = await lastChanged(dir)
  if (changed === 0 || Date.now() - changed <= DEAD_LOG_AGE_MS) return false
  if ((await discardMark(dir)) !== 'no') return false
  const meta = await metaState(dir)
  if (meta === null) return false
  if (meta === 'broken') return true
  const log = await logState(dir)
  return log === 'none' || (log === 'empty' && !meta.truncated)
}

/**
 * Begins the log `meta.id` afresh (an old one of that id is dropped) for
 * `meta.path`, which the page must be allowed to read, and which must still
 * be as `meta.stamp` says (else the edits would not apply to its bytes).
 * `meta.replaces` names a log this one takes the place of (a restored
 * offer's, removed once this one is on disk): it is not counted against
 * MAX_LOGS. False when refused, or when it could not be written (nothing is
 * left then).
 */
export function recoveryStart(meta: unknown): Promise<boolean> {
  if (!isRecord(meta)) return Promise.resolve(false)
  const { id, path, stamp, replaces } = meta
  const dir = folderOf(id)
  // A file on a network share counts as one on a drive: the allow list,
  // asked before any file system call, holds a share path only when the
  // user opened it.
  if (dir === null || typeof path !== 'string' || !isDocumentPathShape(path) || !isAllowed(path) || !isStamp(stamp)) {
    return Promise.resolve(false)
  }
  if (replaces !== undefined && folderOf(replaces) === null) return Promise.resolve(false)
  const logId = id as string
  const except = replaces === undefined ? [logId] : [logId, replaces as string]
  if (closing) return Promise.resolve(false)
  // Known before the file is hashed: a quit meanwhile removes what this start makes.
  pageLogs.add(logId)
  return serial(logId, async () => {
    const sha256 = await hashIfStill(path, stamp)
    if (sha256 === null || closing) return false
    if ((await countLogs(except)) >= MAX_LOGS) {
      console.error('There are too many recovery logs; this document is not recorded.')
      return false
    }
    try {
      // A discarded log of this id, its marker too, must be gone first.
      await removeTree(dir, RETRIES)
      await fsp.mkdir(dir, { recursive: true })
      const now = Date.now()
      writeMeta(dir, {
        version: 1,
        path,
        stamp: { size: stamp.size, mtimeMs: stamp.mtimeMs, ino: stamp.ino },
        sha256,
        writable: isWriteAllowed(path),
        createdAt: now,
        updatedAt: now,
        truncated: false
      })
      await fsp.writeFile(join(dir, LOG_FILE), '')
    } catch {
      await discard(dir)
      return false
    }
    if (closing) {
      // The quit came while the log was made: it goes as the page's others did.
      await discard(dir)
      return false
    }
    // Restored, its offer's log is of this page too: at a quit on the page's
    // word it goes (if it is still there, the new log could not take its lines).
    if (replaces !== undefined) pageLogs.add(replaces as string)
    return true
  })
}

/** Marks the log as not complete: it takes no more lines and is never offered for replay. */
function stopLog(dir: string, meta: Meta): void {
  try {
    writeMeta(dir, { ...meta, truncated: true, updatedAt: Date.now() })
  } catch {
    // The log stays as it is; the next append is refused again.
  }
  console.error('A recovery log could not take more edits; it is not recorded any further.')
}

/**
 * Appends `lines` (strings without line breaks) to log `id`, all of them or
 * none, and syncs the file. False when nothing was written: the log was
 * never started or is stopped, or a line is too long or the log would grow
 * too large (then the log is stopped).
 */
export function recoveryAppend(id: unknown, lines: unknown): Promise<boolean> {
  const dir = folderOf(id)
  if (dir === null || !Array.isArray(lines)) return Promise.resolve(false)
  const list: string[] = []
  // Indexed: `for of` would read the holes of a sparse array as undefined too, but this says so.
  for (let i = 0; i < lines.length; i++) {
    const line: unknown = lines[i]
    if (typeof line !== 'string' || line.includes('\n') || line.includes('\r')) return Promise.resolve(false)
    list.push(line)
  }
  return serial(id as string, async () => {
    if (closing) return false
    const meta = await readMeta(dir)
    if (!meta || meta.truncated) return false
    let size: number
    try {
      size = (await fsp.stat(join(dir, LOG_FILE))).size
    } catch {
      return false
    }
    if (list.length === 0) return true
    // A loop, not Math.max(...): a restored history can be a very long list.
    let longest = 0
    let total = 0
    for (const line of list) {
      const bytes = Buffer.byteLength(line, 'utf8')
      longest = Math.max(longest, bytes)
      total += bytes + 1
    }
    if (longest > limits.maxLineBytes || size + sourceBytes(meta) + total > limits.maxLogBytes) {
      stopLog(dir, meta)
      return false
    }
    try {
      const handle = await fsp.open(join(dir, LOG_FILE), 'a')
      try {
        await handle.writeFile(`${list.join('\n')}\n`, 'utf8')
        await handle.sync()
      } finally {
        await handle.close()
      }
    } catch {
      // Part of the lines may be on disk: the log has a gap from here on.
      stopLog(dir, meta)
      return false
    }
    try {
      writeMeta(dir, { ...meta, updatedAt: Date.now() })
    } catch {
      // Only the time is older; the lines are on disk.
    }
    return true
  })
}

/** How long a save's answer to the page waits for the note in the log. */
const SAVE_NOTE_LIMIT_MS = 1000

/**
 * For a save of the document of log `id` to `path`, called as it begins; the
 * function it returns is given the written file's stamp, before the page
 * hears of the save. It notes in meta.json that the edits logged so far are
 * in that file. The page makes no edit until it has heard (the save flow
 * holds the document's queue), so all of them are; one that comes later makes
 * the log longer than noted, and it is offered again. Nothing is noted for a
 * log this page did not begin, one of another file (Save As), or a stopped
 * one; nor, so that a save never waits long, when the log is busy (its file
 * still being hashed) for SAVE_NOTE_LIMIT_MS. Never rejects.
 */
export function noteSave(id: unknown, path: unknown): (stamp: FileStamp) => Promise<void> {
  const dir = folderOf(id)
  if (dir === null || typeof path !== 'string' || !pageLogs.has(id as string)) return async () => {}
  return async (stamp) => {
    // Once the page has heard, more edits may come: a note then would be wrong.
    let heard = false
    const noted = serial(id as string, async () => {
      if (heard || closing) return
      const meta = await readMeta(dir)
      if (!meta || meta.truncated || meta.path !== path) return
      const { size } = await fsp.stat(join(dir, LOG_FILE))
      if (!heard) writeMeta(dir, { ...meta, saved: { stamp, size } })
    }).catch(() => {
      // Without the note the log is offered, as one whose file has changed.
    })
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      noted,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, SAVE_NOTE_LIMIT_MS)
      })
    ])
    clearTimeout(timer)
    heard = true
  }
}

/** Every edit of the log is in its file, which is still as that save left it (`now`). */
async function isSaved(dir: string, meta: Meta, now: FileStamp): Promise<boolean> {
  if (!meta.saved || meta.truncated || !sameStamp(now, meta.saved.stamp)) return false
  try {
    return (await fsp.stat(join(dir, LOG_FILE))).size === meta.saved.size
  } catch {
    return false
  }
}

/**
 * Keeps the bytes of source `sourceId` beside log `id` (see the top of this
 * file). They must be the source's: their SHA-256 is `sourceId`. True when
 * they are kept, also when they were already; false when refused (the log
 * was never started or is stopped, the hash is not theirs, it holds
 * MAX_SOURCES already), or when they would make the log too large or could
 * not be written, in which case the log is stopped. Bytes larger than a log
 * may be are not hashed. The file is written whole (a temp file, synced, renamed)
 * before meta.json names it.
 */
export function recoveryAddSource(id: unknown, sourceId: unknown, bytes: unknown): Promise<boolean> {
  const dir = folderOf(id)
  if (dir === null || typeof sourceId !== 'string' || !SHA256.test(sourceId) || !(bytes instanceof Uint8Array)) {
    return Promise.resolve(false)
  }
  // Checked before the bytes are hashed: such bytes never fit, whatever they are.
  const tooLarge = bytes.length > limits.maxLogBytes
  if (!tooLarge && sha256Of(bytes) !== sourceId) return Promise.resolve(false)
  return serial(id as string, async () => {
    if (closing) return false
    const meta = await readMeta(dir)
    if (!meta || meta.truncated) return false
    if (tooLarge) {
      stopLog(dir, meta)
      return false
    }
    const sources = meta.sources ?? []
    if (sources.some((s) => s.id === sourceId)) return true
    if (sources.length >= MAX_SOURCES) return false
    let size: number
    try {
      size = (await fsp.stat(join(dir, LOG_FILE))).size
    } catch {
      return false
    }
    if (size + sourceBytes(meta) + bytes.length > limits.maxLogBytes) {
      stopLog(dir, meta)
      return false
    }
    const file = `src-${sources.length}.pdf`
    const temp = join(dir, `${file}.tmp`)
    try {
      const handle = await fsp.open(temp, 'w')
      try {
        await handle.writeFile(bytes)
        await handle.sync()
      } finally {
        await handle.close()
      }
      await fsp.rename(temp, join(dir, file))
      writeMeta(dir, { ...meta, sources: [...sources, { id: sourceId, file, size: bytes.length }], updatedAt: Date.now() })
    } catch {
      await fsp.rm(temp, { force: true }).catch(() => {})
      stopLog(dir, meta)
      return false
    }
    return true
  })
}

/**
 * The bytes of source `sourceId` kept beside log `id`, read back only when
 * their size and SHA-256 are still what they were kept with; null when
 * there is no such log or source, or the file changed or cannot be read.
 */
export function recoveryReadSource(id: unknown, sourceId: unknown): Promise<Uint8Array | null> {
  const dir = folderOf(id)
  if (dir === null || typeof sourceId !== 'string' || !SHA256.test(sourceId)) return Promise.resolve(null)
  return serial(id as string, async () => {
    const entry = (await readMeta(dir))?.sources?.find((s) => s.id === sourceId)
    if (!entry) return null
    const bytes = await readBounded(join(dir, entry.file), entry.size)
    return bytes instanceof Uint8Array && sha256Of(bytes) === sourceId ? bytes : null
  })
}

/**
 * The page stops log `id` (an append it sent failed, or an edit went
 * missing): it is marked as not complete, so it is never replayed.
 */
export function recoveryStop(id: unknown): Promise<void> {
  const dir = folderOf(id)
  if (dir === null) return Promise.resolve()
  return serial(id as string, async () => {
    const meta = await readMeta(dir)
    if (meta && !meta.truncated) stopLog(dir, meta)
  })
}

/** Marks the folder as discarded (see the top of this file), then removes it as far as it can. */
async function discard(dir: string): Promise<void> {
  try {
    await fsp.rename(join(dir, META_FILE), join(dir, DISCARDED))
  } catch (error) {
    if (!isMissing(error)) await fsp.writeFile(join(dir, DISCARDED), '').catch(() => {})
  }
  await removeTree(dir, RETRIES).catch(() => {
    // Removed at a later list or start; never offered again until then.
  })
}

function discardSync(dir: string): void {
  try {
    renameSync(join(dir, META_FILE), join(dir, DISCARDED))
  } catch (error) {
    if (!isMissing(error)) {
      try {
        writeFileSync(join(dir, DISCARDED), '')
      } catch {
        // The log is offered at the next start; the user can let it go then.
      }
    }
  }
  try {
    removeTreeSync(dir, RETRIES)
  } catch {
    // Removed at a later list or start.
  }
}

/** Removes log `id`, its side files too (nothing for an id that is not one). */
export function recoveryClear(id: unknown): Promise<void> {
  const dir = folderOf(id)
  if (dir === null) return Promise.resolve()
  return serial(id as string, async () => {
    pageLogs.delete(id as string)
    await discard(dir)
  })
}

/** The lines of log `id` (see `readLines`) and the ids of its sources; null when there is no such log. */
export function recoveryRead(id: unknown): Promise<RecoveryLog | null> {
  const dir = folderOf(id)
  if (dir === null) return Promise.resolve(null)
  return serial(id as string, async () => {
    const meta = await readMeta(dir)
    const lines = meta ? await readLines(dir) : null
    return meta && lines ? { lines, sources: (meta.sources ?? []).map((s) => s.id) } : null
  })
}

/**
 * The logs on disk, the most recently written first. A folder whose
 * meta.json is broken, or a log without a line, is left out, and removed
 * once nothing in it changed for DEAD_LOG_AGE_MS (see isDeadLog). A log is applicable when it is complete and its file is still there
 * (one that does not answer in time, see `stampWithin` and `hashWithin`, is
 * offered as out of reach: its log stays for a later start),
 * as it was when the log began (stamp and hash); the file then becomes
 * readable for the page again, and writable when it was then. A log whose
 * edits were all saved into its file (`noteSave`) is removed instead.
 */
export async function recoveryList(): Promise<RecoveryOffer[]> {
  let names: string[]
  try {
    names = await fsp.readdir(recoveryRoot())
  } catch {
    return []
  }
  const offers: RecoveryOffer[] = []
  /** Volumes that did not answer in this list (see stampWithin). */
  const dead = new Set<string>()
  for (const name of names) {
    const dir = folderOf(name)
    if (dir === null) continue
    try {
      if (!(await fsp.lstat(dir)).isDirectory()) continue
    } catch {
      continue
    }
    const offer = await serial(name, async (): Promise<RecoveryOffer | null> => {
      const mark = await discardMark(dir)
      if (mark === 'yes') {
        // A discard that could not remove the folder then.
        await removeTree(dir, RETRIES).catch(() => {})
      }
      // Unknown: neither offered nor removed now; the next start tells.
      if (mark !== 'no') return null
      const meta = await readMeta(dir)
      const lines = meta ? await readLines(dir) : null
      if (!meta || lines === null || (lines.length === 0 && !meta.truncated)) {
        // Never to be offered: removed once it is old (it would count against MAX_LOGS for good).
        if (await isDeadLog(name, dir)) await removeTree(dir, RETRIES).catch(() => {})
        return null
      }
      let reason: RecoveryOffer['reason'] = null
      if (meta.truncated) reason = 'truncated'
      else {
        const now = await stampWithin(meta.path, dead)
        if (now === 'late') reason = 'unreachable'
        else if (!now) reason = 'missing'
        else if (await isSaved(dir, meta, now)) {
          await discard(dir)
          return null
        } else if (!sameStamp(now, meta.stamp)) reason = 'changed'
        else {
          const sha256 = await hashWithin(meta.path, meta.stamp, dead)
          if (sha256 !== meta.sha256) reason = sha256 === 'late' ? 'unreachable' : 'changed'
        }
      }
      if (reason === null) {
        allowPath(meta.path)
        if (meta.writable) allowWrite(meta.path)
      }
      return {
        id: name,
        path: meta.path,
        name: basename(meta.path),
        stamp: meta.stamp,
        updatedAt: meta.updatedAt,
        actions: lines.length,
        applicable: reason === null,
        reason
      }
    })
    if (offer) offers.push(offer)
  }
  return offers.sort((a, b) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1))
}

/** The page went away (reloaded, crashed): the logs it began are kept for the next one to offer. */
export function forgetPageLogs(): void {
  pageLogs.clear()
}

/**
 * The app closes and the logs the page began are of no more use: it had no
 * unsaved changes (the documents are clean, an edit undone, say), or the user
 * answered the page's question about them (saved, or closed without saving).
 */
export function clearPageLogsSync(): void {
  closing = true
  for (const id of pageLogs) {
    const dir = folderOf(id)
    if (dir !== null) discardSync(dir)
  }
  pageLogs.clear()
}
