// Selecting text with the pointer, as PDF readers do. The browser only
// selects while the pointer is on a letter of the text layer (its lines are
// boxes of their own with nothing between them): past a line's end, between
// lines and in the margin it selected everything above, or nothing. Here
// the nearest line and letter count (nearestText), also where a drag starts.
//
// The live selection stays the browser's own, on the text layer's lines, so
// copying, the markup tools and reading aloud read it as before. A press on
// text that is selected is the browser's too: it drags the text away, or
// deselects it.
import { useEffect, useRef } from 'react'
import type { PageChar, Rotation } from '../engine/types'
import { lineCharStarts, offsetToChar } from '../annot/markup'
import { lineBounds, lineCount, nearestText, wordBounds, type LinePoint } from './nearestText'
import { pageChars, textPoint } from './TextLayer'
import { fromView, viewTransform } from './textGeometry'

/** A press beside the text selects only once the pointer moved further than this (CSS pixels); less is a click. */
const DRAG_SLOP_PX = 4
/** This close to the viewer's edge (CSS pixels) a drag scrolls already: the edge may be the screen's. */
const EDGE_PX = 2
/** How much a drag past the edge scrolls: this part of the way past it per frame (1/60 s), up to the most. */
const SCROLL_PART = 0.25
const SCROLL_MAX_PX = 60

/** A place in the document's text. */
interface DocPoint extends LinePoint {
  page: number
}

/** The place nearest to the pointer, and the letter it is at. */
interface NearPoint extends DocPoint {
  letter: number
}

const before = (a: DocPoint, b: DocPoint): boolean => a.page < b.page || (a.page === b.page && a.char < b.char)

/** What a press on the pages selects as the pointer moves. */
interface Press {
  /** Letters from where it began, or whole words or lines (after a double or triple click). */
  unit: 'char' | 'word' | 'line'
  /** Where the selection starts, and the other end of the first word or line. */
  from: DocPoint
  to: DocPoint
  /** Where it began, while the pointer has not moved enough to be a drag. */
  still: { x: number; y: number } | null
  /** The pointer. */
  x: number
  y: number
}

const pageNumber = (el: Element): number => Number(el.getAttribute('data-page'))

/** The page of `root` at the client point, or the nearest one. */
function pageAt(root: HTMLElement, x: number, y: number): HTMLElement | null {
  let best: HTMLElement | null = null
  let distance = Infinity
  for (const el of root.querySelectorAll<HTMLElement>('[data-page]')) {
    const r = el.getBoundingClientRect()
    const d = Math.hypot(Math.max(r.left - x, x - r.right, 0), Math.max(r.top - y, y - r.bottom, 0))
    if (d < distance) {
      best = el
      distance = d
    }
  }
  return best
}

/** The text nearest to the client point on the page `el`; null when it has none (yet). */
function onPage(el: HTMLElement, x: number, y: number): NearPoint | null {
  const chars = pageChars(el)
  if (!chars || chars.length === 0) return null
  const r = el.getBoundingClientRect()
  const t = viewTransform(Number(el.dataset.scale), Number(el.dataset.rotation) as Rotation)
  const p = fromView(t, r, x - r.left, y - r.top)
  const at = nearestText(chars, p.x, p.y)
  return at && { page: pageNumber(el), ...at }
}

/**
 * The text nearest to the client point, for a selection from page `from`:
 * a page without text ends it at the nearest text on the way back.
 */
function nearest(root: HTMLElement, x: number, y: number, from: number): NearPoint | null {
  const el = pageAt(root, x, y)
  if (!el) return null
  const at = onPage(el, x, y)
  if (at) return at
  const page = pageNumber(el)
  const pages = [...root.querySelectorAll<HTMLElement>('[data-page]')].map((p) => ({ n: pageNumber(p), chars: pageChars(p) }))
  const texts = pages.filter((p) => p.chars && p.chars.length > 0 && (page >= from ? p.n >= from && p.n < page : p.n <= from && p.n > page))
  if (texts.length === 0) return null
  const back = texts.reduce((a, b) => (page >= from === b.n > a.n ? b : a))
  const chars = back.chars as PageChar[]
  return page >= from ? { page: back.n, line: lineCount(chars) - 1, char: chars.length, letter: chars.length - 1 } : { page: back.n, line: 0, char: 0, letter: 0 }
}

/** The place `p` in the text layer on screen; null when its page is not there. */
function toDom(root: HTMLElement, p: DocPoint): [Node, number] | null {
  const el = root.querySelector(`[data-page="${p.page}"]`)
  const chars = el && pageChars(el)
  const node = el?.querySelector(`[data-line="${p.line}"]`)?.firstChild
  if (!chars || !node) return null
  const [start] = lineBounds(chars, p.line)
  let units = 0
  for (let i = start; i < p.char; i++) units += chars[i].c.length
  return [node, Math.min(units, node.nodeValue?.length ?? 0)]
}

/** The place in the text of an end of the live selection; null when it is not in the text of `root`. */
function fromDom(root: HTMLElement, node: Node | null, offset: number): DocPoint | null {
  const at = textPoint(root, node, offset)
  if (!at) return null
  const chars = pageChars(root.querySelector(`[data-page="${at.page}"]`) as Element)
  if (!chars) return null
  const starts = lineCharStarts(chars)
  const held = node?.nodeType === Node.TEXT_NODE ? node.parentElement?.getAttribute('data-line') : null
  if (held != null) return { page: at.page, line: Number(held), char: offsetToChar(chars, Number(held), offset, starts) }
  // Between two lines: the end of the one before (the start of the page's first).
  const next = starts.findIndex((s) => s >= at.char)
  const line = Math.max(0, (next < 0 ? starts.length : next) - 1)
  return { page: at.page, line, char: at.char }
}

/** True for a press on the bare page or its text, not on a link, a field, a note or a tool's surface. */
function onText(target: Element | null): 'text' | 'page' | null {
  if (!target) return null
  if (target.closest('[data-line]')) return 'text'
  return target.matches('[data-page],.page-canvas,[data-text-layer]') ? 'page' : null
}

/** True when the client point lies on selected text. */
function onSelected(x: number, y: number): boolean {
  const sel = document.getSelection()
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false
  const hit = (r: DOMRect): boolean => x >= r.left && x < r.right && y >= r.top && y < r.bottom
  return [...sel.getRangeAt(0).getClientRects()].some(hit)
}

/**
 * Makes presses on the pages of the viewer `rootRef` select the nearest
 * text while `enabled` (the text may be selected, and no tool that draws is
 * in use).
 */
export function useTextSelect(rootRef: React.RefObject<HTMLElement | null>, enabled: boolean): void {
  const on = useRef(enabled)
  on.current = enabled
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let press: Press | null = null
    let touch = false
    let frame = 0
    let frameAt = 0

    const select = (from: DocPoint, to: DocPoint): void => {
      const sel = document.getSelection()
      const f = toDom(root, to)
      if (!sel || !f) return
      // Its page left the screen (it comes back as soon as it holds an end): the end it has stays.
      const a = toDom(root, from) ?? (sel.anchorNode && root.contains(sel.anchorNode) ? [sel.anchorNode, sel.anchorOffset] as const : null)
      if (!a) return
      if (sel.anchorNode === a[0] && sel.anchorOffset === a[1] && sel.focusNode === f[0] && sel.focusOffset === f[1]) return
      sel.setBaseAndExtent(a[0], a[1], f[0], f[1])
    }

    /** Selects from where the press began to the text nearest to the pointer. */
    const extend = (): void => {
      if (!press) return
      if (press.still) {
        if (Math.hypot(press.x - press.still.x, press.y - press.still.y) <= DRAG_SLOP_PX) return
        press.still = null
      }
      const { from, to, unit } = press
      const at = nearest(root, press.x, press.y, from.page)
      if (!at) return
      if (unit === 'char') return select(from, at)
      const chars = pageChars(root.querySelector(`[data-page="${at.page}"]`) as Element)
      if (!chars) return
      const [start, end] = unit === 'word' ? wordBounds(chars, at.line, at.letter) : lineBounds(chars, at.line)
      const first = { ...at, char: start }
      const last = { ...at, char: end }
      if (before(first, from)) select(to, first)
      else select(from, before(to, last) ? last : to)
    }

    const stop = (): void => {
      press = null
      cancelAnimationFrame(frame)
      frame = 0
    }

    /** Scrolls while the pointer is past the viewer's edge, a frame at a time. */
    const scroll = (now: number): void => {
      frame = 0
      if (!press || press.still) return
      const r = root.getBoundingClientRect()
      const past = (v: number, lo: number, hi: number): number => (v < lo ? v - lo : v > hi ? v - hi : 0)
      const left = r.left + root.clientLeft
      const top = r.top + root.clientTop
      const dx = past(press.x, left + EDGE_PX, left + root.clientWidth - EDGE_PX)
      const dy = past(press.y, top + EDGE_PX, top + root.clientHeight - EDGE_PX)
      if (dx === 0 && dy === 0) return
      const frames = Math.min(4, Math.max(0.5, (now - frameAt) / (1000 / 60)))
      frameAt = now
      const step = (d: number): number =>
        d === 0 ? 0 : Math.sign(d) * Math.max(1, Math.min(SCROLL_MAX_PX, Math.abs(d) * SCROLL_PART) * frames)
      root.scrollLeft += step(dx)
      root.scrollTop += step(dy)
      extend()
      frame = requestAnimationFrame(scroll)
    }

    const onPointerDown = (e: PointerEvent): void => {
      touch = e.pointerType === 'touch'
    }

    const onMouseDown = (e: MouseEvent): void => {
      stop()
      if (!on.current || touch || e.button !== 0 || e.defaultPrevented) return
      const target = e.target instanceof Element ? e.target : null
      const where = onText(target)
      if (!where) return
      const el = target?.closest<HTMLElement>('[data-page]')
      const at = el && onPage(el, e.clientX, e.clientY)
      if (!el || !at) return
      const place = { x: e.clientX, y: e.clientY }
      // Its first click is one on the bare page: a second there selects nothing.
      if (e.detail > 1 && where === 'page') return
      if (where === 'text' && !e.shiftKey && e.detail < 2 && onSelected(e.clientX, e.clientY)) return
      const sel = document.getSelection()
      const held = e.shiftKey && sel ? fromDom(root, sel.anchorNode, sel.anchorOffset) : null
      // On a shape, a note's frame or a picture put in: not a press on the text beside it.
      if (where === 'page' && !held && el.hasAttribute('data-annot-hover')) return
      // The browser would select its own way as the pointer moves, whatever becomes
      // of the moves; so the press is taken from it, with the focus it gives.
      e.preventDefault()
      root.closest<HTMLElement>('[tabindex]')?.focus({ preventScroll: true })
      if (held) {
        press = { unit: 'char', from: held, to: held, still: null, ...place }
        extend()
        return
      }
      const unit = e.detail === 2 ? 'word' : e.detail > 2 ? 'line' : 'char'
      const chars = pageChars(el) as PageChar[]
      const [start, end] = unit === 'word' ? wordBounds(chars, at.line, at.letter) : unit === 'line' ? lineBounds(chars, at.line) : [at.char, at.char]
      press = {
        unit,
        from: { ...at, char: start },
        to: { ...at, char: end },
        still: where === 'page' || unit !== 'char' ? place : null,
        ...place
      }
      select(press.from, press.to)
    }

    const onPointerMove = (e: PointerEvent): void => {
      if (!press) return
      // Released where no event came from.
      if ((e.buttons & 1) === 0) return stop()
      press.x = e.clientX
      press.y = e.clientY
      extend()
      if (!frame) {
        frameAt = performance.now()
        frame = requestAnimationFrame(scroll)
      }
    }

    // Before the markup tools read the selection (on the release as well).
    const onPointerUp = (e: PointerEvent): void => {
      if (!press || e.button !== 0) return
      press.x = e.clientX
      press.y = e.clientY
      extend()
      stop()
    }

    // The wheel, with the button held: the text under the pointer is another one.
    const onScroll = (): void => {
      if (press && !press.still) extend()
    }

    root.addEventListener('pointerdown', onPointerDown, true)
    root.addEventListener('mousedown', onMouseDown)
    root.addEventListener('scroll', onScroll)
    window.addEventListener('pointermove', onPointerMove, true)
    window.addEventListener('pointerup', onPointerUp, true)
    window.addEventListener('pointercancel', stop)
    return () => {
      stop()
      root.removeEventListener('pointerdown', onPointerDown, true)
      root.removeEventListener('mousedown', onMouseDown)
      root.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onPointerMove, true)
      window.removeEventListener('pointerup', onPointerUp, true)
      window.removeEventListener('pointercancel', stop)
    }
  }, [rootRef])
}
