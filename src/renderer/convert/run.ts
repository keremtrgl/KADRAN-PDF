// How the conversions run: what goes to the engine and to the main process,
// in which order, and what the user is told. The documents never change. No
// DOM; the engine and the main process come in through `ConvertDeps`.
import type { EngineClient } from '../engine/client'
import type { ImageSpec, ImagesLayout } from '../engine/types'
import type { WrittenAction } from '../pages/dialogKit'
import { savedNotice, stem, type Notice } from '../pages/pageActions'
import type { DocModel } from '../state/docModel'
import {
  MAX_EXPORT_BYTES,
  type Api,
  type PdfToWordResult,
  type SaveErrorCode,
  type SaveExportResult,
  type WordToPdfResult
} from '../../shared/ipc'
import { textFileBytes } from './textFile'

export interface ConvertDeps {
  engine: Pick<EngineClient, 'pageImage' | 'pageText' | 'currentBytes' | 'imagesToPdf'>
  api: Pick<
    Api,
    | 'saveExport'
    | 'beginImageParts'
    | 'writeImagePart'
    | 'endImageParts'
    | 'pickImages'
    | 'pdfToWord'
    | 'onConvertProgress'
    | 'cancelConversion'
    | 'officeConverters'
    | 'wordToPdf'
    | 'openLibreOfficeDownload'
    | 'showInFolder'
  >
  model: Pick<DocModel, 'idle'>
  /** The text of an i18n key (a suggested file name). */
  t(key: string, values?: Record<string, string>): string
  /** Shows a message; `action`: what it offers to do with the file (or folder) just written. */
  notify(notice: Notice, action?: WrittenAction): void
  /** Opens a PDF this run wrote in a tab. */
  openWritten(path: string): Promise<void>
}

/**
 * What a conversion came to: the file (`path`) or the folder it wrote,
 * cancelled (by the user, or because the document went) after so many files
 * (`notice`: what a user who stopped it is told, while its dialog is there),
 * or why it failed.
 */
export type ConvertOutcome =
  | { kind: 'done'; notice: Notice; path?: string; folder?: string }
  | { kind: 'cancelled'; written: number; notice?: Notice }
  | { kind: 'failed'; notice: Notice }

/** The pages to convert (ascending) of a document, its tab's name and its path. */
interface PagesRequest {
  docId: string
  pages: number[]
  name: string
  docPath: string
}

type ImagesRequest = PagesRequest & { spec: ImageSpec }
type OnProgress = (done: number, total: number) => void

const cancelled = (written = 0): ConvertOutcome => ({ kind: 'cancelled', written })
const failed = (notice: Notice): ConvertOutcome => ({ kind: 'failed', notice })

/** The engine drew no page (see PageImageResult). `page` is 0-based. */
const tooLarge = (page: number): ConvertOutcome =>
  failed({ key: 'convert.image.tooLargeShort', values: { page: String(page + 1) } })

/** Main was asked and answered that nothing was written: after a stop, or because a file dialog was cancelled. */
const cancelledAtMain = (key: string, signal: AbortSignal): ConvertOutcome =>
  signal.aborted ? { kind: 'cancelled', written: 0, notice: { key } } : cancelled()

/** A call threw: the document went meanwhile (so the job was stopped), or something is wrong. */
function threw(error: unknown, key: string, signal: AbortSignal): ConvertOutcome {
  if (signal.aborted) return cancelled()
  console.error('A conversion failed:', error)
  return failed({ key })
}

/** What a saved (or refused) export came to; `done` is its message's key. */
function saved(result: SaveExportResult, done: string): ConvertOutcome {
  const notice = savedNotice(result, done)
  if (notice === null) return cancelled()
  return result.ok ? { kind: 'done', notice, path: result.path } : failed(notice)
}

/**
 * Saves pages as images of the document as it is shown, unsaved edits
 * included: one page as a file the user names, several in a folder the user
 * chooses (`exportParts`). A stop (`signal`) takes effect before the next
 * page; what is written stays.
 */
export async function exportImages(
  deps: ConvertDeps,
  req: ImagesRequest,
  onProgress: OnProgress,
  signal: AbortSignal
): Promise<ConvertOutcome> {
  try {
    return await (req.pages.length === 1 ? exportOne(deps, req, signal) : exportParts(deps, req, onProgress, signal))
  } catch (error) {
    return threw(error, 'convert.image.failed', signal)
  }
}

async function exportOne(deps: ConvertDeps, req: ImagesRequest, signal: AbortSignal): Promise<ConvertOutcome> {
  const [page] = req.pages
  await deps.model.idle(req.docId)
  const image = await deps.engine.pageImage(req.docId, page, req.spec)
  if (signal.aborted) return cancelled()
  if (!image.ok) return tooLarge(page)
  const name = `${stem(req.name)} - ${page + 1}`
  return saved(await deps.api.saveExport(req.spec.format, name, image.bytes, req.docPath), 'convert.image.done')
}

/**
 * Several pages, as `<name> - <page>.<ext>` in a folder: it is asked for
 * first, then each page is drawn and written before the next one (never more
 * than one is held here) [KS-1]. The session this opens in the main process
 * is closed however the job ends.
 */
async function exportParts(
  deps: ConvertDeps,
  req: ImagesRequest,
  onProgress: OnProgress,
  signal: AbortSignal
): Promise<ConvertOutcome> {
  const { engine, api, model } = deps
  const { docId, pages, spec } = req
  const begun = await api.beginImageParts(spec.format, stem(req.name), pages, req.docPath)
  if (!begun.ok) {
    return begun.reason === 'cancelled' ? cancelled() : failed({ key: `pages.saveError.${begun.reason}` })
  }
  const { token, folder } = begun
  let written = 0

  const writeParts = async (): Promise<ConvertOutcome> => {
    await model.idle(docId)
    for (const page of pages) {
      if (signal.aborted) return cancelled()
      const image = await engine.pageImage(docId, page, spec)
      if (signal.aborted) return cancelled()
      if (!image.ok) return tooLarge(page)
      const part = await api.writeImagePart(token, image.bytes)
      if (!part.ok) return failed({ key: `pages.saveError.${part.reason}` })
      written++
      onProgress(written, pages.length)
    }
    return { kind: 'done', notice: { key: 'pages.split.done', values: { files: String(written), folder } }, folder }
  }

  const outcome = await writeParts().catch((error: unknown) => threw(error, 'convert.image.failed', signal))
  // The main process's own count, when it answers.
  const count = await api.endImageParts(token).catch(() => written)
  return outcome.kind === 'cancelled' ? cancelled(count) : outcome
}

/**
 * Saves the text of pages of the document as it is shown (unsaved notes and
 * form values included) as one text file (`textFileBytes`), which the user
 * names at the end. A stop (`signal`) takes effect before the next page;
 * then nothing is written.
 */
export async function exportText(
  deps: ConvertDeps,
  req: PagesRequest,
  onProgress: OnProgress,
  signal: AbortSignal
): Promise<ConvertOutcome> {
  try {
    await deps.model.idle(req.docId)
    const texts: string[] = []
    for (const page of req.pages) {
      if (signal.aborted) return cancelled()
      texts.push(await deps.engine.pageText(req.docId, page))
      onProgress(texts.length, req.pages.length)
    }
    if (signal.aborted) return cancelled()
    const result = await deps.api.saveExport('txt', stem(req.name), textFileBytes(texts), req.docPath)
    return saved(result, 'convert.text.done')
  } catch (error) {
    return threw(error, 'convert.text.failed', signal)
  }
}

/** A picked image, under the name it is shown with. */
export interface NamedImage {
  name: string
  bytes: Uint8Array
}

/**
 * Makes a PDF of images, one page each in their order, and saves it under
 * the first one's name. The engine gets copies (it takes the bytes it is
 * given), so the same images can be tried again. `corrupt`: the image it
 * could not open, when nothing was made.
 */
export async function buildPdfFromImages(
  deps: ConvertDeps,
  images: NamedImage[],
  layout: ImagesLayout
): Promise<ConvertOutcome | { kind: 'corrupt'; index: number }> {
  try {
    const built = await deps.engine.imagesToPdf(
      images.map(({ bytes }) => bytes.slice()),
      layout
    )
    if (!built.ok) return { kind: 'corrupt', index: built.index }
    // Main would refuse it without saying why.
    if (built.bytes.length > MAX_EXPORT_BYTES) return failed({ key: 'convert.images.outputTooLarge' })
    const name = deps.t('convert.images.fileName', { name: images[0].name.replace(/\.[^.]+$/, '') })
    return saved(await deps.api.saveExport('pdf', name, built.bytes, ''), 'convert.images.done')
  } catch (error) {
    console.error('A conversion failed:', error)
    return failed({ key: 'convert.images.failed' })
  }
}

/** Why a file could not be saved, where the conversion has nothing of its own to add. */
const SAVE_FAILURES = {
  'not-allowed': 'pages.saveError.not-allowed',
  'read-only': 'pages.saveError.read-only',
  locked: 'pages.saveError.locked',
  'no-permission': 'pages.saveError.no-permission',
  'disk-full': 'pages.saveError.disk-full'
} satisfies Record<Exclude<SaveErrorCode, 'changed-on-disk' | 'failed'>, string>

type Reason<T> = Extract<T, { ok: false }> extends { reason: infer R } ? R : never

/** The message for every way a PDF to Word conversion fails; a cancelled one says at most that it was stopped. */
export const TO_WORD_FAILURES: Record<Exclude<Reason<PdfToWordResult>, 'cancelled'>, string> = {
  ...SAVE_FAILURES,
  busy: 'convert.word.busy',
  'no-helper': 'convert.word.no-helper',
  encrypted: 'convert.word.encrypted',
  timeout: 'convert.word.timeout',
  'changed-on-disk': 'convert.word.changed-on-disk',
  failed: 'convert.word.failed'
}

/** Why main holds a Word file until the user confirms it. */
export type HeldReason = 'from-internet' | 'remote-content'

/** The same for Word to PDF, where a held file is asked about. */
export const TO_PDF_FAILURES: Record<Exclude<Reason<WordToPdfResult>, 'cancelled' | HeldReason>, string> = {
  ...SAVE_FAILURES,
  'no-converter': 'convert.wordToPdf.none',
  unsupported: 'convert.wordToPdf.unsupported',
  'too-large': 'convert.wordToPdf.too-large',
  unreadable: 'convert.wordToPdf.unreadable',
  busy: 'convert.wordToPdf.busy',
  // It needs no helper: never answered.
  'no-helper': 'convert.wordToPdf.failed',
  encrypted: 'convert.wordToPdf.encrypted',
  timeout: 'convert.wordToPdf.timeout',
  'changed-on-disk': 'convert.wordToPdf.changed-on-disk',
  failed: 'convert.wordToPdf.failed'
}

/**
 * A conversion in another process: a stop while `request` is open cancels it
 * there. Not before or after that, when the conversion that runs (if any) is
 * not this one.
 */
async function cancellable<T>(deps: ConvertDeps, signal: AbortSignal, request: () => Promise<T>): Promise<T> {
  const cancel = (): void => {
    deps.api
      .cancelConversion()
      .catch((error: unknown) => console.error('The conversion could not be cancelled:', error))
  }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    return await request()
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}

const fileName = (path: string): string => path.split(/[\\/]/).pop() ?? ''

/** The stop came too late: the file was written all the same. Not told as a success. */
const finishedAnyway = (path: string): ConvertOutcome => ({
  kind: 'done',
  notice: { key: 'convert.finishedAnyway', values: { name: fileName(path) } },
  path
})

/** At most this many of the pages left out are named. */
const MAX_NAMED_PAGES = 20

/** Pages (1-based, as main gives them) as the user reads them. */
function pageList(pages: number[]): string {
  const named = pages.slice(0, MAX_NAMED_PAGES).join(', ')
  return pages.length > MAX_NAMED_PAGES ? `${named}, …` : named
}

/** A Word file that was written without some of the pages; the notice names them. */
export interface Incomplete {
  kind: 'incomplete'
  notice: Notice
  path: string
}

/** A document to convert: its tab's name, its path, and whether it is encrypted now. */
interface WordRequest {
  docId: string
  name: string
  docPath: string
  encrypted(): boolean
}

/**
 * Converts the document as it is shown to a Word file, which the user names
 * first (main asks). An encrypted document is never read for it, also when
 * it became encrypted meanwhile. A stop (`signal`) cancels the conversion;
 * then nothing is said, unless the file was written all the same. Pages that
 * could not be converted are named: `incomplete`, or a message after a stop.
 */
export async function exportWord(
  deps: ConvertDeps,
  req: WordRequest,
  onProgress: OnProgress,
  signal: AbortSignal
): Promise<ConvertOutcome | Incomplete> {
  const { engine, api, model } = deps
  const encrypted = (): ConvertOutcome => failed({ key: TO_WORD_FAILURES.encrypted })
  try {
    await model.idle(req.docId)
    if (signal.aborted) return cancelled()
    if (req.encrypted()) return encrypted()
    const bytes = await engine.currentBytes(req.docId)
    if (signal.aborted) return cancelled()
    if (req.encrypted()) return encrypted()

    const unsubscribe = api.onConvertProgress(({ done, total }) => onProgress(done, total))
    let result: PdfToWordResult
    try {
      result = await cancellable(deps, signal, () => api.pdfToWord(bytes, `${stem(req.name)}.docx`, req.docPath))
    } finally {
      unsubscribe()
    }
    if (!result.ok) {
      if (result.reason === 'cancelled') return cancelledAtMain('convert.word.cancelled', signal)
      return signal.aborted ? cancelled() : failed({ key: TO_WORD_FAILURES[result.reason] })
    }
    const { path, skipped } = result
    const name = fileName(path)
    if (skipped.length > 0) {
      const notice = { key: 'convert.word.skipped', values: { name, pages: pageList(skipped) } }
      return { kind: signal.aborted ? 'done' : 'incomplete', notice, path }
    }
    if (signal.aborted) return finishedAnyway(path)
    return { kind: 'done', notice: { key: 'convert.word.done', values: { name } }, path }
  } catch (error) {
    return threw(error, 'convert.word.failed', signal)
  }
}

/**
 * Converts a Word file to a PDF (main asks for both and keeps their paths)
 * and opens it in a tab. `confirmed`: the user agreed to convert the
 * file main holds; one that needs this is answered as why it does. A
 * stop (`signal`) cancels the conversion; then no tab is opened and no more
 * is said than that, unless the PDF was written all the same.
 */
export async function convertWordFile(
  deps: ConvertDeps,
  confirmed: boolean,
  signal: AbortSignal
): Promise<ConvertOutcome | { kind: 'from-internet' } | { kind: 'remote-content' }> {
  const { api } = deps
  try {
    const result = await cancellable(deps, signal, () =>
      confirmed ? api.wordToPdf({ confirmHeld: true }) : api.wordToPdf()
    )
    if (!result.ok) {
      if (result.reason === 'cancelled') return cancelledAtMain('convert.wordToPdf.cancelled', signal)
      if (signal.aborted) return cancelled()
      if (result.reason === 'from-internet' || result.reason === 'remote-content') return { kind: result.reason }
      return failed({ key: TO_PDF_FAILURES[result.reason] })
    }
    if (signal.aborted) return finishedAnyway(result.path)
    // First: what it says when it cannot open the PDF gives way to where the PDF is.
    await deps.openWritten(result.path).catch((error: unknown) => console.error('The new PDF could not be opened:', error))
    return { kind: 'done', notice: { key: 'convert.wordToPdf.done', values: { name: fileName(result.path) } } }
  } catch (error) {
    return threw(error, 'convert.wordToPdf.failed', signal)
  }
}
