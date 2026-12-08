// Rendered page bitmaps, least recently used out first, bounded by their
// total size in bytes. Keys start with the document id and a colon (see
// renderKey in renderQueue.ts) so one document's bitmaps can be dropped.

/** The app's cache limit. */
export const RENDER_CACHE_BYTES = 300 * 1024 * 1024

/** The limit of the sidebar's thumbnails, which are kept apart from the page bitmaps. */
export const THUMBNAIL_CACHE_BYTES = 48 * 1024 * 1024

interface Entry {
  bmp: ImageBitmap
  bytes: number
}

export class RenderCache {
  // A Map iterates in insertion order, so the first key is the oldest.
  private readonly entries = new Map<string, Entry>()
  private total = 0

  constructor(private readonly maxBytes: number) {}

  /** A hit also marks the entry as the most recently used. */
  get(key: string): ImageBitmap | undefined {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry.bmp
  }

  /**
   * Stores a bitmap and takes ownership of it: the cache closes it when it
   * is evicted or replaced. Callers must not keep it across an await.
   */
  set(key: string, bmp: ImageBitmap, bytes: number): void {
    const old = this.entries.get(key)
    if (old) {
      this.entries.delete(key)
      this.total -= old.bytes
      if (old.bmp !== bmp) old.bmp.close()
    }
    this.entries.set(key, { bmp, bytes })
    this.total += bytes
    // The newest entry stays even if it alone is over the limit: the caller
    // is about to draw it.
    for (const oldest of this.entries.keys()) {
      if (this.total <= this.maxBytes || oldest === key) break
      this.remove(oldest)
    }
  }

  /** Drops every bitmap of one document. */
  evictDoc(docId: string): void {
    const prefix = `${docId}:`
    this.evictWhere((key) => key.startsWith(prefix))
  }

  /** Drops (and closes) every bitmap whose key passes `pred`. */
  evictWhere(pred: (key: string) => boolean): void {
    for (const key of [...this.entries.keys()]) {
      if (pred(key)) this.remove(key)
    }
  }

  private remove(key: string): void {
    const entry = this.entries.get(key)
    if (!entry) return
    this.entries.delete(key)
    this.total -= entry.bytes
    entry.bmp.close()
  }
}

/**
 * Pages whose text, links, annotations or form fields the app keeps, so a
 * page that scrolls back into view does not ask the worker again. Up to four
 * entries per page.
 */
export const PAGE_DATA_ENTRIES = 400

/**
 * The text and links of pages, least recently used out first, bounded by the
 * number of entries. Keys start with the document id and a colon, as in
 * RenderCache.
 */
export class PageDataCache {
  private readonly entries = new Map<string, unknown>()

  constructor(private readonly maxEntries: number) {}

  /** A hit also marks the entry as the most recently used. */
  get(key: string): unknown {
    if (!this.entries.has(key)) return undefined
    const value = this.entries.get(key)
    this.entries.delete(key)
    this.entries.set(key, value)
    return value
  }

  set(key: string, value: unknown): void {
    this.entries.delete(key)
    this.entries.set(key, value)
    for (const oldest of this.entries.keys()) {
      if (this.entries.size <= this.maxEntries) break
      this.entries.delete(oldest)
    }
  }

  /** Drops everything of one document. */
  evictDoc(docId: string): void {
    const prefix = `${docId}:`
    this.evictWhere((key) => key.startsWith(prefix))
  }

  /** Drops every entry whose key passes `pred`. */
  evictWhere(pred: (key: string) => boolean): void {
    for (const key of [...this.entries.keys()]) {
      if (pred(key)) this.entries.delete(key)
    }
  }
}
