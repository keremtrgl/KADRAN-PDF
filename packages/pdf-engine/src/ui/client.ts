// Promise-based RPC client for the engine worker (see handler.ts for the
// other end). Page indices are 0-based.
import type { OverlayFontId } from '../core/limits'
import type { Match } from './find'
import type { EngineMethod, EngineRequest, EngineResponse } from './handler'
import { canonicalImages, canonicalImagesLayout, canonicalProtect, hasHan } from './ops'
import type {
  AddSourceResult,
  AnnotInfo,
  CompressLevel,
  DocInfo,
  EditOp,
  EditResult,
  HistoryAction,
  ImageSpec,
  ImagesLayout,
  ImagesToPdfResult,
  LinkItem,
  MergePart,
  NoteItem,
  OpenResult,
  OutlineItem,
  PageChar,
  PageImageResult,
  PrintParts,
  ProtectSpec,
  Rotation,
  SaveSnapshot,
  SourceId,
  WidgetInfo
} from './types'

/**
 * A checked copy of a `ProtectSpec | null` to send; a spec that does not
 * pass `canonicalProtect` throws what the worker would answer, an
 * 'EditError' 'invalid', so that it is never sent.
 */
function protectToSend(spec: ProtectSpec | null): ProtectSpec | null {
  if (spec === null) return null
  const copy = canonicalProtect(spec)
  if (copy) return copy
  throw invalid()
}

/** What the worker answers to arguments that do not pass its checks: an 'EditError' 'invalid'. */
function invalid(): Error {
  const error = new Error('invalid')
  error.name = 'EditError'
  return error
}

export interface EngineClient {
  /** Never rejects for a bad file or password; those come back in the result. */
  open(docId: string, bytes: Uint8Array, password?: string): Promise<OpenResult>
  render(docId: string, page: number, scale: number, rotation: Rotation): Promise<ImageBitmap>
  /**
   * Draws a page for printing: `all` with its notes and form fields, `document`
   * without the notes, `forms` only the fields on white. The page's own
   * /Rotate is applied, no view rotation; `scale` is lowered for a page whose
   * longer side would pass MAX_PRINT_SIDE pixels. Unknown `parts` reject
   * with an 'EditError' 'invalid'.
   */
  renderForPrint(docId: string, page: number, scale: number, parts: PrintParts): Promise<ImageBitmap>
  chars(docId: string, page: number): Promise<PageChar[]>
  outline(docId: string): Promise<OutlineItem[]>
  links(docId: string, page: number): Promise<LinkItem[]>
  /** Annotations of a page, without popups, links and form widgets. */
  annots(docId: string, page: number): Promise<AnnotInfo[]>
  /** Form field widgets of a page. */
  widgets(docId: string, page: number): Promise<WidgetInfo[]>
  /** Indices of the pages that have form fields, ascending. */
  fieldPages(docId: string): Promise<number[]>
  /**
   * Applies one edit as one undo step. A refused edit rejects with an error
   * named 'EditError' whose message is the `EditFailure`; when the edit
   * failed after it had begun, the history keeps it anyway and the error has
   * `logged: true` and `index`, its place in the history (`EngineError`). A
   * stamp's image bytes are copied to the worker, not transferred.
   */
  edit(docId: string, op: EditOp): Promise<EditResult>
  /** Undoes the last step; resolves with the pages that changed (none when there was nothing to undo). */
  undo(docId: string): Promise<EditResult>
  redo(docId: string): Promise<EditResult>
  /**
   * Runs a recorded history (`HistoryAction`s) on the document again, in
   * order. `pages` and `created` are empty; `info` and `origins` come as
   * after an edit when the history changed the page layout, and `actions`
   * when the ids came out as others than recorded (`PdfCore.replayResult`).
   */
  replay(docId: string, actions: HistoryAction[]): Promise<EditResult>
  /**
   * The bytes to save: the opened bytes with the whole history replayed on a
   * separate copy; the open document does not change. The bytes are moved
   * out of the worker. Rejects with a 'SaveError' whose message is the
   * `SaveFailure` instead of handing over doubtful bytes; on
   * 'repaired-after-open' the open document may have lost edits and the UI
   * must tell the user.
   *
   * Safe order for a save: `snapshot`, write the bytes (a retry writes the
   * same bytes), hash or log them if needed, and `rebase` last: it detaches
   * them.
   */
  snapshot(docId: string): Promise<SaveSnapshot>
  /**
   * After the bytes of the snapshot with `revision` were written, starts
   * afresh on them: they become the base, the document is reopened from them
   * (same password) and the undo history empties. Annotation ids may change.
   * Rejects with a 'SaveError' (message 'stale') when the document changed
   * after that snapshot; then nothing changes. `bytes` are transferred to the
   * worker: their buffer is detached and must not be used again, so call
   * this last (see `snapshot`).
   */
  rebase(docId: string, bytes: Uint8Array, revision: number): Promise<DocInfo>
  /** Every note of the document as it is now, for the notes export (see `PdfCore.noteItems`). */
  notes(docId: string): Promise<NoteItem[]>
  /** Lays HTML out on A4 pages as a new PDF, in the worker; needs no open document. */
  notesPdf(html: string): Promise<Uint8Array>
  /**
   * Registers a PDF that `insert-pdf` ops of the document can take pages
   * from, under `id` (the SHA-256 of `bytes`, see `PdfCore.addSource`).
   * `bytes` are transferred to the worker: their buffer is detached.
   */
  addSource(docId: string, id: SourceId, bytes: Uint8Array): Promise<AddSourceResult>
  /** The bytes of a registered source (a copy), or null when there is none under `id`. */
  sourceBytes(docId: string, id: SourceId): Promise<Uint8Array | null>
  /**
   * Registers the bytes of Windows font `id` for the overlay ops of every
   * document that name it (see `PdfCore.addFont`); needs no open document.
   * `bytes` are transferred to the worker: their buffer is detached.
   */
  addFont(id: OverlayFontId, bytes: Uint8Array): Promise<void>
  /*
   * The new file tools: each makes a new PDF from the document as it is now
   * (its unsaved edits included) and leaves the document as it is. They need
   * the owner rights (`permissions.owner`), or reject with an 'EditError'
   * 'not-permitted'; an argument that does not pass the checks rejects with
   * 'EditError' 'invalid' (a `ProtectSpec` before it is sent). Passwords are
   * in no error message. The new bytes are moved out of the worker.
   */
  /** Pages `pages` (strictly ascending) as a new PDF, encrypted with `protect` when given [KS-4]. */
  extract(docId: string, pages: number[], protect: ProtectSpec | null): Promise<Uint8Array>
  /** One new PDF per group of pages (each strictly ascending), each encrypted with `protect` when given. */
  split(docId: string, groups: number[][], protect: ProtectSpec | null): Promise<Uint8Array[]>
  /**
   * 2..50 parts one after the other as a new PDF, with one outline item per
   * part (`title`): an open document as it is now, or the bytes of a file
   * (transferred to the worker: their buffers are detached), MAX_FILE_BYTES
   * at most in all.
   */
  merge(parts: MergePart[]): Promise<Uint8Array>
  /** The document compressed; it keeps its password. The result may be no smaller: the caller compares. */
  compress(docId: string, level: CompressLevel): Promise<Uint8Array>
  /** The document under new passwords and permissions (`spec`), or without any password (null). */
  protect(docId: string, spec: ProtectSpec | null): Promise<Uint8Array>
  /**
   * Page `page` as it is shown now (unsaved notes included) as a PNG or JPEG
   * file, or `too-large` when it does not fit the pixel budget at that DPI.
   * Needs the owner rights ('EditError' 'not-permitted'); a page that is not
   * a whole number of the document or a spec that does not pass
   * `canonicalImageSpec` is 'invalid'. The bytes are moved out of the worker.
   */
  pageImage(docId: string, page: number, spec: ImageSpec): Promise<PageImageResult>
  /**
   * The text of page `page` as it is shown now (unsaved notes and form
   * values included), in MuPDF's reading order. Needs the owner rights
   * ('EditError' 'not-permitted'); a page that is not a whole number of the
   * document is 'invalid'.
   */
  pageText(docId: string, page: number): Promise<string>
  /**
   * The document as it is now (unsaved changes included) as the bytes of a
   * PDF file, encrypted like the file; the open document does not change.
   * Needs the owner rights ('EditError' 'not-permitted'). The bytes are moved
   * out of the worker.
   */
  currentBytes(docId: string): Promise<Uint8Array>
  /**
   * A new PDF of 1..MAX_IMAGES PNG or JPEG files (MAX_IMAGES_BYTES at most
   * in all), one page each, laid out by `layout`; needs no open document.
   * The first image MuPDF cannot open comes back as `corrupt` with its
   * index, and nothing is built. Images or a layout that do not pass the
   * checks reject with an 'EditError' 'invalid' before anything is sent.
   * The images' buffers are transferred to the worker (each once): they are
   * detached, so pass copies to be able to try again. The PDF is moved out.
   */
  imagesToPdf(images: Uint8Array[], layout: ImagesLayout): Promise<ImagesToPdfResult>
  /**
   * Searches the pages in order and resolves with the total number of
   * matches. `onPage` is called once for every page that has matches (never
   * with an empty list). After `signal` aborts, no further page is searched,
   * `onPage` is not called again and the promise rejects with the signal's
   * reason (an `AbortError` by default), even when the page that was in
   * flight failed (e.g. because the document was closed meanwhile).
   */
  search(
    docId: string,
    query: string,
    caseSensitive: boolean,
    onPage: (m: Match[]) => void,
    signal: AbortSignal
  ): Promise<number>
  close(docId: string): Promise<void>
  /**
   * A worker that reported an error (or sent a message that could not be
   * read, or answered with an `EngineFatalError`) is treated as dead: what is pending and every later call reject
   * with an `EngineWorkerError`, so nothing waits for an answer that will
   * never come.
   *
   * Shuts the engine down: every pending request rejects with an
   * `EngineDisposedError`, the worker is terminated and later calls reject.
   */
  dispose(): void
}

/** What a rejected call's error may carry besides its name and message (see `edit`). */
export interface EngineError extends Error {
  index?: number
  logged?: true
}

export interface MessagePortLike {
  postMessage(msg: unknown, transfer?: Transferable[]): void
  /** `message` events carry `data`; a worker's `error` event carries `message`. */
  addEventListener(
    type: 'message' | 'error' | 'messageerror',
    fn: (e: { data?: unknown; message?: string }) => void
  ): void
  terminate?(): void
}

interface Pending {
  resolve(value: unknown): void
  reject(error: Error): void
}

export interface EngineClientOptions {
  /** Called once when the worker fails for good (not when the client is disposed). */
  onFailure?(message: string): void
  /**
   * Reads a Windows font's bytes (null when there is none). Given, the fonts
   * the text of an edit or replay needs are registered before it (see
   * `ordered`), and MuPDF draws the characters its own fonts lack with them
   * (see systemFonts.ts). Without it, as before.
   */
  readFont?(id: OverlayFontId): Promise<Uint8Array | null>
}

/**
 * The steps of `ops` that may draw text as Chinese, as far as can be told
 * without the document: Han text, or text that is there already. The engine
 * says which do (`PdfCore.drawsChinese`), so inserted pages are named too.
 */
function perhapsChinese(ops: EditOp[]): EditOp[] {
  const steps = ops.flatMap((op): EditOp[] => (op.type === 'batch' ? op.ops : [op]))
  const drawing = steps.filter((op) => {
    if (op.type === 'create') return op.spec.kind === 'freetext' && hasHan(op.spec.contents)
    if (op.type === 'update') return op.patch.contents === undefined || hasHan(op.patch.contents)
    if (op.type === 'field') return op.value.kind === 'choice' || (op.value.kind === 'text' && hasHan(op.value.text))
    return op.type === 'resize'
  })
  return drawing.length === 0 ? [] : [...steps.filter((op) => op.type === 'insert-pdf'), ...drawing]
}

export function createEngineClient(
  worker: Worker | MessagePortLike,
  { onFailure, readFont }: EngineClientOptions = {}
): EngineClient {
  /** Each Windows font asked for: registered, or not there. A failure is not kept. */
  const fonts = new Map<OverlayFontId, Promise<void>>()
  /** Those of them that need no more waiting for. */
  const settled = new Set<OverlayFontId>()
  function readyFont(read: NonNullable<EngineClientOptions['readFont']>, id: OverlayFontId): Promise<void> {
    let ready = fonts.get(id)
    if (!ready) {
      ready = (async () => {
        try {
          const bytes = await read(id)
          if (bytes) await call('addFont', [id, bytes], [bytes.buffer])
          settled.add(id)
        } catch (error) {
          console.error('The font could not be readied:', error)
          fonts.delete(id)
        }
      })()
      fonts.set(id, ready)
    }
    return ready
  }
  /** Settles once the last edit, undo, redo or replay held back for a font is sent; null when none is. */
  let gate: Promise<void> | null = null
  /**
   * Sends a history call (`run`, which carries out `ops`) in order with the
   * others, with the Windows fonts its text may need registered first: Arial
   * (1 MB) always, before the first of them, so that no text is ever drawn
   * without it; Microsoft YaHei (20 MB) before the first that draws Chinese.
   * While a font is on its way every later history call waits its turn;
   * otherwise it is sent at once.
   */
  function ordered<T>(docId: string, ops: EditOp[], run: () => Promise<T>): Promise<T> {
    const read = readFont
    const chinese = read && !settled.has('yahei') ? perhapsChinese(ops) : []
    const waits = read !== undefined && (!settled.has('arial') || chinese.length > 0)
    if (!waits && !gate) return run()
    const before = gate ?? Promise.resolve()
    const ready = before.then(async () => {
      if (!read) return
      await readyFont(read, 'arial')
      if (chinese.length === 0) return
      // A document that is gone, say: the call itself tells.
      const wanted = await call<boolean>('drawsChinese', [docId, chinese]).catch(() => false)
      if (wanted) await readyFont(read, 'yahei')
    })
    let sent = (): void => {}
    const mark = new Promise<void>((resolve) => (sent = resolve))
    gate = mark
    void mark.then(() => {
      if (gate === mark) gate = null
    })
    return ready.then(() => {
      try {
        return run()
      } finally {
        sent()
      }
    })
  }
  const port: MessagePortLike = worker
  const pending = new Map<number, Pending>()
  // Page counts of the open documents; search needs them to walk the pages.
  const pageCounts = new Map<string, number>()
  let nextId = 1
  let disposed = false
  /** Set once the worker failed; every later call rejects with it. */
  let failure: string | null = null

  function rejectAll(name: string, message: string): void {
    const entries = [...pending.values()]
    pending.clear()
    for (const entry of entries) {
      const error = new Error(message)
      error.name = name
      entry.reject(error)
    }
  }

  // An uncaught error in the worker, or a message that could not be decoded,
  // cannot be matched to a request: whatever is pending would wait forever.
  // The worker may well be gone (its script failed to load, MuPDF aborted),
  // so it is not trusted with anything after that.
  function fail(message: string): void {
    if (disposed || failure !== null) return
    failure = message
    pageCounts.clear()
    rejectAll('EngineWorkerError', message)
    port.terminate?.()
    onFailure?.(message)
  }
  port.addEventListener('error', (e) => fail(`The engine worker failed: ${e.message ?? 'unknown error'}`))
  port.addEventListener('messageerror', () => fail('A message from the engine worker could not be read'))

  port.addEventListener('message', (e) => {
    const response = e.data as EngineResponse
    // MuPDF failed inside WebAssembly (see handler.ts): its memory cannot be
    // trusted any more, so the worker is given up as if it had died, whether
    // or not the request is still waiting (one that was abandoned, say). This
    // request is rejected along with every other pending one.
    if (!response.ok && response.error.name === 'EngineFatalError') {
      fail(`The PDF engine failed: ${response.error.message}`)
      return
    }
    const entry = pending.get(response.id)
    if (!entry) return
    pending.delete(response.id)
    if (response.ok) {
      entry.resolve(response.value)
    } else {
      const error: EngineError = new Error(response.error.message)
      error.name = response.error.name
      if (typeof response.error.index === 'number') error.index = response.error.index
      if (response.error.logged === true) error.logged = true
      entry.reject(error)
    }
  })

  /** `transfer`: what in `args` to move to the worker instead of copying. */
  function call<T>(method: EngineMethod, args: unknown[], transfer?: Transferable[]): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (disposed) {
        const error = new Error('The engine has been shut down')
        error.name = 'EngineDisposedError'
        reject(error)
        return
      }
      if (failure !== null) {
        const error = new Error(failure)
        error.name = 'EngineWorkerError'
        reject(error)
        return
      }
      const id = nextId++
      pending.set(id, { resolve: resolve as (value: unknown) => void, reject })
      const request: EngineRequest = { id, method, args }
      try {
        if (transfer) port.postMessage(request, transfer)
        else port.postMessage(request)
      } catch (error) {
        // Not sent (a buffer could not be transferred, say): no answer will come.
        pending.delete(id)
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  /**
   * A step that changed the page layout reports the new count, which search
   * walks. Not for a document closed while the step was on its way.
   */
  async function counted(docId: string, step: Promise<EditResult>): Promise<EditResult> {
    const result = await step
    if (result.info && pageCounts.has(docId)) pageCounts.set(docId, result.info.pageCount)
    return result
  }

  return {
    async open(docId, bytes, password) {
      // The bytes are copied, not transferred: the caller keeps them, e.g. to
      // try again with a password.
      pageCounts.delete(docId)
      const result = await call<OpenResult>('open', [docId, bytes, password])
      if (result.ok) pageCounts.set(docId, result.info.pageCount)
      return result
    },
    render: (docId, page, scale, rotation) => call('render', [docId, page, scale, rotation]),
    renderForPrint: (docId, page, scale, parts) => call('renderForPrint', [docId, page, scale, parts]),
    chars: (docId, page) => call('chars', [docId, page]),
    outline: (docId) => call('outline', [docId]),
    links: (docId, page) => call('links', [docId, page]),
    annots: (docId, page) => call('annots', [docId, page]),
    widgets: (docId, page) => call('widgets', [docId, page]),
    fieldPages: (docId) => call('fieldPages', [docId]),
    edit: (docId, op) => counted(docId, ordered(docId, [op], () => call('edit', [docId, op]))),
    undo: (docId) => counted(docId, ordered(docId, [], () => call('undo', [docId]))),
    redo: (docId) => counted(docId, ordered(docId, [], () => call('redo', [docId]))),
    replay: (docId, actions) =>
      counted(
        docId,
        ordered(
          docId,
          actions.flatMap((a) => (a.kind === 'op' ? [a.op] : [])),
          () => call('replay', [docId, actions])
        )
      ),
    snapshot: (docId) => ordered(docId, [], () => call('snapshot', [docId])),
    async rebase(docId, bytes, revision) {
      const info = await call<DocInfo>('rebase', [docId, bytes, revision], [bytes.buffer])
      pageCounts.set(docId, info.pageCount)
      return info
    },
    notes: (docId) => call('notes', [docId]),
    notesPdf: (html) => call('notesPdf', [html]),
    addSource: (docId, id, bytes) => call('addSource', [docId, id, bytes], [bytes.buffer]),
    sourceBytes: (docId, id) => call('sourceBytes', [docId, id]),
    addFont: (id, bytes) => call('addFont', [id, bytes], [bytes.buffer]),
    extract: async (docId, pages, protect) => call('extract', [docId, pages, protectToSend(protect)]),
    split: async (docId, groups, protect) => call('split', [docId, groups, protectToSend(protect)]),
    merge(parts) {
      // A buffer is listed once, even when two parts share it.
      const buffers = new Set<ArrayBufferLike>()
      for (const part of parts) if ('bytes' in part) buffers.add(part.bytes.buffer)
      return call('merge', [parts], [...buffers] as Transferable[])
    },
    compress: (docId, level) => call('compress', [docId, level]),
    protect: async (docId, spec) => call('protect', [docId, protectToSend(spec)]),
    pageImage: (docId, page, spec) => call('pageImage', [docId, page, spec]),
    pageText: (docId, page) => call('pageText', [docId, page]),
    currentBytes: (docId) => call('currentBytes', [docId]),
    async imagesToPdf(images, layout) {
      const checkedImages = canonicalImages(images)
      const checkedLayout = canonicalImagesLayout(layout)
      if (!checkedImages || !checkedLayout) throw invalid()
      // A buffer is listed once, even when two images share it.
      const buffers = new Set<ArrayBufferLike>(checkedImages.map((image) => image.buffer))
      return call<ImagesToPdfResult>('imagesToPdf', [checkedImages, checkedLayout], [...buffers] as Transferable[])
    },
    async search(docId, query, caseSensitive, onPage, signal) {
      signal.throwIfAborted()
      const pageCount = pageCounts.get(docId)
      if (pageCount === undefined) throw new Error(`Unknown document: ${docId}`)
      let total = 0
      for (let page = 0; page < pageCount; page++) {
        // One request per page: the worker stays free for other calls between
        // pages, and an abort takes effect before the next page.
        let matches: Match[]
        try {
          matches = await call<Match[]>('searchPage', [docId, page, query, caseSensitive])
        } catch (error) {
          // Aborted meanwhile (say, the tab was closed and its document went
          // away): the abort is the answer, not what became of the page.
          signal.throwIfAborted()
          throw error
        }
        signal.throwIfAborted()
        if (matches.length > 0) {
          total += matches.length
          onPage(matches)
          signal.throwIfAborted()
        }
      }
      return total
    },
    async close(docId) {
      pageCounts.delete(docId)
      await call<void>('close', [docId])
    },
    dispose() {
      if (disposed) return
      disposed = true
      pageCounts.clear()
      rejectAll('EngineDisposedError', 'The engine has been shut down')
      // A failed worker was terminated already.
      if (failure === null) port.terminate?.()
    }
  }
}
