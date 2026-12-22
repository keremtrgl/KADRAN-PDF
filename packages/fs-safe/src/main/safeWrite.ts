import { randomBytes } from 'node:crypto'
import { realpath as realpathJs, type BigIntStats } from 'node:fs'
import * as fsp from 'node:fs/promises'
import type { FileHandle } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { promisify } from 'node:util'
import type { FileStamp, SaveErrorCode, SaveResult } from '../core/types'
import { TRANSIENT_FS_ERRORS } from './jsonStore'

/**
 * Crash-safe PDF writes. The bytes go to a temp file next to the target,
 * which is flushed and then renamed over the target. The replacement is
 * atomic, though possibly not yet durable: the temp file's content is on
 * disk before the rename, but the folder entry is not flushed (Windows has
 * no folder fsync), so after a power cut the disk holds either the old file
 * or the new one, whole, never a mix. Before writing, the target is compared
 * with the stamp it had when it was read, so a change made by another
 * program is never overwritten unasked.
 *
 * There is no lock per path here: two saves of one file at once both run.
 * The renderer saves one tab at a time (Task 7/8 serialize per tab).
 *
 * With `ifExists: 'suffix'` nothing at a name is ever replaced. The temp
 * file is written and flushed first, then given the target's name or the
 * first free `name (n).ext` by a hard link, which fails with EEXIST when the
 * name is taken (no-replace, atomic on NTFS); the temp name is then removed.
 * Two saves cannot get the same name, and another program's file is never
 * overwritten. A crash between the link and the removal leaves the temp
 * name behind, a second name of the saved file, which a later save of the
 * same target removes after an hour.
 *
 * A volume that cannot hard-link (FAT32/exFAT, some network shares; they
 * report it with various codes, EISDIR among them, so it is told by a link
 * that fails, not with EEXIST, where a stat sees nothing) falls back, from
 * that name on, to a placeholder: the name is reserved
 * by creating an empty file exclusively (`wx`), and the temp file is renamed
 * over it only while it is still that empty file (same file index, size 0),
 * checked again just before the rename; otherwise it is left alone and the
 * next number is tried. A small window remains on this path: a program that
 * writes into the placeholder between that last check and the rename (or
 * between the rename's retries) loses what it wrote. A crash on this path
 * can leave an empty (0-byte) placeholder behind.
 */

type Stats = {
  size: bigint
  mtimeMs: bigint
  mtimeNs: bigint
  ino: bigint
  mode: bigint
  /** The volume; real stats have it, test doubles may not. */
  dev?: bigint
  isFile(): boolean
}

/** What `writeFileSafely` needs of the file system; tests replace single calls. */
export interface SafeSaveFs {
  /** `stat(path, { bigint: true })`. */
  stat(path: string): Promise<Stats>
  /** Creates the temp file; fails with EEXIST when it exists already. */
  open(path: string): Promise<FileHandle>
  /** Writes all of `bytes`. */
  write(handle: FileHandle, bytes: Uint8Array): Promise<void>
  fsync(handle: FileHandle): Promise<void>
  close(handle: FileHandle): Promise<void>
  /** Copies a small file or NTFS stream (`file:stream`) whole. */
  copyStream(from: string, to: string): Promise<void>
  rename(from: string, to: string): Promise<void>
  /** Removes a file; no error when it is gone. */
  rm(path: string): Promise<void>
  readdir(dir: string): Promise<string[]>
  /**
   * Reads a whole file (for `verify`). Optional, so a double written before
   * it existed still type-checks; node's readFile stands in when it is missing.
   */
  readFile?(path: string): Promise<Uint8Array>
  /**
   * Gives the file `from` the second name `to`; fails with EEXIST when `to`
   * exists (`ifExists: 'suffix'`). Optional, as readFile; without it the
   * placeholder way is used.
   */
  link?(from: string, to: string): Promise<void>
  /**
   * The path with every link resolved (fs.realpath). Optional, as readFile;
   * without it a target is written as it is named.
   */
  realpath?(path: string): Promise<string>
}

/** Larger "streams" than this are not copied: a Zone.Identifier is a few lines. */
const MAX_STREAM_BYTES = 64 * 1024

export const nodeSafeSaveFs: SafeSaveFs = {
  stat: (path) => fsp.stat(path, { bigint: true }),
  open: (path) => fsp.open(path, 'wx'),
  write: (handle, bytes) => handle.writeFile(bytes),
  fsync: (handle) => handle.sync(),
  close: (handle) => handle.close(),
  // fs.copyFile cannot read an NTFS stream (EINVAL); reading and writing can.
  copyStream: async (from, to) => {
    const bytes = await fsp.readFile(from)
    if (bytes.length <= MAX_STREAM_BYTES) await fsp.writeFile(to, bytes)
  },
  rename: (from, to) => fsp.rename(from, to),
  rm: (path) => fsp.rm(path, { force: true }),
  readdir: (dir) => fsp.readdir(dir),
  readFile: (path) => fsp.readFile(path),
  link: (from, to) => fsp.link(from, to),
  // Node's JavaScript realpath, which follows links part by part. The native
  // one (fs.promises.realpath) would also turn a mapped drive into its UNC path.
  realpath: promisify(realpathJs)
}

/**
 * The waits between the tries of a rename that failed transiently (ms): six
 * tries over about 1.5 s, for a virus scanner or indexer that holds the file
 * for a moment. A program that keeps the file open outlasts them: 'locked'.
 */
export const RENAME_RETRY_DELAYS_MS: readonly number[] = [50, 100, 200, 400, 800]

/** Temp files of an interrupted save older than this are removed by the next save of the same file. */
const LEFTOVER_AGE_MS = 60 * 60 * 1000

/** Where a PDF's header may start: readers accept up to 1024 bytes of junk before it. */
const HEADER_WINDOW = 1024
const PDF_HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d] // '%PDF-'

/**
 * True when `bytes` carry a PDF header near the start. A backstop: empty
 * bytes (a buffer that was transferred away) or anything else that is not a
 * PDF must never replace the user's file.
 */
export function looksLikePdf(bytes: Uint8Array): boolean {
  const last = Math.min(bytes.length, HEADER_WINDOW) - PDF_HEADER.length
  for (let start = 0; start <= last; start++) {
    if (PDF_HEADER.every((byte, i) => bytes[start + i] === byte)) return true
  }
  return false
}

const errorCode = (error: unknown): string | undefined => (error as NodeJS.ErrnoException | null)?.code

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * A file name may have 255 characters; the temp name adds 16 (`~`, `.`, six
 * hex digits, `.pdfsave`). Longer names are cut to their first 200.
 */
const LONG_NAME = 230
const SHORT_STEM = 200

/** The part of a temp name before its suffix: `~<name>`, `<name>` cut short when it is long. */
function tempStem(target: string): string {
  const name = basename(target)
  if (name.length <= LONG_NAME) return `~${name}`
  // Never cut a surrogate pair in half.
  const end = /[\uD800-\uDBFF]/.test(name[SHORT_STEM - 1]) ? SHORT_STEM - 1 : SHORT_STEM
  return `~${name.slice(0, end)}`
}

/** `.<6 hex>.pdfsave`, the end of every temp name; always 15 characters. */
const TEMP_SUFFIX = /^\.[0-9a-f]{6}\.pdfsave$/
const TEMP_SUFFIX_LENGTH = 15

/** `~<name>.<6 hex>.pdfsave` in the target's folder. */
function tempPathFor(target: string): string {
  return join(dirname(target), `${tempStem(target)}.${randomBytes(3).toString('hex')}.pdfsave`)
}

async function removeQuietly(fs: SafeSaveFs, path: string): Promise<void> {
  try {
    await fs.rm(path)
  } catch {
    // Best effort: a leftover is removed by a later save (removeLeftovers).
  }
}

/** Creates the temp file, with a second name should the first exist (a leftover). */
async function openTemp(
  fs: SafeSaveFs,
  target: string
): Promise<{ temp: string; handle: FileHandle } | { code: SaveErrorCode }> {
  for (let attempt = 0; ; attempt++) {
    const temp = tempPathFor(target)
    try {
      return { temp, handle: await fs.open(temp) }
    } catch (error) {
      const code = errorCode(error)
      if (code === 'EEXIST' && attempt === 0) continue
      if (code === 'EACCES' || code === 'EPERM') return { code: 'no-permission' }
      return { code: code === 'ENOSPC' ? 'disk-full' : 'failed' }
    }
  }
}

/** Writes, flushes and closes the temp file. Null when that worked. */
async function writeTemp(fs: SafeSaveFs, handle: FileHandle, bytes: Uint8Array): Promise<SaveErrorCode | null> {
  const codeOf = (error: unknown): SaveErrorCode => (errorCode(error) === 'ENOSPC' ? 'disk-full' : 'failed')
  try {
    await fs.write(handle, bytes)
    await fs.fsync(handle)
  } catch (error) {
    try {
      await fs.close(handle)
    } catch {
      // The write's error is the one to report.
    }
    return codeOf(error)
  }
  try {
    await fs.close(handle)
  } catch (error) {
    return codeOf(error)
  }
  return null
}

/**
 * Carries the target's Mark-of-the-Web (its `Zone.Identifier` stream, set on
 * downloaded files) over to the temp file, so the saved file still warns
 * like the one it replaces. Best effort: most files have none.
 */
async function keepZoneIdentifier(fs: SafeSaveFs, target: string, temp: string): Promise<void> {
  try {
    await fs.copyStream(`${target}:Zone.Identifier`, `${temp}:Zone.Identifier`)
  } catch {
    // No such stream, or a file system without streams.
  }
}

/** Renames the temp file over the target, retrying transient failures. Null when that worked. */
async function renameWithRetry(
  fs: SafeSaveFs,
  from: string,
  to: string,
  delays: readonly number[]
): Promise<SaveErrorCode | null> {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(from, to)
      return null
    } catch (error) {
      const code = errorCode(error)
      if (code === undefined || !TRANSIENT_FS_ERRORS.has(code)) return 'failed'
      if (attempt >= delays.length) return 'locked'
      await sleep(delays[attempt])
    }
  }
}

/**
 * True when the temp file holds exactly `bytes`; a read that fails counts as
 * a mismatch. With an injected fs that has no readFile, node's readFile reads
 * the real disk at `temp`.
 */
async function readsBack(fs: SafeSaveFs, temp: string, bytes: Uint8Array): Promise<boolean> {
  try {
    const read = await (fs.readFile ?? fsp.readFile)(temp)
    return Buffer.from(read.buffer, read.byteOffset, read.byteLength).equals(bytes)
  } catch {
    return false
  }
}

/** How many names `ifExists: 'suffix'` tries by default: the target, then ` (2)` to ` (999)`. */
export const DEFAULT_MAX_SUFFIX = 999

/**
 * Splits a path into its folder part (kept as it is) and its name, without
 * the trailing dots and spaces Windows drops.
 */
function splitName(target: string): { folder: string; name: string } {
  const cut = Math.max(target.lastIndexOf('/'), target.lastIndexOf('\\')) + 1
  const name = target.slice(cut)
  return { folder: target.slice(0, cut), name: name.replace(/[. ]+$/, '') || name }
}

/**
 * `target` with ` (n)` before its extension: `C:\o\a.pdf`, 2 → `C:\o\a (2).pdf`;
 * a name without an extension (or one that starts with its only dot) gets it
 * at the end: `a` → `a (2)`. The folder part is kept as it is. Trailing dots
 * and spaces are dropped first, as Windows drops them when it creates the
 * file (`a.pdf.` → `a (2).pdf`), so the path returned is the file's.
 */
export function suffixedName(target: string, n: number): string {
  const { folder, name } = splitName(target)
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return `${folder}${name} (${n})`
  return `${folder}${name.slice(0, dot)} (${n})${name.slice(dot)}`
}

/** The name 'suffix' tries first: the target, without trailing dots and spaces (see suffixedName). */
function firstName(target: string): string {
  const { folder, name } = splitName(target)
  return `${folder}${name}`
}

/** How one try at a name ended: placed there, the name is taken, or an error to report. */
type Attempt = 'placed' | 'taken' | SaveErrorCode

/**
 * A create (link or placeholder) at `path` failed with `code`, not EEXIST.
 * The name is taken when something can be seen there (a folder, a file in
 * use); otherwise the error is the save's, so a folder that cannot be written
 * to ends the save at once instead of trying every number.
 */
async function createFailure(fs: SafeSaveFs, path: string, code: string | undefined): Promise<Attempt> {
  try {
    await fs.stat(path)
    return 'taken'
  } catch {
    // Nothing to be seen there: the create's own error stands.
  }
  if (code === 'EACCES' || code === 'EPERM') return 'no-permission'
  return code === 'ENOSPC' ? 'disk-full' : 'failed'
}

/**
 * Gives the temp file the name `path` by a hard link. EEXIST: the name is
 * taken. EBUSY is tried again after each of `delays`, as a rename is. Any
 * other error is judged by what a stat sees at the name, not by its code
 * (FAT32/exFAT report EISDIR, shares other codes): something there means
 * this name is taken, and links stay on for the next one; nothing there
 * means this volume cannot link ('no-link': the placeholder way is used from
 * here on, and its own create reports a folder that cannot be written to).
 */
async function linkAt(
  fs: SafeSaveFs,
  link: NonNullable<SafeSaveFs['link']>,
  temp: string,
  path: string,
  delays: readonly number[]
): Promise<'placed' | 'taken' | 'no-link'> {
  for (let attempt = 0; ; attempt++) {
    try {
      await link(temp, path)
      return 'placed'
    } catch (error) {
      const code = errorCode(error)
      if (code === 'EEXIST') return 'taken'
      if (code === 'EBUSY' && attempt < delays.length) {
        await sleep(delays[attempt])
        continue
      }
      try {
        await fs.stat(path)
        return 'taken'
      } catch {
        return 'no-link'
      }
    }
  }
}

/** The file index of `path` while it is an empty file; null otherwise, or when it cannot be looked at. */
async function emptyFileIno(fs: SafeSaveFs, path: string): Promise<bigint | null> {
  try {
    const info = await fs.stat(path)
    return info.isFile() && info.size === 0n ? info.ino : null
  } catch {
    return null
  }
}

/**
 * Removes a placeholder after a failed rename, but only while it is still
 * the empty file this save created (same file index): a file another program
 * put under the name meanwhile stays.
 */
async function releasePlaceholder(fs: SafeSaveFs, path: string, ino: bigint): Promise<void> {
  if ((await emptyFileIno(fs, path)) === ino) await fs.rm(path)
}

/**
 * The fallback: reserves `path` by an empty placeholder, then renames the
 * temp file over it, only while it is still that empty file. A placeholder
 * that changed is left alone ('taken': the next number is tried); one that
 * is still the empty file made here (same file index, size 0) but could not
 * be seen as such at the check is removed first. When the placeholder cannot
 * be seen as an empty file right after its create, there is no file index to
 * tell it by: it is left as it is (a 0-byte file at worst).
 */
async function placeholderAt(fs: SafeSaveFs, temp: string, path: string, delays: readonly number[]): Promise<Attempt> {
  let handle: FileHandle
  try {
    handle = await fs.open(path)
  } catch (error) {
    const code = errorCode(error)
    return code === 'EEXIST' ? 'taken' : createFailure(fs, path, code)
  }
  try {
    await fs.close(handle)
  } catch {
    // The placeholder exists all the same; the name is ours.
  }
  const ino = await emptyFileIno(fs, path)
  if (ino === null) return 'taken'
  // Checked again just before the rename: another program may have written
  // into the placeholder or put its own file under the name.
  if ((await emptyFileIno(fs, path)) !== ino) {
    await releaseQuietly(fs, path, ino)
    return 'taken'
  }
  const failure = await renameWithRetry(fs, temp, path, delays)
  if (failure) {
    await releaseQuietly(fs, path, ino)
    return failure
  }
  return 'placed'
}

/** releasePlaceholder, with any error leaving the placeholder as it is (an empty file). */
async function releaseQuietly(fs: SafeSaveFs, path: string, ino: bigint): Promise<void> {
  try {
    await releasePlaceholder(fs, path, ino)
  } catch {
    // Left as it is.
  }
}

/**
 * Gives the written temp file the first free name of `target`, ` (2)` …
 * ` (maxSuffix)`, by a hard link, or by a placeholder where the volume
 * cannot link (see the module comment). 'failed' when every name is taken.
 */
async function placeUnderFreeName(
  fs: SafeSaveFs,
  temp: string,
  target: string,
  maxSuffix: number,
  delays: readonly number[]
): Promise<{ path: string } | { code: SaveErrorCode }> {
  let link = fs.link?.bind(fs)
  for (let n = 1; n <= maxSuffix; n++) {
    const path = n === 1 ? firstName(target) : suffixedName(target, n)
    let attempt: Attempt | 'no-link' = 'no-link'
    if (link) attempt = await linkAt(fs, link, temp, path, delays)
    if (attempt === 'no-link') {
      link = undefined
      attempt = await placeholderAt(fs, temp, path, delays)
    }
    if (attempt === 'placed') return { path }
    if (attempt !== 'taken') return { code: attempt }
  }
  return { code: 'failed' }
}

/**
 * Removes this target's temp files (`tempStem` + `.<6 hex>.pdfsave`) that an
 * interrupted save left behind more than an hour ago. Younger ones may belong
 * to a save still running (in another window or instance) and stay, as does
 * anything that is not a file. Errors are ignored.
 */
async function removeLeftovers(fs: SafeSaveFs, target: string): Promise<void> {
  const dir = dirname(target)
  const stem = tempStem(target).toLowerCase()
  try {
    for (const entry of await fs.readdir(dir)) {
      const split = entry.length - TEMP_SUFFIX_LENGTH
      if (split <= 0 || !TEMP_SUFFIX.test(entry.slice(split)) || entry.slice(0, split).toLowerCase() !== stem) {
        continue
      }
      const path = join(dir, entry)
      try {
        const info = await fs.stat(path)
        if (info.isFile() && Date.now() - Number(info.mtimeMs) > LEFTOVER_AGE_MS) await fs.rm(path)
      } catch {
        // Gone already, or in use: the next save tries again.
      }
    }
  } catch {
    // The folder cannot be listed: nothing to clean up now.
  }
}

/**
 * A file's stamp from a `stat(path, { bigint: true })`. The file index (`ino`)
 * tells a file replaced by another program apart even when its size and time
 * match; it is kept as a string, as IPC and JSON carry no bigint.
 */
export function toStamp(info: Pick<BigIntStats, 'size' | 'mtimeNs' | 'ino'>): FileStamp {
  return { size: Number(info.size), mtimeMs: Number(info.mtimeNs) / 1e6, ino: info.ino.toString() }
}

const sameStamp = (a: FileStamp, b: FileStamp): boolean =>
  a.size === b.size && a.mtimeMs === b.mtimeMs && a.ino === b.ino

/**
 * Writes `bytes` to `target` crash-safely (see the module comment).
 *
 * 1. An existing target that no longer matches `expected` (size, time and
 *    file index) is not written ('changed-on-disk'; a target that is gone
 *    counts as changed), unless `overwriteChanged`; a read-only target is
 *    not written ('read-only').
 * 2. The bytes go to `~<name>.<6 hex>.pdfsave` in the same folder (a long
 *    name is cut short, see `tempStem`; a name taken already is tried once
 *    more with new digits), which is flushed and closed ('no-permission'
 *    when it cannot be created, 'disk-full' when space runs out). The
 *    target's Mark-of-the-Web is copied onto it.
 * 3. The temp file is renamed over the target; a rename that fails with
 *    EPERM, EBUSY or EACCES is tried again after each of `retryDelaysMs`
 *    ('locked' when it never works: the file is in use, or replacing it is
 *    not permitted).
 * 4. On any failure the temp file is removed; the target is untouched.
 * 5. On success the target's new stamp is returned, and this target's
 *    leftovers older than an hour are removed.
 *
 * A target that is a symbolic link (or lies behind one) is resolved first
 * (SafeSaveFs.realpath): the file it points to is replaced and the link
 * stays. A hard link's other names still keep the old bytes (the rename
 * gives the name a new file).
 *
 * Bytes that are empty or not a PDF are refused ('failed') before the disk
 * is touched, or, when `validate` is given, bytes it refuses. Unexpected
 * errors are 'failed'.
 *
 * Options that change this, each off by default:
 * - `verify`: after step 2 the temp file is read back and compared byte for
 *   byte; a mismatch (or a failed read) is 'failed', and the temp file is
 *   removed.
 * - `ifExists: 'suffix'`: nothing at a name is replaced, so step 1 does not
 *   apply (`expected` and `overwriteChanged` are ignored). After step 2 the
 *   temp file gets the first free name of the target, ` (2)` …
 *   ` (maxSuffix)`, by a hard link, or on a volume without links by a
 *   placeholder (see the module comment). A name is taken when anything is
 *   there (EEXIST, or a create that fails where a stat sees something). The
 *   result carries the path written as `path`; 'failed' when every name is
 *   taken.
 *
 * A `validate` that throws counts as a refusal ('failed').
 */
export async function writeFileSafely(
  target: string,
  bytes: Uint8Array,
  opts: WriteFileSafelyOptions
): Promise<SaveResult> {
  if (opts.validate ? !validates(opts.validate, bytes) : (opts.requirePdf ?? true) && !looksLikePdf(bytes)) {
    return { ok: false, code: 'failed' }
  }
  const fs = opts.fs ?? nodeSafeSaveFs
  const retryDelaysMs = opts.retryDelaysMs ?? RENAME_RETRY_DELAYS_MS
  if (opts.ifExists === 'suffix') return writeSuffixed(fs, target, bytes, opts, retryDelaysMs)
  return replaceTarget(fs, await realTarget(fs, target), bytes, opts, retryDelaysMs)
}

/**
 * The file a save of `target` writes: the target with its links resolved
 * (fs.realpath), so that saving through a symbolic link replaces the file
 * it points to and the link stays a link. `target` itself when it does not
 * exist yet, the fs has no realpath, or resolving fails for any other
 * reason: realpath lstats every part of the path, which a folder that may
 * be passed but not read, a share root or a virtual drive can refuse, and a
 * save never fails for that (it writes the path as named, as before links
 * were resolved).
 */
async function realTarget(fs: SafeSaveFs, target: string): Promise<string> {
  if (!fs.realpath) return target
  try {
    return await fs.realpath(target)
  } catch {
    return target
  }
}

/** writeFileSafely's default way (steps 1 to 5) on the resolved target. */
async function replaceTarget(
  fs: SafeSaveFs,
  target: string,
  bytes: Uint8Array,
  opts: WriteFileSafelyOptions,
  retryDelaysMs: readonly number[]
): Promise<SaveResult> {
  let current: Stats | null
  try {
    current = await fs.stat(target)
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') return { ok: false, code: 'failed' }
    current = null
  }
  if (current && !current.isFile()) return { ok: false, code: 'failed' }
  if (opts.expected && !opts.overwriteChanged) {
    if (current === null || !sameStamp(toStamp(current), opts.expected)) {
      return { ok: false, code: 'changed-on-disk' }
    }
  }
  if (current && (current.mode & 0o200n) === 0n) return { ok: false, code: 'read-only' }

  const opened = await openTemp(fs, target)
  if ('code' in opened) return { ok: false, code: opened.code }
  const { temp, handle } = opened

  let failure = await writeTemp(fs, handle, bytes)
  if (!failure && opts.verify && !(await readsBack(fs, temp, bytes))) failure = 'failed'
  if (!failure) {
    if (current) await keepZoneIdentifier(fs, target, temp)
    failure = await renameWithRetry(fs, temp, target, retryDelaysMs)
  }
  if (failure) {
    await removeQuietly(fs, temp)
    return { ok: false, code: failure }
  }
  return { ok: true, stamp: await savedStamp(fs, target, bytes) }
}

/** True when `validate` accepts `bytes`; one that throws refuses them. */
function validates(validate: (bytes: Uint8Array) => boolean, bytes: Uint8Array): boolean {
  try {
    return validate(bytes)
  } catch {
    return false
  }
}

/** The options of `writeFileSafely`. */
export interface WriteFileSafelyOptions {
  expected: FileStamp | null
  overwriteChanged: boolean
  fs?: SafeSaveFs
  retryDelaysMs?: readonly number[]
  /** False for a file that is not a PDF (a notes export as text); only then may the bytes be anything. */
  requirePdf?: boolean
  /** Decides which bytes may be written, in place of `requirePdf`'s PDF check. */
  validate?: (bytes: Uint8Array) => boolean
  /** Reads the temp file back before the rename and refuses a mismatch. Default false. */
  verify?: boolean
  /** 'replace' (the default) replaces an existing target; 'suffix' writes next to it under a free name. */
  ifExists?: 'replace' | 'suffix'
  /** The highest number 'suffix' tries; default DEFAULT_MAX_SUFFIX (999). */
  maxSuffix?: number
}

/** The new stamp of a saved file; removes the leftovers older than an hour of the temp files named after `tempsOf`. */
async function savedStamp(fs: SafeSaveFs, path: string, bytes: Uint8Array, tempsOf: string = path): Promise<FileStamp> {
  let stamp: FileStamp
  try {
    stamp = toStamp(await fs.stat(path))
  } catch {
    // The file is saved but cannot be looked at now. A stamp that matches no
    // file makes the next save ask the user instead of overwriting blindly.
    stamp = { size: bytes.length, mtimeMs: -1, ino: '' }
  }
  await removeLeftovers(fs, tempsOf)
  return stamp
}

/** writeFileSafely with `ifExists: 'suffix'`: write the temp file, then give it a free name. */
async function writeSuffixed(
  fs: SafeSaveFs,
  target: string,
  bytes: Uint8Array,
  opts: WriteFileSafelyOptions,
  retryDelaysMs: readonly number[]
): Promise<SaveResult> {
  const opened = await openTemp(fs, target)
  if ('code' in opened) return { ok: false, code: opened.code }
  const { temp, handle } = opened

  let failure = await writeTemp(fs, handle, bytes)
  if (!failure && opts.verify && !(await readsBack(fs, temp, bytes))) failure = 'failed'
  const placed = failure
    ? { code: failure }
    : await placeUnderFreeName(fs, temp, target, opts.maxSuffix ?? DEFAULT_MAX_SUFFIX, retryDelaysMs)
  // After a link the temp name is a second name of the saved file; after a
  // rename it is gone already.
  await removeQuietly(fs, temp)
  if ('code' in placed) return { ok: false, code: placed.code }
  return { ok: true, stamp: await savedStamp(fs, placed.path, bytes, target), path: placed.path }
}
