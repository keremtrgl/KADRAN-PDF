import { dirname, join, resolve } from 'node:path'
import { looksLikePdf, nodeSafeSaveFs, suffixedName, writeFileSafely, type SafeSaveFs } from '@kadran/fs-safe/main/safeWrite'
import { sniffImage } from '../shared/imageHeader'
import {
  MAX_EXPORT_BYTES,
  type ExportKind,
  type FileStamp,
  type SaveExportResult,
  type SaveResult
} from '../shared/ipc'
import { isRecord, pathKey } from '../shared/util'
import { isDocumentPathShape, volumeOf } from './docPath'
import {
  allowList,
  exportDefaultName,
  isAllowed,
  isLocalDrivePath,
  isWriteAllowed,
  MAX_FILE_BYTES,
  noteExported,
  noteWritten,
  sourcePaths,
  writeList
} from './files'

// The crash-safe write itself (writeFileSafely, SafeSaveFs, looksLikePdf)
// moved to the shared fs-safe package; this path re-exports it so PDF imports
// keep working. What stays here is PDF's policy: which paths the page may
// save or export to, and the checks on its requests.
export * from '@kadran/fs-safe/main/safeWrite'

type Stats = Awaited<ReturnType<SafeSaveFs['stat']>>

/** How long an export waits for the listed files to answer (see createListedCheck). */
const LISTED_LIMIT_MS = 2000

/** `promise`'s value, or 'late' once `ms` passed. */
function within<T>(promise: Promise<T>, ms: number): Promise<T | 'late'> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve('late'), ms)
    promise.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/** True when an existing file, by its path and stats, is one of the listed files (see createListedCheck). */
export type ListedCheck = (path: string, target: Stats) => Promise<boolean>

/**
 * Whether the file at `path`, which answered, may be on the drive or share
 * `silent` that did not: the same one, or a share under another name. A file
 * on another drive letter is not: a dead network drive must not keep the
 * user from replacing a file on this computer.
 */
function maybeOn(path: string, silent: string | null): boolean {
  const volume = volumeOf(path)
  return volume === null || silent === null || volume === silent || volume.startsWith('\\\\')
}

/**
 * The check whether a file is the same one (volume and file index) as an
 * existing entry of the read or write list, or of `others`: another name for
 * a document the page may read or write (an 8.3 short name, a hard link, a
 * junction or a network alias of its folder). Entries that are gone or
 * cannot be looked at are skipped.
 *
 * One check is made for one export and remembers what each entry answered,
 * so an export of many files looks at the list once. The entries are asked
 * at once, but those of one drive or share only after its first one
 * answered: the program has few threads for files, and a dead server would
 * hold them all. An entry that does not answer within `limitMs` counts as
 * the target where it might be it (see maybeOn).
 */
export function createListedCheck(
  fs: SafeSaveFs,
  { limitMs = LISTED_LIMIT_MS, others = [] }: { limitMs?: number; others?: readonly string[] } = {}
): ListedCheck {
  type Answer = Pick<Stats, 'ino' | 'dev'> | null | 'late'
  const answers = new Map<string, Promise<Answer>>()
  const firsts = new Map<string, Promise<Answer>>()
  const answerOf = (entry: string): Promise<Answer> => {
    const known = answers.get(entry)
    if (known) return known
    const look = (): Promise<Answer> => fs.stat(entry).catch(() => null)
    const volume = volumeOf(entry) ?? ''
    const first = firsts.get(volume)
    const answer = first
      ? first.then((before) => (before === 'late' ? before : within(look(), limitMs)))
      : within(look(), limitMs)
    if (!first) firsts.set(volume, answer)
    answers.set(entry, answer)
    return answer
  }
  return async (path, target) => {
    if (target.dev === undefined || target.ino === 0n) return false
    const asked = [...new Set([...allowList, ...writeList, ...others])].map(async (entry) => {
      const listed = await answerOf(entry)
      if (listed === 'late') return maybeOn(path, volumeOf(entry))
      return listed !== null && listed.ino === target.ino && listed.dev === target.dev
    })
    // The first one that is the target settles it, whatever the others still do.
    return new Promise((resolve) => {
      for (const same of asked) void same.then((yes) => yes && resolve(true))
      void Promise.all(asked).then(() => resolve(false))
    })
  }
}

/**
 * True when an export may not be written to `path`: it is a document the
 * page may read or write (any open document is), by its string, or, when it
 * exists, by its file identity (`listed`, a check shared by all the files
 * of one export), so another name for the same file (a short name, a hard
 * link, a junction) is refused too. An export never replaces the user's PDF.
 * A target that cannot be looked at is not one (the write then fails or
 * creates a new file).
 *
 * That takes in documents opened earlier and the recent files, not only
 * those in a tab now: what is in a tab, main knows only from the page's
 * reports, which leave some out (network shares, a file still on its way to
 * its tab, one whose unsaved changes wait to be recovered after a crash).
 */
export async function exportTargetRefused(
  path: string,
  fs: SafeSaveFs,
  listed: ListedCheck = createListedCheck(fs)
): Promise<boolean> {
  if (isAllowed(path) || isWriteAllowed(path)) return true
  let target: Stats
  try {
    target = await fs.stat(path)
  } catch {
    return false
  }
  return listed(path, target)
}

/** At most this many names are tried for a free one (see freeTarget). */
const MAX_FREE_NAMES = 100

/**
 * `path`, or with the first number (" (2)", " (3)"...) that makes it a name
 * no file has and `refused` allows. When the folder does not answer within
 * the limit, or no name is free, `path` as it is: the save dialog asks
 * before it replaces a file.
 */
async function freeTarget(path: string, refused: (path: string) => boolean, fs: SafeSaveFs): Promise<string> {
  for (let n = 1; n <= MAX_FREE_NAMES; n++) {
    const name = n === 1 ? path : suffixedName(path, n)
    if (refused(name)) continue
    const taken = await within(
      fs.stat(name).then(
        () => true,
        (error: NodeJS.ErrnoException) => (error?.code === 'ENOENT' ? false : 'late')
      ),
      LISTED_LIMIT_MS
    )
    if (taken === false) return name
    if (taken === 'late') break
  }
  return path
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
 *
 * `opts.sources` (untrusted too) names the picked files a merge is made
 * from, by the ids `pickPdfs` gave. None of them is replaced, by any name
 * for it ('not-allowed'). The dialog then starts on a name no file has yet,
 * in the document's folder (on a share too: the user opened it from there)
 * or, without one, in the folder of the first source.
 */
export async function saveExport(
  kind: unknown,
  suggestedName: unknown,
  bytes: unknown,
  docPath: unknown,
  choose: (defaultPath: string) => Promise<string | null>,
  opts: { fs?: SafeSaveFs; maxBytes?: number; retryDelaysMs?: readonly number[]; sources?: unknown } = {}
): Promise<SaveExportResult> {
  if (!isExportKind(kind) || typeof suggestedName !== 'string') return { ok: false, reason: 'failed' }
  if (!(bytes instanceof Uint8Array) || bytes.length > (opts.maxBytes ?? MAX_EXPORT_BYTES)) {
    return { ok: false, reason: 'failed' }
  }
  if (!exportBytesFit(kind, bytes)) return { ok: false, reason: 'failed' }
  const name = exportDefaultName(kind, suggestedName)
  // Checked before any file system call: the folder is only one the page may read from.
  const fs = opts.fs ?? nodeSafeSaveFs
  const sources = sourcePaths(opts.sources)
  const isSource = (path: string): boolean => sources.some((source) => pathKey(source) === pathKey(resolve(path)))
  const usable = opts.sources === undefined ? isLocalDrivePath : isDocumentPathShape
  const beside = typeof docPath === 'string' && usable(docPath) && isAllowed(docPath) ? docPath : sources[0]
  let start = beside === undefined ? name : join(dirname(beside), name)
  if (beside !== undefined && opts.sources !== undefined) {
    start = await freeTarget(start, (path) => isSource(path) || isAllowed(path) || isWriteAllowed(path), fs)
  }
  const path = await choose(start)
  if (path === null) return { ok: false, reason: 'cancelled' }
  const lower = path.toLowerCase()
  if (
    !exportExtensions(kind).some((ext) => lower.endsWith(ext)) ||
    isSource(path) ||
    (await exportTargetRefused(path, fs, createListedCheck(fs, { others: sources })))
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
