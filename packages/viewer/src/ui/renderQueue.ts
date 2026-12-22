// Schedules what the pages ask of the engine worker: their renders, and their
// text, links and annotations. The worker handles one request after the other and cannot
// drop one it has been sent, so requests wait here and only one is with the
// worker at a time: a page that scrolls out of view, or a zoom level that is
// left again, is cancelled before it costs anything.
//
// Order when the worker becomes free: renders of pages in the viewport, then
// the text, links, annotations and form fields of pages in the viewport, then
// renders of the pages kept ready next to it, then their data, and last the
// thumbnails of the sidebar; each group in the order asked.
//
// An edit changes how a page looks: the page gets a new revision, which is
// part of its bitmaps' keys, and what is cached for it is evicted
// (`evictPages`). Its annotations and form fields are cached per version
// (epoch and revision); its text and links stay, since annotations do not
// change the text. A step that moved, removed or added pages evicts with
// 'layout': everything of the document goes, text, links and outline too,
// since they are cached by page index.
// The worker answers in the order it was asked, so a load sent before such a
// step is answered (and cached) before the step's result comes and evicts it.
import type { EngineClient } from '@kadran/pdf-engine/ui/client'
import type { AnnotInfo, LinkItem, OutlineItem, PageChar, Rotation, WidgetInfo } from '@kadran/pdf-engine/ui/types'
import { PAGE_DATA_ENTRIES, PageDataCache, RenderCache, THUMBNAIL_CACHE_BYTES } from './renderCache'

export interface RenderRequest {
  docId: string
  /** 0-based. */
  page: number
  /** The page's revision (docModel's `pageRev`): a new one after every edit of the page. */
  rev: number
  /** Engine scale: bitmap pixels per PDF point. */
  scale: number
  rotation: Rotation
}

export function renderKey(req: RenderRequest): string {
  return `${req.docId}:${req.page}:${req.rev}:${req.scale}:${req.rotation}`
}

/**
 * The page a cache key of this file belongs to, or null (the outline). Every
 * key is "<docId>:<page>:..." (document ids hold no colon).
 */
function pageOfKey(key: string, docId: string): number | null {
  const prefix = `${docId}:`
  if (!key.startsWith(prefix)) return null
  const end = key.indexOf(':', prefix.length)
  const head = key.slice(prefix.length, end < 0 ? undefined : end)
  return /^\d+$/.test(head) ? Number(head) : null
}

/** Data keys that an edit makes out of date: annotations and form fields, not text or links. */
const EDITED_DATA = /^[^:]+:\d+:(annots|widgets):/

/** Engine scale of the sidebar's thumbnails. */
export const THUMBNAIL_SCALE = 0.2

type Lane = 'render' | 'data' | 'thumbnail'

interface Waiter {
  key: string
  lane: Lane
  signal: AbortSignal
  urgent(): boolean
  /** The answer when it is cached already. */
  cached(): unknown
  /** Sends the request to the worker and caches its answer. */
  run(): Promise<unknown>
  resolve(value: unknown): void
  reject(reason: unknown): void
  onAbort(): void
}

/** Lower goes first. */
function rank(waiter: Waiter): number {
  // Thumbnails never hold up anything the pages are waiting for.
  if (waiter.lane === 'thumbnail') return 4
  return (waiter.urgent() ? 0 : 2) + (waiter.lane === 'render' ? 0 : 1)
}

export class RenderQueue {
  private readonly waiting: Waiter[] = []
  /** The request that is with the worker now. */
  private running: { key: string; done: Promise<unknown> } | null = null

  constructor(
    private readonly engine: Pick<EngineClient, 'render' | 'chars' | 'links' | 'outline' | 'annots' | 'widgets'>,
    private readonly cache: RenderCache,
    private readonly data: PageDataCache = new PageDataCache(PAGE_DATA_ENTRIES),
    /** The thumbnails' own cache, so that they never push a page bitmap out. */
    private readonly thumbs: RenderCache = new RenderCache(THUMBNAIL_CACHE_BYTES)
  ) {}

  /**
   * Resolves with the page's bitmap, from the cache when it is there. The
   * bitmap belongs to the cache: draw it right away, do not keep it. Rejects
   * with the signal's reason (an AbortError) when cancelled; a render that
   * is already with the worker still finishes and is cached.
   *
   * `urgent` is asked each time the worker becomes free (see the order above).
   */
  request(req: RenderRequest, signal: AbortSignal, urgent: () => boolean = () => false): Promise<ImageBitmap> {
    return this.bitmap(renderKey(req), 'render', req, signal, urgent)
  }

  /**
   * A page's thumbnail at THUMBNAIL_SCALE, like `request` but after every
   * other request. Kept in a cache of its own, apart from page renders.
   */
  thumbnail(docId: string, page: number, rev: number, rotation: Rotation, signal: AbortSignal): Promise<ImageBitmap> {
    const req = { docId, page, rev, scale: THUMBNAIL_SCALE, rotation }
    return this.bitmap(`${renderKey(req)}:thumbnail`, 'thumbnail', req, signal, () => false)
  }

  private bitmap(
    key: string,
    lane: Lane,
    { docId, page, scale, rotation }: RenderRequest,
    signal: AbortSignal,
    urgent: () => boolean
  ): Promise<ImageBitmap> {
    const cache = lane === 'thumbnail' ? this.thumbs : this.cache
    return this.enqueue<ImageBitmap>(key, lane, signal, urgent, {
      cached: () => cache.get(key),
      run: () =>
        this.engine.render(docId, page, scale, rotation).then((bmp) => {
          cache.set(key, bmp, bmp.width * bmp.height * 4)
          return bmp
        })
    })
  }

  /** The characters of a page, like `request`; cached until the document closes or they are evicted. */
  chars(docId: string, page: number, signal: AbortSignal, urgent: () => boolean = () => false): Promise<PageChar[]> {
    return this.load(`${docId}:${page}:chars`, () => this.engine.chars(docId, page), signal, urgent)
  }

  /** The links of a page, like `chars`. */
  links(docId: string, page: number, signal: AbortSignal, urgent: () => boolean = () => false): Promise<LinkItem[]> {
    return this.load(`${docId}:${page}:links`, () => this.engine.links(docId, page), signal, urgent)
  }

  /** The document's table of contents, cached like `chars`, so a sidebar shown again does not ask anew. */
  outline(docId: string, signal: AbortSignal): Promise<OutlineItem[]> {
    return this.load(`${docId}:outline`, () => this.engine.outline(docId), signal, () => false)
  }

  /**
   * The annotations of a page, like `chars`, cached per `version` of the
   * page ("epoch:rev", see docModel).
   */
  annots(
    docId: string,
    page: number,
    version: string,
    signal: AbortSignal,
    urgent: () => boolean = () => false
  ): Promise<AnnotInfo[]> {
    return this.load(`${docId}:${page}:annots:${version}`, () => this.engine.annots(docId, page), signal, urgent)
  }

  /** The form field widgets of a page, like `annots`. */
  widgets(
    docId: string,
    page: number,
    version: string,
    signal: AbortSignal,
    urgent: () => boolean = () => false
  ): Promise<WidgetInfo[]> {
    return this.load(`${docId}:${page}:widgets:${version}`, () => this.engine.widgets(docId, page), signal, urgent)
  }

  /** Drops the bitmaps, thumbnails, text, links and outline of a closed document. */
  evictDoc(docId: string): void {
    this.cache.evictDoc(docId)
    this.thumbs.evictDoc(docId)
    this.data.evictDoc(docId)
  }

  /**
   * Drops what an edit of the page made out of date: its bitmaps,
   * thumbnails, annotations and form fields. Its text and links stay
   * (annotations do not change the text), and so does the outline.
   */
  evictPage(docId: string, page: number): void {
    this.evictPages(docId, [page])
  }

  /**
   * `evictPage` for several pages at once, or for every page of the document.
   * `'layout'`: the pages moved, went or came, so the text, links and outline
   * go as well.
   */
  evictPages(docId: string, pages: number[] | 'all' | 'layout'): void {
    if (pages === 'layout') {
      this.evictDoc(docId)
      return
    }
    if (pages !== 'all' && pages.length === 0) return
    const wanted = pages === 'all' ? null : new Set(pages)
    const ofPages = (key: string): boolean => {
      const page = pageOfKey(key, docId)
      return page !== null && (wanted === null || wanted.has(page))
    }
    this.cache.evictWhere(ofPages)
    this.thumbs.evictWhere(ofPages)
    this.data.evictWhere((key) => EDITED_DATA.test(key) && ofPages(key))
  }

  private load<T>(key: string, fetch: () => Promise<T>, signal: AbortSignal, urgent: () => boolean): Promise<T> {
    return this.enqueue<T>(key, 'data', signal, urgent, {
      cached: () => this.data.get(key) as T | undefined,
      run: () =>
        fetch().then((value) => {
          this.data.set(key, value)
          return value
        })
    })
  }

  private enqueue<T>(
    key: string,
    lane: Lane,
    signal: AbortSignal,
    urgent: () => boolean,
    job: { cached(): T | undefined; run(): Promise<T> }
  ): Promise<T> {
    if (signal.aborted) return Promise.reject(signal.reason)
    const cached = job.cached()
    if (cached !== undefined) return Promise.resolve(cached)
    return new Promise<T>((resolve, reject) => {
      const waiter: Waiter = {
        key,
        lane,
        signal,
        urgent,
        cached: job.cached,
        run: job.run,
        resolve: resolve as (value: unknown) => void,
        reject,
        onAbort: () => {
          const index = this.waiting.indexOf(waiter)
          if (index >= 0) this.waiting.splice(index, 1)
          reject(signal.reason)
        }
      }
      signal.addEventListener('abort', waiter.onAbort, { once: true })
      this.waiting.push(waiter)
      this.pump()
    })
  }

  private pump(): void {
    // Requests for what is being loaded right now share its result.
    if (this.running) {
      const { key, done } = this.running
      for (let i = this.waiting.length - 1; i >= 0; i--) {
        if (this.waiting[i].key === key) this.settle(this.waiting.splice(i, 1)[0], done)
      }
      return
    }
    if (this.waiting.length === 0) return
    let index = 0
    let best = rank(this.waiting[0])
    for (let i = 1; i < this.waiting.length && best > 0; i++) {
      const r = rank(this.waiting[i])
      if (r < best) {
        best = r
        index = i
      }
    }
    const next = this.waiting.splice(index, 1)[0]
    const cached = next.cached()
    if (cached !== undefined) {
      this.settle(next, Promise.resolve(cached))
      this.pump()
      return
    }
    const done = next.run()
    this.running = { key: next.key, done }
    this.settle(next, done)
    const finished = (): void => {
      this.running = null
      this.pump()
    }
    done.then(finished, finished)
    // Others that asked for the same thing while it waited.
    this.pump()
  }

  private settle(waiter: Waiter, result: Promise<unknown>): void {
    result.then(
      (value) => {
        waiter.signal.removeEventListener('abort', waiter.onAbort)
        // An aborted waiter was rejected by onAbort already; this is then a no-op.
        waiter.resolve(value)
      },
      (error: unknown) => {
        waiter.signal.removeEventListener('abort', waiter.onAbort)
        waiter.reject(error)
      }
    )
  }
}
