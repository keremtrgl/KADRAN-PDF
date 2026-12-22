// Ctrl+A in the viewer, then Ctrl+C: the text of every page, also of the
// pages that were never drawn. The viewer keeps only the pages near the
// viewport in the DOM, so the browser's own copy would take just those.
//
// Ctrl+A selects the viewer's pages on screen (so the user sees what is
// selected) and sets a "select all" record. While the record is live, a
// copy is not the browser's: the text is gathered page by page from the
// render queue (after the visible pages' renders) and put on the clipboard
// by the main process. The record goes as soon as the selection is another
// one: a press in the viewer, a key that may change the selection, any
// change of the selection (a selection in a field, a panel or another
// viewer), new pages (layoutRev), another active tab, or the viewer going.
// When a press or a key ends it, the pages selected on screen are
// deselected too, so they do not look all selected while a copy would take
// only the pages drawn.
import { useEffect, useMemo, useRef, useState } from 'react'
import { MAX_COPY_CHARS } from '../../shared/ipc'
import type { PageChar } from '../engine/types'
import type { RenderQueue } from './renderQueue'
import { textPoint, type TextPoint } from './TextLayer'
import { splitLines } from './textGeometry'

/** A copy that takes longer than this says that it is under way, and then that it is done (milliseconds). */
export const SLOW_COPY_MS = 300

/** The element of a viewer that holds its pages: what Ctrl+A selects. */
export const PAGE_STACK_ATTR = 'data-page-stack'

/** The attribute a viewer's scrolling element carries with its document's id (read aloud finds its selection there). */
export const VIEWER_DOC_ATTR = 'data-viewer-doc'

/**
 * Each page's lines (splitLines) joined with '\n', the pages in order joined
 * with '\n'; a page without text adds no blank line. Null as soon as the
 * text is longer than `limit` (UTF-16 code units): the pages after are not
 * read.
 */
export function documentText(
  pageCount: number,
  chars: (page: number) => Promise<PageChar[]>,
  signal: AbortSignal,
  limit = MAX_COPY_CHARS
): Promise<string | null> {
  return rangeText({ page: 0, char: 0 }, { page: pageCount - 1, char: Infinity }, chars, signal, limit)
}

/**
 * The text from `from` up to (not including) `to`, as documentText gives
 * it: on the first page from `from.char` on, on the last up to `to.char`,
 * every page between whole. Null past `limit`, as documentText.
 */
export async function rangeText(
  from: TextPoint,
  to: TextPoint,
  chars: (page: number) => Promise<PageChar[]>,
  signal: AbortSignal,
  limit = MAX_COPY_CHARS
): Promise<string | null> {
  const pages: string[] = []
  // The length of the text so far: the pages and the '\n' before each but the first.
  let length = -1
  for (let page = from.page; page <= to.page; page++) {
    signal.throwIfAborted()
    const all = await chars(page)
    signal.throwIfAborted()
    const start = page === from.page ? from.char : 0
    const end = page === to.page ? Math.min(to.char, all.length) : all.length
    const lines = splitLines(start === 0 && end === all.length ? all : all.slice(start, end))
    if (lines.length === 0) continue
    const text = lines.map((line) => line.text).join('\n')
    length += text.length + 1
    if (length > limit) return null
    pages.push(text)
  }
  signal.throwIfAborted()
  return pages.join('\n')
}

/** A viewer on screen: the document it shows and its scrolling element. */
interface ViewerEntry {
  docId: string
  root: React.RefObject<HTMLElement | null>
}

/** The viewers on screen, newest last. */
const viewers = new Set<ViewerEntry>()

/** Where a selection's ends are: anchor node and offset, focus node and offset. */
type Ends = [Node | null, number, Node | null, number]

const endsOf = (sel: Selection): Ends => [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset]
const sameEnds = (a: Ends, b: Ends): boolean => a.every((v, i) => v === b[i])

/** The live "select all" record: Ctrl+A selected all of a viewer's document. */
interface SelectAllRecord {
  viewer: ViewerEntry
  /** The element whose children are selected. */
  container: HTMLElement
  /** The selection's ends as they were made. Any other selection is not "all" any more. */
  ends: Ends
  /** Selects the pages that came into the DOM as well. */
  observer: MutationObserver
}

let record: SelectAllRecord | null = null

function selectPages(rec: SelectAllRecord): void {
  const sel = document.getSelection()
  if (!sel) return
  sel.selectAllChildren(rec.container)
  rec.ends = endsOf(sel)
}

/**
 * Drops the "select all" record: of `viewer` only, when given. The
 * selection on screen stays as it is (copying it is then the browser's),
 * unless `clear` and it is still the one Ctrl+A made: then it goes too, so
 * the pages no longer look all selected while a copy would take only the
 * pages drawn. A selection made since (with the mouse in the other pane,
 * say) has other ends and is left alone.
 */
function drop(viewer?: ViewerEntry, clear = false): void {
  if (!record || (viewer && record.viewer !== viewer)) return
  const sel = clear ? document.getSelection() : null
  if (sel && sameEnds(endsOf(sel), record.ends)) sel.removeAllRanges()
  record.observer.disconnect()
  record = null
}

/** Drops the "select all" record, if any (another tab became the active one). */
export function dropSelectAll(): void {
  drop()
}

/** The record, once more checked against the selection now (`selectionchange` comes later). */
function liveRecord(): SelectAllRecord | null {
  const sel = document.getSelection()
  if (record && (!sel || !record.container.isConnected || !sameEnds(endsOf(sel), record.ends))) drop()
  return record
}

/**
 * The viewer's pages came or went (scrolling). The pages that came are
 * selected too; a selection the removed pages took away with them comes
 * back. A selection that is another one by now ends the record.
 */
function pagesChanged(rec: SelectAllRecord): void {
  if (record !== rec) return
  const sel = document.getSelection()
  const ends = sel ? endsOf(sel) : null
  // Removing a page that held an end moves that end to the container.
  const ours = ends !== null && (sameEnds(ends, rec.ends) || (ends[0] === rec.container && ends[2] === rec.container))
  if (ours) selectPages(rec)
  else drop()
}

/**
 * Selects the pages of the viewer of document `docId` as they are on screen
 * and sets up the copy of the whole document. False when no viewer shows
 * that document (Ctrl+A is then left to the browser).
 */
export function selectAllText(docId: string): boolean {
  let viewer: ViewerEntry | undefined
  for (const entry of viewers) if (entry.docId === docId) viewer = entry
  const container = viewer?.root.current?.querySelector<HTMLElement>(`[${PAGE_STACK_ATTR}]`)
  if (!viewer || !container || !document.getSelection()) return false
  drop()
  const rec: SelectAllRecord = {
    viewer,
    container,
    ends: [null, 0, null, 0],
    observer: new MutationObserver(() => pagesChanged(rec))
  }
  record = rec
  rec.observer.observe(container, { childList: true })
  selectPages(rec)
  return true
}

/**
 * The document whose whole text Ctrl+A selected and still selects, or null.
 * While it is set, the selection stands for every page of that document
 * from the first one, not only for the pages on screen (read aloud).
 */
export function wholeDocumentSelected(): string | null {
  return liveRecord()?.viewer.docId ?? null
}

/** Keys alone that only lead up to another one. */
const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'AltGraph', 'Meta', 'CapsLock'])

/** Keys that scroll or turn the page; with Shift they move an end of the selection. */
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '])

/**
 * False for a key press after which the select-all record no longer holds:
 * a key without Ctrl (typing, Esc, Tab, Delete...), Alt or Windows with
 * any key, and Shift with a key that moves (it changes the selection). Kept
 * for a modifier alone, the keys that only scroll, and Ctrl shortcuts:
 * Ctrl+C itself, Ctrl+A again, and those that act on the document without
 * changing what is selected (zoom, read aloud...).
 */
export function keepsSelectAll(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>): boolean {
  if (MODIFIER_KEYS.has(e.key)) return true
  if (e.altKey || e.metaKey) return false
  if (SCROLL_KEYS.has(e.key)) return !e.shiftKey
  return e.ctrlKey
}

/** Elements with a text selection of their own. */
const TEXT_FIELDS = new Set(['INPUT', 'TEXTAREA'])

/**
 * For a key that ends the select-all record (keepsSelectAll false): true
 * when the selection Ctrl+A made goes with it (Esc, Tab, a typed key...).
 * False for Shift with a key that moves, which makes that selection the
 * user's own to change, and for a key in a text field, which has its own.
 */
export function keyClearsSelectAll(e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'target'>): boolean {
  // Shift+Space only scrolls back.
  if (e.shiftKey && e.key !== ' ' && SCROLL_KEYS.has(e.key)) return false
  const target = e.target as { tagName?: unknown; isContentEditable?: unknown } | null
  return !(target && (target.isContentEditable === true || TEXT_FIELDS.has(String(target.tagName))))
}

/**
 * The place in the text of a boundary point of the selection in `root`:
 * inside a page's text (textPoint), or else on the page it is in or the
 * next page after it (its start), or the end of the last page.
 */
function selectionPoint(root: HTMLElement, node: Node, offset: number): TextPoint | null {
  const exact = textPoint(root, node, offset)
  if (exact) return exact
  if (!node.isConnected || !root.contains(node)) return null
  const probe = document.createRange()
  let last: number | null = null
  for (const pageEl of root.querySelectorAll('[data-page]')) {
    const page = Number(pageEl.getAttribute('data-page'))
    if (pageEl.contains(node)) {
      const layer = pageEl.querySelector('[data-text-layer]')
      if (!layer) return { page, char: 0 }
      probe.selectNodeContents(layer)
      return { page, char: probe.comparePoint(node, offset) < 0 ? 0 : Infinity }
    }
    probe.selectNode(pageEl)
    if (probe.comparePoint(node, offset) < 0) return { page, char: 0 }
    last = page
  }
  return last === null ? null : { page: last, char: Infinity }
}

/** The selection's start and end when it lies in the pages of `root` and spans more than one page; else null. */
function multiPageSelection(root: HTMLElement | null): { from: TextPoint; to: TextPoint } | null {
  const sel = document.getSelection()
  if (!root || !sel || sel.isCollapsed || sel.rangeCount === 0) return null
  const range = sel.getRangeAt(0)
  if (!root.contains(range.commonAncestorContainer)) return null
  const from = selectionPoint(root, range.startContainer, range.startOffset)
  const to = selectionPoint(root, range.endContainer, range.endOffset)
  return from && to && from.page < to.page ? { from, to } : null
}

const NO_PAGES: number[] = []

/**
 * The pages of the viewer `rootRef` that hold an end of the text selection
 * (none, one or two), or the place a click left for Shift+click to select
 * from, kept up to date. The viewer keeps them in the DOM so that they
 * survive scrolling away.
 */
export function useSelectionPages(rootRef: React.RefObject<HTMLElement | null>): number[] {
  const [pages, setPages] = useState(NO_PAGES)
  useEffect(() => {
    const onChange = (): void => {
      const root = rootRef.current
      const sel = document.getSelection()
      const next: number[] = []
      if (root && sel) {
        for (const node of [sel.anchorNode, sel.focusNode]) {
          const el = node instanceof Element ? node : node?.parentElement
          const pageEl = el?.closest('[data-page]')
          const page = pageEl && root.contains(pageEl) ? Number(pageEl.getAttribute('data-page')) : null
          if (page !== null && !next.includes(page)) next.push(page)
        }
      }
      setPages((old) => (old.length === next.length && old.every((p, i) => p === next[i]) ? old : next.length ? next : NO_PAGES))
    }
    document.addEventListener('selectionchange', onChange)
    return () => document.removeEventListener('selectionchange', onChange)
  }, [rootRef])
  return pages
}

export interface CopyAllOptions {
  docId: string
  pageCount: number
  /** False when the document does not permit copying: nothing is copied (CopyBlockedNotice says why). */
  canCopy: boolean
  /** The document's page layout revision (docModel allRev): new pages end the record and a copy under way. */
  layoutRev: number
  renders: RenderQueue
  /** Shows a notice by its i18n key. */
  notify?(key: string): void
}

/**
 * Makes the viewer `rootRef` one that Ctrl+A (`selectAllText`) selects all
 * of, and Ctrl+C then copies every page of. A second Ctrl+C while a copy is
 * under way does nothing.
 */
export function useCopyAll(rootRef: React.RefObject<HTMLElement | null>, opts: CopyAllOptions): void {
  const { docId, layoutRev } = opts
  const live = useRef(opts)
  live.current = opts
  const viewer = useMemo<ViewerEntry>(() => ({ docId, root: rootRef }), [docId, rootRef])
  const copying = useRef<AbortController | null>(null)

  useEffect(() => {
    viewers.add(viewer)
    return () => {
      viewers.delete(viewer)
      drop(viewer)
    }
  }, [viewer])

  // Pages moved, came or went, or the viewer goes: what was selected is not
  // the document any more, and a copy under way would mix two layouts.
  useEffect(
    () => () => {
      drop(viewer)
      copying.current?.abort()
    },
    [viewer, layoutRev]
  )

  useEffect(() => {
    const root = rootRef.current
    const mine = (): boolean => record?.viewer === viewer

    /** Copies the text from `from` to `to` (the whole document when not given). */
    const copyText = async (range?: { from: TextPoint; to: TextPoint }): Promise<void> => {
      const { docId: id, pageCount, renders, notify } = live.current
      const control = new AbortController()
      copying.current = control
      let slow = false
      // Only the whole document's copy says it is under way.
      const timer = range
        ? undefined
        : setTimeout(() => {
            slow = true
            notify?.('viewer.copyingAll')
          }, SLOW_COPY_MS)
      try {
        // Not urgent: the renders of the pages in view go first. Null past
        // MAX_COPY_CHARS, before the pages after are read.
        const chars = (page: number): Promise<PageChar[]> => renders.chars(id, page, control.signal, () => false)
        const text = range
          ? await rangeText(range.from, range.to, chars, control.signal)
          : await documentText(pageCount, chars, control.signal)
        if (text === null) {
          notify?.('viewer.copyTooLong')
          return
        }
        // True only once the text is on the clipboard (main waits for the write).
        if (!(await window.api.copyText(text))) {
          console.error('The text of the document could not be put on the clipboard.')
          notify?.('viewer.copyFailed')
          return
        }
        if (slow) notify?.('viewer.copiedAll')
      } catch (error) {
        if (!control.signal.aborted) {
          console.error('The text of the document could not be copied:', error)
          notify?.('viewer.copyFailed')
        }
      } finally {
        clearTimeout(timer)
        if (copying.current === control) copying.current = null
      }
    }

    // A press or a key that ends "all" takes its selection away too, unless
    // it changes that selection (Shift): see drop and keyClearsSelectAll.
    const onPointerDown = (e: PointerEvent): void => {
      if (mine()) drop(undefined, !e.shiftKey)
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      if (mine() && !keepsSelectAll(e)) drop(undefined, keyClearsSelectAll(e))
    }
    const onSelectionChange = (): void => {
      if (mine()) liveRecord()
    }
    // Before CopyBlockedNotice and the browser's own copy.
    const onCopy = (e: ClipboardEvent): void => {
      // A field's own copy (its selection is its own).
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      // "All", or a selection over several pages of this viewer: only the
      // pages near the view are in the DOM, so the text comes from the
      // engine, every page in order. Within one page the copy is the browser's.
      const range = mine() && liveRecord() !== null ? undefined : multiPageSelection(rootRef.current)
      if (range === null) return
      // CopyBlockedNotice stops it and says why.
      if (!live.current.canCopy) return
      e.preventDefault()
      if (copying.current) return
      void copyText(range)
    }

    root?.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('selectionchange', onSelectionChange)
    document.addEventListener('copy', onCopy, true)
    return () => {
      root?.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('selectionchange', onSelectionChange)
      document.removeEventListener('copy', onCopy, true)
    }
  }, [viewer, rootRef])
}
