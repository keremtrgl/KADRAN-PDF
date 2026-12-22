import { createHash } from 'node:crypto'
import { basename, dirname, join } from 'node:path'
import { MAX_SOURCES, type PickedPdf, type SaveSplitResult } from '../shared/ipc'
import { exportDefaultName, isAllowed, isLocalDrivePath, MAX_FILE_BYTES, noteExportedFolder, noteSource, noteWritten } from './files'
import {
  createListedCheck,
  exportTargetRefused,
  looksLikePdf,
  MAX_EXPORT_BYTES,
  nodeSafeSaveFs,
  writeFileSafely,
  type SafeSaveFs
} from './safeSave'
import { readBounded } from './signatures'

/**
 * PDF files for the page tools: the PDFs the user picks to insert or merge
 * (`pickPdfs`), and the folder the parts of a split go to (`saveSplit`).
 * Paths never go to the page here and are put on no list: a picked file is
 * handed over as its bytes, and the split's files are written by the main
 * process alone. The dialogs come from the caller (ipc.ts), so these run
 * without Electron in tests.
 */

/** At most this many parts are written by one split. */
export const MAX_SPLIT_PARTS = 1000

/**
 * Shows the PDF picker (`show`, several files when `multi`; null or no path
 * when cancelled) and reads what was picked, the first file only unless
 * `multi`. Each file is read whole and named by the SHA-256 of its bytes;
 * one that cannot be read or is not a PDF is answered with its name and why.
 * All the files read together are at most `maxBytes` (MAX_FILE_BYTES, which
 * is also all a document's sources may take) and at most MAX_SOURCES: a
 * file past either limit is not read and is answered 'too-large'. Only
 * names go back, never a path, and no path is put on the lists the page
 * reads or writes by; main notes where each came from (`noteSource`), so a
 * merge is not written over it.
 */
export async function pickPdfs(
  multi: boolean,
  show: (multi: boolean) => Promise<string[] | null>,
  opts: { maxBytes?: number } = {}
): Promise<PickedPdf[] | 'cancelled'> {
  const paths = await show(multi)
  if (paths === null || paths.length === 0) return 'cancelled'
  const picked: PickedPdf[] = []
  let left = opts.maxBytes ?? MAX_FILE_BYTES
  let count = 0
  for (const path of multi ? paths : paths.slice(0, 1)) {
    const name = basename(path)
    const bytes = count < MAX_SOURCES ? await readBounded(path, left) : 'too-large'
    if (bytes === null) picked.push({ ok: false, name, reason: 'unreadable' })
    else if (bytes === 'too-large') picked.push({ ok: false, name, reason: 'too-large' })
    else if (!looksLikePdf(bytes)) picked.push({ ok: false, name, reason: 'not-pdf' })
    else {
      left -= bytes.length
      count++
      const id = createHash('sha256').update(bytes).digest('hex')
      noteSource(path, id)
      picked.push({ ok: true, name, id, bytes })
    }
  }
  return picked
}

/** The parts, when `parts` is a list of 1 to MAX_SPLIT_PARTS PDFs of at most `maxBytes` each; else null. */
function validParts(parts: unknown, maxBytes: number): Uint8Array[] | null {
  if (!Array.isArray(parts) || parts.length === 0 || parts.length > MAX_SPLIT_PARTS) return null
  const list: Uint8Array[] = []
  // Indexed: `for of` would read the holes of a sparse array as undefined too, but this says so.
  for (let i = 0; i < parts.length; i++) {
    const part: unknown = parts[i]
    if (!(part instanceof Uint8Array) || part.length > maxBytes || !looksLikePdf(part)) return null
    list.push(part)
  }
  return list
}

const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'

/**
 * Where a folder dialog for files made from `docPath` starts: that
 * document's folder when it is a read-listed path on a local drive (checked
 * before any file system call), else nowhere in particular (null).
 */
export function dialogStartFolder(docPath: unknown): string | null {
  return typeof docPath === 'string' && isLocalDrivePath(docPath) && isAllowed(docPath) ? dirname(docPath) : null
}

/**
 * The folder for a set of new files named `names` (safe file names): the
 * one the user chose in `chooseFolder` (starting at `start`; null when
 * cancelled: 'cancelled'). When any one of the files would be refused as an
 * export target (`exportTargetRefused`: a document the page may read or
 * write, or another name for one), the answer is 'not-allowed' and nothing
 * is asked. Files of those names that exist are asked about together, once
 * (`askOverwrite` with their names; false is 'cancelled'). `accepted` are
 * the targets that existed, which the user agreed to replace; any other
 * target was missing, and the writer must not replace a file that appears
 * there later. Nothing is written here; the writer checks each target again
 * just before writing it, with the same `listed` check, so the listed files
 * are looked at once for one export.
 */
export async function prepareFolderTargets(
  names: string[],
  start: string | null,
  chooseFolder: (start: string | null) => Promise<string | null>,
  askOverwrite: (names: string[]) => Promise<boolean>,
  fs: SafeSaveFs,
  listed = createListedCheck(fs)
): Promise<
  { ok: true; folder: string; targets: string[]; accepted: string[] } | { ok: false; reason: 'cancelled' | 'not-allowed' }
> {
  const folder = await chooseFolder(start)
  if (folder === null) return { ok: false, reason: 'cancelled' }
  const targets = names.map((name) => join(folder, name))

  for (const target of targets) {
    if (await exportTargetRefused(target, fs, listed)) return { ok: false, reason: 'not-allowed' }
  }
  const existing: number[] = []
  for (let i = 0; i < targets.length; i++) {
    try {
      await fs.stat(targets[i])
      existing.push(i)
    } catch (error) {
      // Any other error: the write tells (and fails) when it gets there.
      if (!isMissing(error)) existing.push(i)
    }
  }
  if (existing.length > 0 && !(await askOverwrite(existing.map((i) => names[i])))) {
    return { ok: false, reason: 'cancelled' }
  }
  return { ok: true, folder, targets, accepted: existing.map((i) => targets[i]) }
}

/**
 * The `saveSplit` request from the renderer, which is untrusted: writes the
 * parts of a split as `<name> - <n>.pdf` (n from 1) into the folder the user
 * chose in `chooseFolder` (null when cancelled).
 *
 * The request is checked before the dialog shows: `baseName` is a string,
 * made a safe file name as an export's is (`exportDefaultName`), and `parts`
 * 1 to 1000 PDFs of at most `maxBytes` (MAX_EXPORT_BYTES) each. The dialog
 * starts in the folder of `docPath` when that is a read-listed path on a
 * local drive, else nowhere in particular (null).
 *
 * When any one of the files would be refused as an export target
 * (`exportTargetRefused`: a document the page may read or write, or another
 * name for one), nothing is written ('not-allowed'). Files of those names
 * that exist are asked about together, once (`askOverwrite` with their
 * names; false is 'cancelled', nothing written). Then the parts are written
 * one by one like a save (temp file, rename), each target checked again
 * just before it is written (the lists may have changed while the user was
 * asked). A target that was missing when the user was asked must still be
 * missing: a file that appeared there since (another program's, say) is
 * never replaced ('not-allowed'). The first refusal or failure stops it, and
 * `written` says how many were written before. The paths are put on no list; each file written is
 * noted as this run's (`noteWritten`), so the page can ask to open it, and
 * at the end the folder (`noteExportedFolder`), so it can ask to show it.
 */
export async function saveSplit(
  baseName: unknown,
  parts: unknown,
  docPath: unknown,
  chooseFolder: (start: string | null) => Promise<string | null>,
  askOverwrite: (names: string[]) => Promise<boolean>,
  opts: { fs?: SafeSaveFs; maxBytes?: number; retryDelaysMs?: readonly number[] } = {}
): Promise<SaveSplitResult> {
  const list = validParts(parts, opts.maxBytes ?? MAX_EXPORT_BYTES)
  if (typeof baseName !== 'string' || list === null) return { ok: false, reason: 'failed', written: 0 }
  const stem = exportDefaultName('pdf', baseName).slice(0, -'.pdf'.length)
  const names = list.map((_, i) => `${stem} - ${i + 1}.pdf`)
  const fs = opts.fs ?? nodeSafeSaveFs

  const listed = createListedCheck(fs)
  const prepared = await prepareFolderTargets(names, dialogStartFolder(docPath), chooseFolder, askOverwrite, fs, listed)
  if (!prepared.ok) return { ok: false, reason: prepared.reason, written: 0 }
  const { folder, targets } = prepared
  const accepted = new Set(prepared.accepted)

  for (let i = 0; i < targets.length; i++) {
    if (await exportTargetRefused(targets[i], fs, listed)) return { ok: false, reason: 'not-allowed', written: i }
    if (!accepted.has(targets[i])) {
      try {
        await fs.stat(targets[i])
        // Something is there now that the user never agreed to replace.
        return { ok: false, reason: 'not-allowed', written: i }
      } catch (error) {
        if (!isMissing(error)) return { ok: false, reason: 'failed', written: i }
      }
    }
    const result = await writeFileSafely(targets[i], list[i], {
      expected: null,
      overwriteChanged: true,
      requirePdf: true,
      fs,
      retryDelaysMs: opts.retryDelaysMs
    })
    if (!result.ok) return { ok: false, reason: result.code, written: i }
    noteWritten(targets[i], result.stamp.ino)
  }
  try {
    // The message may offer to show the folder.
    noteExportedFolder(folder, (await fs.stat(folder)).ino.toString())
  } catch {
    // It cannot be shown then.
  }
  return { ok: true, folder, count: list.length }
}
