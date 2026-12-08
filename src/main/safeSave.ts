import { randomBytes } from 'node:crypto'
import * as fsp from 'node:fs/promises'
import type { FileHandle } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { sniffImage } from '../shared/imageHeader'
import {
  MAX_EXPORT_BYTES,
  type ExportKind,
  type FileStamp,
  type SaveErrorCode,
  type SaveExportResult,
  type SaveResult
} from '../shared/ipc'
import { isRecord } from '../shared/util'
import {
  allowList,
  exportDefaultName,
  isAllowed,
  isLocalDrivePath,
  isWriteAllowed,
  MAX_FILE_BYTES,
  noteExported,
  noteWritten,
  toStamp,
  writeList
} from './files'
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
  readdir: (dir) => fsp.readdir(dir)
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
 * Bytes that are empty or not a PDF are refused ('failed') before the disk
 * is touched. Unexpected errors are 'failed'.
 */
export async function writeFileSafely(
  target: string,
  bytes: Uint8Array,
  opts: {
    expected: FileStamp | null
    overwriteChanged: boolean
    fs?: SafeSaveFs
    retryDelaysMs?: readonly number[]
    /** False for a file that is not a PDF (a notes export as text); only then may the bytes be anything. */
    requirePdf?: boolean
  }
): Promise<SaveResult> {
  if ((opts.requirePdf ?? true) && !looksLikePdf(bytes)) return { ok: false, code: 'failed' }
  const fs = opts.fs ?? nodeSafeSaveFs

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
  if (!failure) {
    if (current) await keepZoneIdentifier(fs, target, temp)
    failure = await renameWithRetry(fs, temp, target, opts.retryDelaysMs ?? RENAME_RETRY_DELAYS_MS)
  }
  if (failure) {
    await removeQuietly(fs, temp)
    return { ok: false, code: failure }
  }

  let stamp: FileStamp
  try {
    stamp = toStamp(await fs.stat(target))
  } catch {
    // The file is saved but cannot be looked at now. A stamp that matches no
    // file makes the next save ask the user instead of overwriting blindly.
    stamp = { size: bytes.length, mtimeMs: -1, ino: '' }
  }
  await removeLeftovers(fs, target)
  return { ok: true, stamp }
}

/**
 * True when `path` exists and is the same file (volume and file index) as an
 * existing entry of the read or write list: another name for a document the
 * page may read or write (an 8.3 short name, a hard link, a junction or a
 * network alias of its folder). Entries that are gone or cannot be looked at
 * are skipped; a target that cannot be looked at is not one (the write then
 * fails or creates a new file).
 */
async function isListedFile(path: string, fs: SafeSaveFs): Promise<boolean> {
  let target: Stats
  try {
    target = await fs.stat(path)
  } catch {
    return false
  }
  if (target.dev === undefined || target.ino === 0n) return false
  for (const entry of new Set([...allowList, ...writeList])) {
    try {
      const listed = await fs.stat(entry)
      if (listed.ino === target.ino && listed.dev === target.dev) return true
    } catch {
      // Gone, or not reachable: it cannot be the target.
    }
  }
  return false
}

/**
 * True when an export may not be written to `path`: it is a document the
 * page may read or write (any open document is), by its string, or, when it
 * exists, by its file identity (`isListedFile`), so another name for the
 * same file (a short name, a hard link, a junction) is refused too. An
 * export never replaces the user's PDF.
 *
 * That takes in documents opened earlier and the recent files, not only
 * those in a tab now: what is in a tab, main knows only from the page's
 * reports, which leave some out (network shares, a file still on its way to
 * its tab, one whose unsaved changes wait to be recovered after a crash).
 */
export async function exportTargetRefused(path: string, fs: SafeSaveFs): Promise<boolean> {
  return isAllowed(path) || isWriteAllowed(path) || (await isListedFile(path, fs))
}

/** An export is at most this large (defined in shared/ipc.ts, which the engine shares). */
export { MAX_EXPORT_BYTES }

const EXPORT_KINDS: readonly ExportKind[] = ['txt', 'pdf', 'png', 'jpg']

export const isExportKind = (kind: unknown): kind is ExportKind => EXPORT_KINDS.includes(kind as ExportKind)

/** The extensions a file of `kind` may end in (any case); the first is the one a name gets. */
export function exportExtensions(kind: ExportKind | 'docx'): readonly string[] {
  return kind === 'jpg' ? ['.jpg', '.jpeg'] : [`.${kind}`]
}

/** True when `bytes` are what a file of `kind` holds, as far as can be told without decoding them. */
export function exportBytesFit(kind: ExportKind, bytes: Uint8Array): boolean {
  if (kind === 'pdf') return looksLikePdf(bytes)
  if (kind === 'png') return sniffImage(bytes) === 'png'
  if (kind === 'jpg') return sniffImage(bytes) === 'jpeg'
  return true
}

/**
 * The `saveExport` request from the renderer, which is untrusted: writes an
 * export (a UTF-8 text file, a PDF, a PNG or a JPEG) where the user chose in
 * `choose`, the save dialog, which starts on `exportDefaultName` and
 * answers a path ending in the kind's extension, or null when cancelled.
 *
 * The request is checked before the dialog shows: `kind` is an ExportKind,
 * the name a string, the bytes a Uint8Array of at most `maxBytes` that fit
 * the kind (a 'pdf' must be a PDF, a 'png' a PNG, a 'jpg' a JPEG, by their
 * signature). The dialog starts in the folder of `docPath` (the document
 * the export is from) when that is a read-listed path on a local drive,
 * else on the bare name. The chosen path is refused ('not-allowed') when it
 * does not end in the kind's extension (`.jpg` or `.jpeg` for a JPEG) or is
 * refused as a target (`exportTargetRefused`). The path is put on no list
 * the page reads or writes by: a PDF written is noted as this run's
 * (`noteWritten`), so the page can ask to open it (`allowWritten`), any
 * other file as exported (`noteExported`), so it can be shown in its folder.
 * The file is written like a save (temp file, rename), over an existing
 * file the dialog asked about. Failures are plain codes.
 */
export async function saveExport(
  kind: unknown,
  suggestedName: unknown,
  bytes: unknown,
  docPath: unknown,
  choose: (defaultPath: string) => Promise<string | null>,
  opts: { fs?: SafeSaveFs; maxBytes?: number; retryDelaysMs?: readonly number[] } = {}
): Promise<SaveExportResult> {
  if (!isExportKind(kind) || typeof suggestedName !== 'string') return { ok: false, reason: 'failed' }
  if (!(bytes instanceof Uint8Array) || bytes.length > (opts.maxBytes ?? MAX_EXPORT_BYTES)) {
    return { ok: false, reason: 'failed' }
  }
  if (!exportBytesFit(kind, bytes)) return { ok: false, reason: 'failed' }
  const name = exportDefaultName(kind, suggestedName)
  // Checked before any file system call: the folder is only one the page may read from.
  const inFolder = typeof docPath === 'string' && isLocalDrivePath(docPath) && isAllowed(docPath)
  const path = await choose(inFolder ? join(dirname(docPath), name) : name)
  if (path === null) return { ok: false, reason: 'cancelled' }
  const lower = path.toLowerCase()
  if (
    !exportExtensions(kind).some((ext) => lower.endsWith(ext)) ||
    (await exportTargetRefused(path, opts.fs ?? nodeSafeSaveFs))
  ) {
    return { ok: false, reason: 'not-allowed' }
  }
  const result = await writeFileSafely(path, bytes, {
    expected: null,
    overwriteChanged: true,
    requirePdf: kind === 'pdf',
    fs: opts.fs,
    retryDelaysMs: opts.retryDelaysMs
  })
  if (!result.ok) return { ok: false, reason: result.code }
  if (kind === 'pdf') noteWritten(path, result.stamp.ino)
  else noteExported(path, result.stamp.ino)
  return { ok: true, path }
}

function isStamp(x: unknown): x is FileStamp {
  return (
    isRecord(x) && Number.isFinite(x['size']) && Number.isFinite(x['mtimeMs']) && typeof x['ino'] === 'string'
  )
}

/**
 * The `saveFile` request from the renderer, which is untrusted. The path
 * must be on the write list (`isWriteAllowed`: a `.pdf` the user opened or
 * chose in this run, matched exactly); that is checked before any file
 * system call. The rest must be well formed and the bytes at most `maxBytes`
 * long.
 *
 * Note for the save flow: the engine needs about three times the file's size
 * while saving (the open file, MuPDF's copy and the shadow document), so a
 * file near the limit may fail in the engine before it gets here.
 */
export async function saveAllowed(
  raw: unknown,
  opts: { fs?: SafeSaveFs; maxBytes?: number; retryDelaysMs?: readonly number[] } = {}
): Promise<SaveResult> {
  if (!isRecord(raw)) return { ok: false, code: 'not-allowed' }
  const { path, bytes, expected, overwriteChanged } = raw
  if (typeof path !== 'string' || !isWriteAllowed(path)) return { ok: false, code: 'not-allowed' }
  if (!(bytes instanceof Uint8Array) || bytes.length > (opts.maxBytes ?? MAX_FILE_BYTES)) {
    return { ok: false, code: 'failed' }
  }
  if ((expected !== null && !isStamp(expected)) || typeof overwriteChanged !== 'boolean') {
    return { ok: false, code: 'failed' }
  }
  return writeFileSafely(path, bytes, {
    expected,
    overwriteChanged,
    fs: opts.fs,
    retryDelaysMs: opts.retryDelaysMs
  })
}
