// Text markup from a text selection in the viewer: while a markup tool is
// in use, the text a press selects becomes one annotation per page when the
// pointer is released, sent as one edit (one undo step).
//
// The viewer only keeps the pages near the viewport in the DOM, so a long
// selection loses the pages it started on as it scrolls. The place it
// started is kept as a page and character while the press lasts, the place
// it ends is read from the live selection, and the characters of the pages
// that are not on screen come from the render queue's text cache. Loading
// them takes a moment: the edit is queued at once (`DocModel.editLater`), so
// a save or close right after the release waits for it.
import { useContext, useEffect } from 'react'
import type { EditOp, PageChar } from '../engine/types'
import { pageChars, selectionRanges, textPoint, type TextPoint } from '../viewer/TextLayer'
import { sendEditLater, setOpenGesture } from './gestures'
import { EditContext } from './EditContext'
import { charsToQuads } from './markup'
import { useTools, type ToolId } from './toolState'

export type MarkupTool = Extract<ToolId, 'highlight' | 'underline' | 'strikeout'>

export const isMarkupTool = (tool: ToolId): tool is MarkupTool =>
  tool === 'highlight' || tool === 'underline' || tool === 'strikeout'

/** At most this many pages are marked by one selection (the engine's cap on ops in one batch). */
export const MAX_MARKUP_PAGES = 500

const before = (a: TextPoint, b: TextPoint): boolean => a.page < b.page || (a.page === b.page && a.char < b.char)

/** Where a selection is (null when nothing is selected), to tell whether a press changed it. */
type Snapshot = [Node | null, number, Node | null, number] | null

function snapshot(sel: Selection | null): Snapshot {
  if (!sel || sel.isCollapsed) return null
  return [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset]
}

const same = (a: Snapshot, b: Snapshot): boolean =>
  a === b || (a !== null && b !== null && a.every((v, i) => v === b[i]))

/**
 * The text a selection in `root` covers, from one place to another (in page
 * order). Where it started is the `anchor` kept since the press: the browser
 * moves the live anchor elsewhere when its page leaves the DOM. Where it
 * ends is the live focus when it is in a line's text, or else `pointer` (the
 * text under the pointer as it was released). An end not known either way
 * is the far end of what is selected on screen.
 */
function selectedSpan(
  sel: Selection,
  root: HTMLElement,
  anchor: TextPoint | null,
  pointer: TextPoint | null
): [TextPoint, TextPoint] | null {
  const inText = (node: Node | null): boolean => node?.nodeType === Node.TEXT_NODE
  const a = anchor ?? textPoint(root, sel.anchorNode, sel.anchorOffset)
  const f = (inText(sel.focusNode) ? textPoint(root, sel.focusNode, sel.focusOffset) : null) ??
    pointer ??
    textPoint(root, sel.focusNode, sel.focusOffset)
  const order = (p: TextPoint, q: TextPoint): [TextPoint, TextPoint] | null =>
    before(p, q) ? [p, q] : before(q, p) ? [q, p] : null
  if (a && f) return order(a, f)
  const ranges = selectionRanges(sel, root)
  if (ranges.length === 0) return null
  const first: TextPoint = { page: ranges[0].page, char: ranges[0].start }
  const last = ranges[ranges.length - 1]
  const end: TextPoint = { page: last.page, char: last.end }
  const known = a ?? f
  if (!known) return order(first, end)
  // The other end is the far end of what is selected on screen.
  return order(known, before(known, end) ? end : first)
}

/** The place in a page's text under the client point (x, y), if the browser can tell. */
function pointAtClient(root: HTMLElement, x: number, y: number): TextPoint | null {
  const caret = (document as Document & { caretRangeFromPoint?(x: number, y: number): Range | null })
    .caretRangeFromPoint
  const range = typeof caret === 'function' ? caret.call(document, x, y) : null
  return range ? textPoint(root, range.startContainer, range.startOffset) : null
}

/** Clears the selection when it is in `root`. */
function clearIn(root: HTMLElement): void {
  const sel = window.getSelection()
  if (sel && sel.rangeCount > 0 && sel.getRangeAt(0).intersectsNode(root)) sel.removeAllRanges()
}

interface Press {
  /** The selection as it was before the press: one that is still the same was not made by it. */
  was: Snapshot
  /** Where in a page's text the selection started, as first seen during the press. */
  anchor: TextPoint | null
  /** True when the press counts as an open edit (not while a save holds the document). */
  open: boolean
}

/**
 * Turns what a press selects in the viewer `root` into markup of `tool`
 * (null: no markup tool in use). From the press to the release the
 * selection is an open edit, which a save or a close sends first
 * (`commitGestures`). The selection is cleared after the release, when the
 * tool goes (Esc, say) and when the viewer goes. While a save holds the
 * document a press marks nothing; its selection is cleared all the same.
 */
export function useMarkupFromSelection(
  rootRef: React.RefObject<HTMLDivElement | null>,
  docId: string,
  tool: MarkupTool | null
): void {
  const ctx = useContext(EditContext)
  useEffect(() => {
    const root = rootRef.current
    if (!root || !ctx || !tool) return
    const saving = (): boolean => ctx.model.store.getState().docs[docId]?.saving === true
    let press: Press | null = null

    const end = (): Press | null => {
      const p = press
      press = null
      if (p?.open) setOpenGesture(commit, null)
      return p
    }

    const commit = (e?: Event): void => {
      const p = end()
      if (!p) return
      const sel = window.getSelection()
      // Not made by this press (Ctrl+A before it, say), or nothing selected.
      if (!sel || sel.isCollapsed || same(snapshot(sel), p.was)) return
      const pointer = e instanceof MouseEvent ? pointAtClient(root, e.clientX, e.clientY) : null
      const span = selectedSpan(sel, root, p.anchor, pointer)
      // The characters of the pages on screen, read now: the DOM changes as the view scrolls.
      const shown = new Map<number, PageChar[]>()
      for (const pageEl of root.querySelectorAll('[data-page]')) {
        const chars = pageChars(pageEl)
        if (chars) shown.set(Number(pageEl.getAttribute('data-page')), chars)
      }
      clearIn(root)
      if (!span || !p.open || saving()) return
      const [from, to] = span
      if (to.page - from.page + 1 > MAX_MARKUP_PAGES) {
        ctx.notify('annot.markupTooLong')
        return
      }
      const color = useTools.getState().colorFor(tool)
      const { author } = ctx
      const at = Date.now()
      const layout = (): number => ctx.model.store.getState().docs[docId]?.allRev ?? 0
      const layoutNow = layout()
      void sendEditLater(ctx, docId, async (): Promise<EditOp | null> => {
        // A page op queued before it moved, removed or inserted pages: the
        // page numbers and characters taken now may name other text. Nothing
        // is marked, and the user is told so (to select again).
        if (layout() !== layoutNow) {
          ctx.notify('annot.markupDropped')
          return null
        }
        const signal = new AbortController().signal
        const ops: Extract<EditOp, { type: 'create' }>[] = []
        for (let page = from.page; page <= to.page; page++) {
          const chars = shown.get(page) ?? (await ctx.renders.chars(docId, page, signal, () => true))
          const start = page === from.page ? from.char : 0
          const stop = page === to.page ? to.char : chars.length
          const quads = charsToQuads(chars, start, stop)
          if (quads.length > 0) ops.push({ type: 'create', page, spec: { kind: tool, quads, color }, author, at })
        }
        return ops.length > 0 ? { type: 'batch', ops } : null
      })
    }

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0 || press) return
      // While a save holds the document the tools are off: the press is not an edit.
      press = { was: snapshot(window.getSelection()), anchor: null, open: !saving() }
      if (press.open) setOpenGesture(commit, docId)
    }
    const onSelectionChange = (): void => {
      if (!press || press.anchor) return
      const sel = window.getSelection()
      const at = sel && textPoint(root, sel.anchorNode, sel.anchorOffset)
      if (at) press.anchor = at
    }
    const onCancel = (): void => {
      end()
    }
    root.addEventListener('pointerdown', onDown)
    document.addEventListener('selectionchange', onSelectionChange)
    // The release may come outside the viewer (a selection dragged past its edge).
    window.addEventListener('pointerup', commit)
    window.addEventListener('pointercancel', onCancel)
    return () => {
      root.removeEventListener('pointerdown', onDown)
      document.removeEventListener('selectionchange', onSelectionChange)
      window.removeEventListener('pointerup', commit)
      window.removeEventListener('pointercancel', onCancel)
      end()
      clearIn(root)
    }
  }, [rootRef, ctx, docId, tool])
}
