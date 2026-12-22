import { statSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { toStamp } from '@kadran/fs-safe/main/safeWrite'
import type { ExportKind, FileStampResult, ReadFileResult } from '../shared/ipc'
import { isLocalDrivePath, pathKey } from '../shared/util'
import { isDocumentPathShape } from './docPath'

/**
 * Files above 512 MiB are refused: the engine worker holds the file's bytes,
 * MuPDF's copy of them and, while saving, a shadow copy as well.
 */
export const MAX_FILE_BYTES = 512 * 1024 ** 2

/**
 * Keys of the paths the renderer may read: those that came from the open
 * dialog, the command line, drag and drop, the recent list and the saved
 * session. Use `allowPath` / `isAllowed` rather than touching the keys.
 */
export const allowList = new Set<string>()

/** Windows paths are case-insensitive, so the key is the absolute path's pathKey. */
function allowKey(path: string): string {
  return pathKey(resolve(path))
}

export function allowPath(path: string): void {
  allowList.add(allowKey(path))
}

export function isAllowed(path: string): boolean {
  return allowList.has(allowKey(path))
}

/**
 * The paths the renderer may write (see `saveAllowed`), apart from the read
 * list: only paths the main process got from the user itself, never from the
 * renderer. Those are the open and Save As dialogs, the command line and a
 * second instance, and the session files `startupPaths` hands out that were
 * writable when their tab was recorded (session.ts). The recent list and
 * dropped files are never on it (their paths come from the renderer or the
 * renderer's reports): such a file is readable but not writable, so a
 * compromised page cannot overwrite documents without the user.
 *
 * Unlike the read list, the match is exact and case-sensitive on the
 * resolved path (`resolve`). JavaScript's case folding merges names NTFS
 * keeps apart ('İ' lower-cases to 'i̇'), so a fold could let one name
 * stand for its look-alike sibling. The renderer saves to the very string it
 * was given, so an exact match costs nothing. Only `.pdf` files (any case)
 * are ever writable.
 */
export const writeList = new Set<string>()

const isPdfName = (path: string): boolean => /\.pdf$/i.test(path)

export function allowWrite(path: string): void {
  if (isPdfName(path)) writeList.add(resolve(path))
}

export function isWriteAllowed(path: string): boolean {
  return isPdfName(path) && writeList.has(resolve(path))
}

/** Allows reading and writing `path` (a source the main process can vouch for; see `writeList`). */
export function allowReadWrite(path: string): void {
  allowPath(path)
  allowWrite(path)
}

/** A file's stamp from a `stat(path, { bigint: true })`; moved to the shared fs-safe package. */
export { toStamp }

/**
 * A path that comes from the renderer must pass this before any file system
 * call, because merely checking a UNC path opens a network connection (and
 * can hang on a dead share).
 */
export { isLocalDrivePath }

function isExistingPdf(path: string): boolean {
  if (!path.toLowerCase().endsWith('.pdf')) return false
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/**
 * Allows reading `path` when it is an existing `.pdf` file on a local drive
 * or a network share. Used for dropped files. The path comes over IPC, but
 * not from the page: the preload, which the page cannot reach into, forwards
 * only paths it got itself from Windows for a file the user dropped
 * (preload/index.ts, `droppedPaths`), so the page cannot make main contact a
 * server of its choice. Read only all the same: a dropped file is saved
 * through Save As, as a recent-list file is.
 */
export async function allowIfPdf(path: string): Promise<boolean> {
  if (!isDocumentPathShape(path) || !isPdfName(path)) return false
  try {
    if (!(await stat(path)).isFile()) return false
  } catch {
    return false
  }
  allowPath(path)
  return true
}

/** Each list of the files this run wrote or picked (`writtenList`, `exportedList`, `sourceList`) keeps this many paths at most, the newest. */
export const MAX_LISTED_WRITES = 1000

/** Sets `key` in `list` as its newest entry, dropping the oldest ones past MAX_LISTED_WRITES. */
function noteNewest(list: Map<string, string>, key: string, value: string): void {
  list.delete(key)
  list.set(key, value)
  for (const oldest of list.keys()) {
    if (list.size <= MAX_LISTED_WRITES) break
    list.delete(oldest)
  }
}

/**
 * The PDFs the main process itself wrote in this run (a PDF export, a split's
 * parts), by their resolved path (matched exactly, as the write list is),
 * with the file index (`ino`, as a string) they had when written. Being here
 * makes a file neither readable nor writable: `allowWritten` puts one on the
 * read list only when the page asks to open it. Putting it there at save
 * time would make a later export to the same name 'not-allowed'. Only the
 * last MAX_LISTED_WRITES are kept.
 */
export const writtenList = new Map<string, string>()

/** Notes that this run wrote the PDF at `path`, whose file index is now `ino`. */
export function noteWritten(path: string, ino: string): void {
  if (isPdfName(path)) noteNewest(writtenList, resolve(path), ino)
}

/**
 * The PDFs the user picked to merge or insert in this run (pickPdfs): the
 * resolved path of each, by the SHA-256 of what was read and that path (one
 * file may be picked with different contents). The page only ever gets the
 * SHA-256; an export that names it as a source is then never written over
 * the file (saveExport). Being here makes a file neither readable nor
 * writable. The last MAX_LISTED_WRITES are kept.
 */
export const sourceList = new Map<string, string>()

/** Notes that the file at `path`, whose bytes have the SHA-256 `id`, was picked. */
export function noteSource(path: string, id: string): void {
  const key = resolve(path)
  noteNewest(sourceList, `${id} ${key}`, key)
}

/** The paths of the picked files that `ids` (from the page, so untrusted) name, in that order. */
export function sourcePaths(ids: unknown): string[] {
  if (!Array.isArray(ids)) return []
  return ids.flatMap((id: unknown) => [...sourceList].filter(([key]) => key.split(' ', 1)[0] === id).map(([, path]) => path))
}

/**
 * The other files the main process wrote in this run (page images, text,
 * Word files), kept as `writtenList` is: by resolved path, with their file
 * index, the last MAX_LISTED_WRITES. Being here makes a file neither
 * readable nor writable; it only lets the page ask to show it in its folder
 * (`canShowInFolder`).
 */
export const exportedList = new Map<string, string>()

/** Notes that this run wrote the file at `path` (not a PDF), whose file index is now `ino`. */
export function noteExported(path: string, ino: string): void {
  noteNewest(exportedList, resolve(path), ino)
}

/**
 * The folders a page image export of several pages wrote its parts to in
 * this run, kept as `exportedList` is, so the page can show the folder
 * without naming any of its files. Being here makes nothing readable or
 * writable.
 */
export const exportedFolders = new Map<string, string>()

/** Notes that this run wrote parts into the folder at `path`, whose file index is `ino`. */
export function noteExportedFolder(path: string, ino: string): void {
  noteNewest(exportedFolders, resolve(path), ino)
}

/**
 * The `showInFolder` request from the renderer, which is untrusted: true when
 * `path` is on a local drive and is either a file this run wrote
 * (`writtenList`, `exportedList`) that is still that file, a folder this
 * run wrote parts into (`exportedFolders`) that is still that folder (same
 * file index), or a file on the read list (`allowList`: recent and session
 * entries from start-up, recovered and dropped documents, and every document
 * opened or saved; for a tab's "Show in folder") that is a file. Checked before any
 * file system call: a string, on a local drive, on a list. Nothing becomes
 * readable or writable.
 */
export async function canShowInFolder(path: unknown): Promise<boolean> {
  if (typeof path !== 'string' || !isLocalDrivePath(path)) return false
  const key = resolve(path)
  const fileIno = writtenList.get(key) ?? exportedList.get(key)
  const folderIno = exportedFolders.get(key)
  const readable = isAllowed(path)
  if (fileIno === undefined && folderIno === undefined && !readable) return false
  try {
    const info = await stat(path, { bigint: true })
    const ino = info.ino.toString()
    if (info.isFile()) return readable || ino === fileIno
    return info.isDirectory() && ino === folderIno
  } catch {
    return false
  }
}

/**
 * The `openWritten` request from the renderer, which is untrusted: allows
 * reading (never writing) `path` when it is a PDF on a local drive that this
 * run wrote (`writtenList`) and that is still that file (same file index; a
 * file another program put there since is not). Checked before any file
 * system call: a string, on a local drive, on the list.
 */
export async function allowWritten(path: unknown): Promise<boolean> {
  if (typeof path !== 'string' || !isLocalDrivePath(path) || !isPdfName(path)) return false
  const ino = writtenList.get(resolve(path))
  if (ino === undefined) return false
  try {
    const info = await stat(path, { bigint: true })
    if (!info.isFile() || info.ino.toString() !== ino) return false
  } catch {
    return false
  }
  allowPath(path)
  return true
}

/** `path` with `ext` ('.pdf' by default) appended unless it already ends in it (any case). */
export function withPdfExtension(path: string, ext = '.pdf'): string {
  return path.toLowerCase().endsWith(ext) ? path : `${path}${ext}`
}

/** A file name of at most this many characters is suggested for an export. */
const MAX_EXPORT_NAME = 200

/**
 * The save dialog's starting name for an export of `kind` (also a Word
 * file's, 'docx'), from the page's suggestion: only its last path segment,
 * with the characters Windows forbids in names (and control characters)
 * turned into '_', cut to 200 characters, ending in the kind's extension
 * (`.jpg` for 'jpg'). 'notes.<kind>' when nothing is left.
 */
export function exportDefaultName(kind: ExportKind | 'docx', suggested: string): string {
  const ext = `.${kind}`
  const last = suggested.split(/[\\/]/).pop() ?? ''
  let name = last.replace(/[<>:"|?*\u0000-\u001f\u007f]/g, '_').trim()
  if (name.toLowerCase().endsWith(ext)) name = name.slice(0, -ext.length)
  name = [...name].slice(0, MAX_EXPORT_NAME - ext.length).join('').replace(/[. ]+$/, '')
  return `${name || 'notes'}${ext}`
}

/**
 * The Save As dialog's starting path for a suggestion from the renderer. A
 * path on a local drive is kept, and so is a document on a network share that
 * is on the read list: the user opened it. Of any other path (another one on
 * a share, a device or relative path) only the file name is kept, so the
 * dialog never opens a network location the user did not choose. '' when
 * there is none.
 */
export function saveDialogDefaultPath(suggested: unknown): string {
  if (typeof suggested !== 'string') return ''
  if (isLocalDrivePath(suggested) || (isDocumentPathShape(suggested) && isAllowed(suggested))) return suggested
  return suggested.split(/[\\/]/).pop() ?? ''
}

/**
 * Runs the Save As dialog (`show`, starting at a path; null when cancelled)
 * until it yields a `.pdf` path the user really confirmed. A name typed
 * without `.pdf` gets it appended. Should the appended name be an existing
 * file the user never saw in the dialog, the dialog is shown again on that
 * name, so the native dialog asks before overwriting it. (Simpler than
 * handing the renderer a flag it must confirm.) `ext` is the extension to
 * make sure of ('.pdf' by default; '.txt' for a notes export), or a list of
 * them, any of which is kept ('.jpg', '.jpeg'); the first one is appended.
 */
export async function askSavePath(
  show: (defaultPath: string) => Promise<string | null>,
  defaultPath: string,
  exists: (path: string) => boolean,
  ext: string | readonly string[] = '.pdf'
): Promise<string | null> {
  const exts = typeof ext === 'string' ? [ext] : ext
  for (let start = defaultPath; ; ) {
    const chosen = await show(start)
    if (chosen === null) return null
    const kept = exts.some((e) => chosen.toLowerCase().endsWith(e))
    const path = kept ? chosen : withPdfExtension(chosen, exts[0])
    if (path === chosen || !exists(path)) return path
    start = path
  }
}

/** The existing `.pdf` files named on a command line, as absolute paths. */
export function pdfPathsFromArgv(argv: string[], cwd: string): string[] {
  return argv.map((arg) => resolve(cwd, arg)).filter(isExistingPdf)
}

/**
 * Reads a file, but only one that is on the allow list. The list is checked
 * before any file system call, so an arbitrary path never reaches the disk
 * or the network. A network path can only be on the list when the user chose
 * it in the open dialog or on the command line, or dropped the file.
 */
export async function readAllowed(path: string, maxBytes = MAX_FILE_BYTES): Promise<ReadFileResult> {
  if (!isAllowed(path)) return { ok: false, code: 'not-allowed' }
  try {
    // The stamp is taken before the read: if another program writes the file
    // in between, the next save sees a different file and asks the user,
    // rather than overwriting a change it never read.
    const info = await stat(path, { bigint: true })
    if (Number(info.size) > maxBytes) return { ok: false, code: 'too-large' }
    const bytes = await readFile(path)
    return { ok: true, bytes, stamp: toStamp(info) }
  } catch (error) {
    return { ok: false, code: readErrorCode(error) }
  }
}

const readErrorCode = (error: unknown): 'not-found' | 'read-failed' =>
  (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'not-found' : 'read-failed'

/** The stamp of a file on the allow list as it is now, without reading it; the list is checked as `readAllowed` does. */
export async function fileStamp(path: string): Promise<FileStampResult> {
  if (!isAllowed(path)) return { ok: false, code: 'not-allowed' }
  try {
    return { ok: true, stamp: toStamp(await stat(path, { bigint: true })) }
  } catch (error) {
    return { ok: false, code: readErrorCode(error) }
  }
}
