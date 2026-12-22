import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import {
  MAX_EXPORT_BYTES,
  MAX_IMAGE_PIXELS,
  type BeginPartsResult,
  type ImageKind,
  type PickedImage,
  type WritePartResult
} from '../shared/ipc'
import { exportDefaultName, noteExported, noteExportedFolder } from './files'
import { dialogStartFolder, prepareFolderTargets } from './pdfFiles'
import {
  createListedCheck,
  exportBytesFit,
  exportTargetRefused,
  nodeSafeSaveFs,
  writeFileSafely,
  type ListedCheck,
  type SafeSaveFs
} from './safeSave'
import { readImageFile } from './signatures'

/**
 * Image files for the conversions: the images the user picks to make a PDF
 * of (`pickImages`), and the folder a page image export of several pages is
 * written to, part by part (`PartsSessions`). As in pdfFiles.ts, paths never
 * go to the page and are put on no list the page reads or writes by: a
 * picked image is handed over as its bytes, and the parts are written by the
 * main process alone. The dialogs come from the caller (ipc.ts), so these
 * run without Electron in tests.
 */

/** At most this many images are read by one pick. */
export const MAX_PICKED_IMAGES = 100
/** A picked image is at most this large. */
export const MAX_PICKED_IMAGE_BYTES = 50 * 1024 ** 2
/**
 * The picked images together are at most this large: the engine holds them,
 * MuPDF's objects made of them and the PDF built, about three times as much.
 */
export const MAX_PICKED_TOTAL_BYTES = 256 * 1024 ** 2
/** One page image export writes at most this many parts. */
export const MAX_IMAGE_PARTS = 10_000

/**
 * Shows the image picker (`show`; null or no path when cancelled) and reads
 * what was picked, in order. Each file is read with `readImageFile`: a PNG
 * or JPEG by its bytes, of at most `maxBytes` (50 MB) and `maxPixels`
 * (MAX_IMAGE_PIXELS, as its header claims). At most `maxFiles` (100) are
 * read, `maxTotal` bytes (256 MB) in all; a file past either limit is not
 * read and is answered 'too-large'. A file that is not a PNG or JPEG (or
 * whose header gives no size) is 'unsupported', one that cannot be read
 * 'unreadable'. Only names go back, never a path, and no path is put on any
 * list.
 */
export async function pickImages(
  show: () => Promise<string[] | null>,
  opts: { maxFiles?: number; maxBytes?: number; maxTotal?: number; maxPixels?: number } = {}
): Promise<PickedImage[] | 'cancelled'> {
  const paths = await show()
  if (paths === null || paths.length === 0) return 'cancelled'
  const maxFiles = opts.maxFiles ?? MAX_PICKED_IMAGES
  const maxBytes = opts.maxBytes ?? MAX_PICKED_IMAGE_BYTES
  const maxPixels = opts.maxPixels ?? MAX_IMAGE_PIXELS
  let left = opts.maxTotal ?? MAX_PICKED_TOTAL_BYTES
  let count = 0
  const picked: PickedImage[] = []
  for (const path of paths) {
    const name = basename(path)
    if (count >= maxFiles) {
      picked.push({ ok: false, name, reason: 'too-large' })
      continue
    }
    const read = await readImageFile(path, { maxBytes: Math.min(maxBytes, left), maxPixels })
    if (read.ok) {
      left -= read.bytes.length
      count++
      picked.push({ ok: true, name, bytes: read.bytes })
    } else if (read.reason === 'too-large' || read.reason === 'unsupported') {
      picked.push({ ok: false, name, reason: read.reason })
    } else {
      picked.push({ ok: false, name, reason: 'unreadable' })
    }
  }
  return picked
}

/** The pages, when `pages` is a list of 1 to MAX_IMAGE_PARTS 0-based page numbers in strictly increasing order; else null. */
function validPages(pages: unknown): number[] | null {
  if (!Array.isArray(pages) || pages.length === 0 || pages.length > MAX_IMAGE_PARTS) return null
  const list: number[] = []
  // Indexed: `for of` would read the holes of a sparse array as undefined too, but this says so.
  for (let i = 0; i < pages.length; i++) {
    const page: unknown = pages[i]
    if (!Number.isSafeInteger(page) || (page as number) < 0) return null
    if (i > 0 && (page as number) <= list[i - 1]) return null
    list.push(page as number)
  }
  return list
}

const isImageKind = (kind: unknown): kind is ImageKind => kind === 'png' || kind === 'jpg'

interface Session {
  token: string
  kind: ImageKind
  /** The folder the user chose, and its file index when it could be looked at (noted once a part is written). */
  folder: string
  folderIno: string | null
  targets: string[]
  /** The targets that existed when the user was asked: the only files the user agreed to replace. */
  accepted: Set<string>
  /** What the listed files answered, for all the parts. */
  listed: ListedCheck
  /** How many parts were written; the next one goes to `targets[written]`. */
  written: number
  /** False once the session is closed: by its last part, a failure, a misuse or `end`. Its count stays until `end`. */
  open: boolean
  /** The part being written, if any. */
  running: Promise<WritePartResult> | null
}

const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'

const FAILED: WritePartResult = { ok: false, reason: 'failed' }

/**
 * The page image exports to a folder [KS-1], one session per window
 * (`owner`, its webContents id) at a time: `begin` asks for the folder and
 * which files may be replaced, then `write` puts the parts there one after
 * another, as they are drawn, so the page never holds more than one. The
 * file of a part is `<baseName> - <n>.<png|jpg>`, n being its page's number
 * (1-based).
 *
 * Everything the page sends is untrusted: a token is only good for the
 * window that began its session, and anything wrong closes the session.
 */
export class PartsSessions {
  private readonly sessions = new Map<number, Session>()
  /** Counts each window's drops, so a session begun before a drop is not opened after it. */
  private readonly epochs = new Map<number, number>()
  private readonly fs: SafeSaveFs
  private readonly maxBytes: number
  private readonly retryDelaysMs: readonly number[] | undefined

  constructor(opts: { fs?: SafeSaveFs; maxBytes?: number; retryDelaysMs?: readonly number[] } = {}) {
    this.fs = opts.fs ?? nodeSafeSaveFs
    this.maxBytes = opts.maxBytes ?? MAX_EXPORT_BYTES
    this.retryDelaysMs = opts.retryDelaysMs
  }

  /**
   * The `beginImageParts` request. It is checked before the dialog shows:
   * `kind` is 'png' or 'jpg', `baseName` a string (made a safe file name as
   * an export's is), `pages` 1 to 10 000 0-based page numbers in strictly
   * increasing order ('failed' otherwise). The window's session before this
   * one is closed. The folder dialog starts in the folder of `docPath` when
   * that is a read-listed path on a local drive. When any one of the files
   * would be refused as an export target, nothing is written
   * ('not-allowed'); those that exist are asked about once (no:
   * 'cancelled'). A session the window dropped meanwhile (it reloaded or
   * closed) is not opened ('failed'). The files that existed are the only
   * ones a part may replace (see `write`).
   */
  async begin(
    owner: number,
    kind: unknown,
    baseName: unknown,
    pages: unknown,
    docPath: unknown,
    chooseFolder: (start: string | null) => Promise<string | null>,
    askOverwrite: (names: string[]) => Promise<boolean>
  ): Promise<BeginPartsResult> {
    this.drop(owner)
    const list = validPages(pages)
    if (!isImageKind(kind) || typeof baseName !== 'string' || list === null) return { ok: false, reason: 'failed' }
    const epoch = this.epochs.get(owner)
    const stem = exportDefaultName(kind, baseName).slice(0, -`.${kind}`.length)
    const names = list.map((page) => `${stem} - ${page + 1}.${kind}`)
    const listed = createListedCheck(this.fs)
    const prepared = await prepareFolderTargets(names, dialogStartFolder(docPath), chooseFolder, askOverwrite, this.fs, listed)
    if (!prepared.ok) return prepared
    let folderIno: string | null = null
    try {
      folderIno = (await this.fs.stat(prepared.folder)).ino.toString()
    } catch {
      // Not shown in its folder later; the parts are written all the same.
    }
    if (this.epochs.get(owner) !== epoch) return { ok: false, reason: 'failed' }
    const token = randomUUID()
    this.sessions.set(owner, {
      token,
      kind,
      folder: prepared.folder,
      folderIno,
      targets: prepared.targets,
      accepted: new Set(prepared.accepted),
      listed,
      written: 0,
      open: true,
      running: null
    })
    return { ok: true, token, folder: prepared.folder }
  }

  /**
   * The `writeImagePart` request: writes `bytes` to the session's next file,
   * like a save (temp file, rename; a failed write leaves no temp file and
   * the file there as it was). The bytes must be an image of the session's
   * kind, of at most MAX_EXPORT_BYTES, and the target is checked again
   * (`exportTargetRefused`: 'not-allowed'). A target that was missing when
   * the user was asked must still be missing: a file that appeared there
   * since (another program's, say) is never replaced ('not-allowed'). A
   * token that is not the window's open session's is 'failed'. The first
   * failure, and the last part, close the session. Each file written is
   * noted as exported, and the folder once its first part is written.
   */
  async write(owner: number, token: unknown, bytes: unknown): Promise<WritePartResult> {
    const session = this.sessions.get(owner)
    if (session === undefined || typeof token !== 'string' || session.token !== token || !session.open) return FAILED
    // Parts come one after another; one sent while another is being written is a misuse.
    if (session.running !== null) {
      session.open = false
      return FAILED
    }
    if (!(bytes instanceof Uint8Array) || bytes.length === 0 || bytes.length > this.maxBytes || !exportBytesFit(session.kind, bytes)) {
      session.open = false
      return FAILED
    }
    // Set before anything is awaited, so a part sent meanwhile (and `end`) sees it.
    const running = this.writeNext(session, bytes)
    session.running = running
    try {
      return await running
    } finally {
      session.running = null
    }
  }

  /** Writes `bytes` to the session's next target (see `write`), closing the session on any failure. */
  private async writeNext(session: Session, bytes: Uint8Array): Promise<WritePartResult> {
    try {
      const target = session.targets[session.written]
      if (await exportTargetRefused(target, this.fs, session.listed)) {
        session.open = false
        return { ok: false, reason: 'not-allowed' }
      }
      if (!session.accepted.has(target)) {
        try {
          await this.fs.stat(target)
          // Something is there now that the user never agreed to replace.
          session.open = false
          return { ok: false, reason: 'not-allowed' }
        } catch (error) {
          if (!isMissing(error)) {
            session.open = false
            return FAILED
          }
        }
      }
      const result = await writeFileSafely(target, bytes, {
        expected: null,
        overwriteChanged: true,
        requirePdf: false,
        fs: this.fs,
        retryDelaysMs: this.retryDelaysMs
      })
      if (!result.ok) {
        session.open = false
        return { ok: false, reason: result.code }
      }
      noteExported(target, result.stamp.ino)
      if (session.written === 0 && session.folderIno !== null) noteExportedFolder(session.folder, session.folderIno)
      session.written++
      if (session.written === session.targets.length) session.open = false
      return { ok: true }
    } catch {
      session.open = false
      return FAILED
    }
  }

  /**
   * The `endImageParts` request: closes the window's session of `token` and
   * answers how many parts it wrote, counting a part still being written
   * once it is done (0 for any other token).
   */
  async end(owner: number, token: unknown): Promise<number> {
    const session = this.sessions.get(owner)
    if (session === undefined || typeof token !== 'string' || session.token !== token) return 0
    this.sessions.delete(owner)
    session.open = false
    if (session.running !== null) await session.running.catch(() => {})
    return session.written
  }

  /** Closes the window's session, if any (it reloaded or closed, or begins another one). */
  drop(owner: number): void {
    this.sessions.delete(owner)
    this.epochs.set(owner, (this.epochs.get(owner) ?? 0) + 1)
  }
}
