// Page layout and zoom math for the viewer. Pure: no DOM, no React.
// Lengths are CSS pixels unless a name says otherwise; page indices are 0-based.
import type { PageSize, Rotation } from '@kadran/pdf-engine/ui/types'

export type ViewMode = 'single' | 'continuous' | 'two-page'
export type ZoomSetting = { mode: 'fit-page' | 'fit-width' } | { mode: 'percent'; value: number }

export const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8]
export const ZOOM_MIN = 0.1
export const ZOOM_MAX = 8

/** Space between two pages, and above the first and below the last. */
export const PAGE_GAP = 12
/** Space left and right of the pages. */
export const PAGE_MARGIN = 24
/** The width `resolveZoom` sets aside for the vertical scroll bar. */
export const SCROLLBAR_WIDTH = 16
/** CSS pixels per PDF point at scale 1 (100%). */
export const PX_PER_POINT = 96 / 72
/** Neither side of a rendered page bitmap may be longer than this (device pixels). */
export const MAX_BITMAP_SIDE = 4096

export interface PageRect {
  /** The page this rectangle belongs to. */
  index: number
  x: number
  y: number
  width: number
  height: number
}

export interface Layout {
  rects: PageRect[]
  totalWidth: number
  totalHeight: number
}

/** A point on a page, as fractions of the page's width and height. */
export interface Anchor {
  index: number
  fx: number
  fy: number
}

function clampZoom(scale: number): number {
  // A NaN (0/0 for a page without a size) falls back to 100%.
  if (Number.isNaN(scale)) return 1
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, scale))
}

/** The size of a page on screen at scale 1 with the view rotation applied. */
function pageBox(page: PageSize, rotation: Rotation): { width: number; height: number } {
  const turned = rotation === 90 || rotation === 270
  return {
    width: (turned ? page.height : page.width) * PX_PER_POINT,
    height: (turned ? page.width : page.height) * PX_PER_POINT
  }
}

/**
 * The scale a zoom setting stands for; 1 is 100%, where one PDF point takes
 * 96/72 CSS pixels. `viewport` is the whole scrolling area including its
 * scroll bar; fitting leaves room for the scroll bar and the side margins.
 */
export function resolveZoom(
  z: ZoomSetting,
  page: PageSize,
  rotation: Rotation,
  viewport: { width: number; height: number },
  viewMode: ViewMode
): number {
  if (z.mode === 'percent') return clampZoom(z.value / 100)
  const box = pageBox(page, rotation)
  const available = viewport.width - PAGE_MARGIN * 2 - SCROLLBAR_WIDTH
  const byWidth = viewMode === 'two-page' ? (available - PAGE_GAP) / (box.width * 2) : available / box.width
  if (z.mode === 'fit-width') return clampZoom(byWidth)
  const byHeight = (viewport.height - PAGE_MARGIN * 2) / box.height
  return clampZoom(Math.min(byWidth, byHeight))
}

/**
 * A step this close to the current scale (as a fraction of it) is skipped:
 * from a fit-width zoom of 124 % the next step is 150 %, not 125 %.
 */
export const ZOOM_STEP_TOLERANCE = 0.03

/** The next (`dir` 1) or previous (`dir` -1) zoom step; the ends stay put. */
export function zoomStep(current: number, dir: 1 | -1): number {
  // Tolerance for scales that went through a percent and back.
  const epsilon = 1e-6
  const first = ZOOM_STEPS[0]
  const last = ZOOM_STEPS[ZOOM_STEPS.length - 1]
  if (dir === 1) {
    const step = ZOOM_STEPS.find((s) => s > current * (1 + ZOOM_STEP_TOLERANCE))
    // Near the end the end itself is still one step away.
    return step ?? (last > current + epsilon ? last : current)
  }
  const step = ZOOM_STEPS.findLast((s) => s < current / (1 + ZOOM_STEP_TOLERANCE))
  return step ?? (first < current - epsilon ? first : current)
}

/**
 * Places the pages in a scrolling area `viewportWidth` wide. The rectangles
 * come in page order, so their `y` never decreases.
 *
 * - `continuous`: one column.
 * - `two-page`: book spreads; the first page stands alone on the right, then 2-3, 4-5...
 * - `single`: only `activePage`.
 */
export function computeLayout(
  sizes: PageSize[],
  mode: ViewMode,
  scale: number,
  rotation: Rotation,
  viewportWidth: number,
  activePage = 0
): Layout {
  const boxes = sizes.map((size) => {
    const box = pageBox(size, rotation)
    return { width: box.width * scale, height: box.height * scale }
  })
  if (boxes.length === 0) return { rects: [], totalWidth: viewportWidth, totalHeight: 0 }

  if (mode === 'two-page') {
    const widest = Math.max(...boxes.map((box) => box.width))
    const totalWidth = Math.max(viewportWidth, widest * 2 + PAGE_GAP + PAGE_MARGIN * 2)
    const spine = totalWidth / 2
    const rects: PageRect[] = []
    let y = PAGE_GAP
    // Page 0 is the right half of the first spread; after that odd indices are on the left.
    for (let i = 0; i < boxes.length; i += i === 0 ? 1 : 2) {
      const row = i === 0 ? [undefined, boxes[0]] : [boxes[i], boxes[i + 1]]
      const [left, right] = row
      if (left) rects.push({ index: i, x: spine - PAGE_GAP / 2 - left.width, y, ...left })
      if (right) rects.push({ index: left ? i + 1 : i, x: spine + PAGE_GAP / 2, y, ...right })
      y += Math.max(left?.height ?? 0, right?.height ?? 0) + PAGE_GAP
    }
    return { rects, totalWidth, totalHeight: y }
  }

  const shown =
    mode === 'single' ? [Math.min(Math.max(0, Math.trunc(activePage) || 0), boxes.length - 1)] : boxes.map((_, i) => i)
  const widest = Math.max(...shown.map((i) => boxes[i].width))
  const totalWidth = Math.max(viewportWidth, widest + PAGE_MARGIN * 2)
  const rects: PageRect[] = []
  let y = PAGE_GAP
  for (const index of shown) {
    const box = boxes[index]
    rects.push({ index, x: (totalWidth - box.width) / 2, y, ...box })
    y += box.height + PAGE_GAP
  }
  return { rects, totalWidth, totalHeight: y }
}

/**
 * The first and last position in `rects` that should be drawn: the ones that
 * intersect the viewport, widened by `overscan` on both sides. The range is
 * empty (last < first) only when there are no rectangles.
 */
export function visibleRange(
  rects: PageRect[],
  scrollTop: number,
  viewportHeight: number,
  overscan: number
): [number, number] {
  if (rects.length === 0) return [0, -1]
  const bottom = scrollTop + viewportHeight
  // Binary search on `y`, which never decreases: the first rectangle that
  // starts at or below the bottom edge; everything from there on is out.
  let lo = 0
  let hi = rects.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (rects[mid].y < bottom) lo = mid + 1
    else hi = mid
  }
  let last = lo - 1
  // And the first rectangle that starts below the top edge.
  lo = 0
  hi = rects.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (rects[mid].y <= scrollTop) lo = mid + 1
    else hi = mid
  }
  // Rectangles that start above the top edge can still reach into view. In a
  // two-page row the pages differ in height, so look at both of the last row.
  let first = lo
  for (let i = lo - 1; i >= Math.max(0, lo - 2); i--) {
    if (rects[i].y + rects[i].height > scrollTop) first = i
  }
  // Likewise the shorter page of the last row may end above the viewport.
  while (last >= first && rects[last].y + rects[last].height <= scrollTop) last--
  if (last < first) {
    // Nothing intersects (the viewport is in a gap or past the end): centre
    // the overscan on where the viewport is.
    first = Math.min(first, rects.length - 1)
    last = first
  }
  return [Math.max(0, first - overscan), Math.min(rects.length - 1, last + overscan)]
}

/** The page that takes up most of the viewport's height; the nearest when none is in view. */
export function pageAtScroll(rects: PageRect[], scrollTop: number, viewportHeight: number): number {
  if (rects.length === 0) return 0
  const bottom = scrollTop + viewportHeight
  const [first, last] = visibleRange(rects, scrollTop, viewportHeight, 0)
  let best = rects[first]
  let bestShare = 0
  for (let i = first; i <= last; i++) {
    const r = rects[i]
    const share = Math.min(bottom, r.y + r.height) - Math.max(scrollTop, r.y)
    if (share > bestShare) {
      best = r
      bestShare = share
    }
  }
  return best.index
}

/** The page nearest to the point (x, y) of the scrolled content, and where on it the point is. */
export function anchorAt(rects: PageRect[], x: number, y: number): Anchor | null {
  let nearest: PageRect | null = null
  let nearestDistance = Infinity
  for (const r of rects) {
    const dx = Math.max(r.x - x, 0, x - (r.x + r.width))
    const dy = Math.max(r.y - y, 0, y - (r.y + r.height))
    const distance = dx * dx + dy * dy
    if (distance < nearestDistance) {
      nearest = r
      nearestDistance = distance
    }
  }
  if (!nearest || nearest.width === 0 || nearest.height === 0) return null
  return { index: nearest.index, fx: (x - nearest.x) / nearest.width, fy: (y - nearest.y) / nearest.height }
}

/**
 * The scroll position that puts `anchor` at (viewportX, viewportY) of the
 * viewport, or null when the anchor's page is not in the layout.
 */
export function scrollForAnchor(
  rects: PageRect[],
  anchor: Anchor,
  viewportX: number,
  viewportY: number
): { left: number; top: number } | null {
  const r = rects.find((rect) => rect.index === anchor.index)
  if (!r) return null
  return { left: r.x + anchor.fx * r.width - viewportX, top: r.y + anchor.fy * r.height - viewportY }
}

/**
 * The room (CSS pixels) the read aloud bar takes at the bottom of the
 * viewport, with a little air: its bottom offset (--space-3, 12 px) and its
 * height (42 px, .speech-bar in app.css), and 10 px more.
 */
export const READING_BAR_CLEARANCE = 64

/**
 * The scroll position that shows the sentence read aloud: as revealScroll,
 * but the bottom READING_BAR_CLEARANCE of the viewport, under the reading
 * bar, does not count as in view.
 */
export function followScroll(
  scroll: { left: number; top: number },
  viewport: { width: number; height: number },
  box: { x0: number; y0: number; x1: number; y1: number }
): { left: number; top: number } {
  const height = Math.max(viewport.height / 2, viewport.height - READING_BAR_CLEARANCE)
  return revealScroll(scroll, { width: viewport.width, height }, box)
}

/**
 * The scroll position that shows a box of the scrolled content (a search
 * match): unchanged while the box is wholly in view; otherwise, along each
 * axis the box is cut off on, the box goes a third of the way into the
 * viewport.
 */
export function revealScroll(
  scroll: { left: number; top: number },
  viewport: { width: number; height: number },
  box: { x0: number; y0: number; x1: number; y1: number }
): { left: number; top: number } {
  let { left, top } = scroll
  if (box.y0 < top || box.y1 > top + viewport.height) top = Math.max(0, box.y0 - viewport.height / 3)
  if (box.x0 < left || box.x1 > left + viewport.width) left = Math.max(0, box.x0 - viewport.width / 3)
  return { left, top }
}

/**
 * The engine scale (bitmap pixels per PDF point) for drawing a page at
 * `scale` on a screen with the given device pixel ratio. Capped so neither
 * side of the bitmap passes MAX_BITMAP_SIDE; beyond that the bitmap is
 * stretched on screen instead.
 */
export function renderScale(page: PageSize, scale: number, devicePixelRatio: number): number {
  const wanted = scale * PX_PER_POINT * devicePixelRatio
  const longest = Math.max(page.width, page.height)
  return longest > 0 ? Math.min(wanted, MAX_BITMAP_SIDE / longest) : wanted
}

/**
 * The page `dir` pages (one spread in the two-page mode) away from `page`,
 * for the previous/next buttons; at the ends the page stays put.
 */
export function stepPage(page: number, dir: 1 | -1, pageCount: number, viewMode: ViewMode): number {
  let target = page + dir
  if (viewMode === 'two-page') {
    // Spreads are [0], [1 2], [3 4], ...: each starts at 0 or an odd page.
    const start = page === 0 ? 0 : page % 2 === 1 ? page : page - 1
    if (dir === 1) target = start === 0 ? 1 : start + 2
    else target = start === 0 ? -1 : Math.max(0, start - 2)
  }
  return target >= 0 && target < pageCount ? target : page
}

/** Wheel delta (CSS pixels) that makes one zoom step: one notch of a mouse wheel. */
export const WHEEL_ZOOM_DELTA = 100
/** A pause of the wheel longer than this (ms) drops what was collected. */
export const WHEEL_IDLE_MS = 250

/** Ctrl+wheel delta collected towards the next zoom step. */
export interface WheelState {
  delta: number
  /** When the last event came, in ms. */
  time: number
}

/**
 * Adds one Ctrl+wheel event (`deltaY` in CSS pixels, `time` in ms). Returns
 * the zoom step to take now: 1 in, -1 out or 0 not yet. A touchpad sends many
 * small deltas; they are collected so a pinch zooms one step per mouse-wheel
 * notch worth of movement, and never more than one step per event.
 */
export function accumulateWheel(state: WheelState, deltaY: number, time: number): { state: WheelState; dir: 1 | -1 | 0 } {
  const fresh = time - state.time > WHEEL_IDLE_MS || Math.sign(deltaY) !== Math.sign(state.delta)
  const delta = (fresh ? 0 : state.delta) + deltaY
  if (Math.abs(delta) < WHEEL_ZOOM_DELTA) return { state: { delta, time }, dir: 0 }
  return { state: { delta: 0, time }, dir: delta < 0 ? 1 : -1 }
}
