// Geometry of the annotation layer: which annotation lies under a point,
// how a box is resized by one of its handles and how far it may be moved.
// Pure: no DOM, no React. Everything is in page space (PDF points, top-left
// origin, the page's own /Rotate applied), like `AnnotInfo`, unless a name
// says "screen" or "view".
import type { AnnotInfo, AnnotId, Box, PageSize, Point, Quad, Rotation } from '../engine/types'
import { toView, viewTransform, type ViewTransform } from '../viewer/textGeometry'

/** A resize handle: the side or corner of the box it moves, named in page space. */
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export const HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

const TEXT_MARKUP = new Set(['highlight', 'underline', 'strikeout', 'squiggly'])

function distanceToSegment([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax
  const dy = by - ay
  const len = dx * dx + dy * dy
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** The distance from `p` to the nearest point of the polyline (a single point counts); Infinity without points. */
export function distanceToPolyline(p: Point, pts: Point[]): number {
  if (pts.length === 0) return Infinity
  if (pts.length === 1) return Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1])
  let best = Infinity
  for (let i = 1; i < pts.length; i++) best = Math.min(best, distanceToSegment(p, pts[i - 1], pts[i]))
  return best
}

const inBox = ([x, y]: Point, [x0, y0, x1, y1]: Box, pad = 0): boolean =>
  x >= x0 - pad && x <= x1 + pad && y >= y0 - pad && y <= y1 + pad

/** Inside the quad (MuPDF's corner order: upper-left, upper-right, lower-left, lower-right), edges included. */
function inQuad([x, y]: Point, q: Quad): boolean {
  // Around the outline: ul, ur, lr, ll.
  const ring: Point[] = [
    [q[0], q[1]],
    [q[2], q[3]],
    [q[6], q[7]],
    [q[4], q[5]]
  ]
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = ring[i]
    const [bx, by] = ring[(i + 1) % 4]
    const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    if (cross === 0) continue
    const s = Math.sign(cross)
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}

function hits(a: AnnotInfo, p: Point, tolerance: number): boolean {
  if (TEXT_MARKUP.has(a.kind) && a.quads && a.quads.length > 0) return a.quads.some((q) => inQuad(p, q))
  const reach = a.borderWidth / 2 + tolerance
  if (a.kind === 'ink' && a.ink) return a.ink.some((stroke) => distanceToPolyline(p, stroke) <= reach)
  if (a.kind === 'line' && a.line) return distanceToPolyline(p, a.line) <= reach
  return inBox(p, a.bounds)
}

/**
 * The annotation under `p`, or null; the topmost one (last in the list)
 * when several are. Text markup is hit inside its quads, ink and lines
 * within half their width plus `tolerance`, anything else inside its bounds.
 */
export function hitTest(annots: AnnotInfo[], p: Point, tolerance: number): AnnotId | null {
  for (let i = annots.length - 1; i >= 0; i--) {
    if (hits(annots[i], p, tolerance)) return annots[i].id
  }
  return null
}

/**
 * `box` with the side or corner of `handle` moved to `to`. The other sides
 * stay; the box never turns inside out and is at least `min` wide and high.
 * `keepAspect` keeps its width to height ratio (a side handle then grows
 * the other way around the middle).
 */
export function resizeBox(box: Box, handle: Handle, to: Point, keepAspect: boolean, min = 4): Box {
  const [x0, y0, x1, y1] = box
  const west = handle.includes('w')
  const east = handle.includes('e')
  const north = handle.includes('n')
  const south = handle.includes('s')
  const w0 = x1 - x0
  const h0 = y1 - y0
  let w = east ? to[0] - x0 : west ? x1 - to[0] : w0
  let h = south ? to[1] - y0 : north ? y1 - to[1] : h0
  if (keepAspect && w0 > 0 && h0 > 0) {
    const horizontal = east || west
    const vertical = north || south
    let s = horizontal && vertical ? Math.max(w / w0, h / h0) : horizontal ? w / w0 : h / h0
    s = Math.max(s, min / w0, min / h0)
    w = w0 * s
    h = h0 * s
  } else {
    w = Math.max(w, min)
    h = Math.max(h, min)
  }
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const nx0 = west ? x1 - w : east ? x0 : cx - w / 2
  const ny0 = north ? y1 - h : south ? y0 : cy - h / 2
  return [nx0, ny0, nx0 + w, ny0 + h]
}

/**
 * The move (dx, dy) cut down so that a box on the page stays on it. A box
 * that is partly off the page already may still move back towards it.
 */
export function clampMove([x0, y0, x1, y1]: Box, dx: number, dy: number, page: PageSize): Point {
  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
  return [
    clamp(dx, Math.min(0, -x0), Math.max(0, page.width - x1)),
    clamp(dy, Math.min(0, -y0), Math.max(0, page.height - y1))
  ]
}

/** The part of `box` that is on the page. */
export function clampBox([x0, y0, x1, y1]: Box, page: PageSize): Box {
  const cx = (v: number): number => Math.max(0, Math.min(page.width, v))
  const cy = (v: number): number => Math.max(0, Math.min(page.height, v))
  return [cx(x0), cy(y0), cx(x1), cy(y1)]
}

/** A point clamped to the page. */
export function clampPoint([x, y]: Point, page: PageSize): Point {
  return [Math.max(0, Math.min(page.width, x)), Math.max(0, Math.min(page.height, y))]
}

/** The page-space vector that shows as the screen vector (sx, sy) in CSS pixels at this zoom and view rotation. */
export function screenToPage(scale: number, rotation: Rotation, sx: number, sy: number): Point {
  const { a, b, c, d } = viewTransform(scale, rotation)
  const det = a * d - b * c
  return [(d * sx - c * sy) / det, (a * sy - b * sx) / det]
}

/** Where a page box lies inside the page's box on screen, in CSS pixels (upright for every view rotation). */
export function viewBox(
  t: ViewTransform,
  box: { width: number; height: number },
  [x0, y0, x1, y1]: Box
): { left: number; top: number; width: number; height: number } {
  const p = toView(t, box, x0, y0)
  const q = toView(t, box, x1, y1)
  return { left: Math.min(p.x, q.x), top: Math.min(p.y, q.y), width: Math.abs(q.x - p.x), height: Math.abs(q.y - p.y) }
}

/** The page point a handle sits on. */
export function handlePoint([x0, y0, x1, y1]: Box, handle: Handle): Point {
  const x = handle.includes('w') ? x0 : handle.includes('e') ? x1 : (x0 + x1) / 2
  const y = handle.includes('n') ? y0 : handle.includes('s') ? y1 : (y0 + y1) / 2
  return [x, y]
}

const OPPOSITE: Record<string, string> = { n: 's', s: 'n', e: 'w', w: 'e' }

/**
 * A box that `resizeBox` made with its aspect kept, scaled down around the
 * side or corner that stays (opposite `handle`) until it is on the page.
 * Kept as it is when that fixed point is off the page itself.
 */
export function fitOnPage(result: Box, handle: Handle, original: Box, page: PageSize): Box {
  const opposite = handle.replace(/[nsew]/g, (c) => OPPOSITE[c]) as Handle
  const [ax, ay] = handlePoint(original, opposite)
  if (ax < 0 || ay < 0 || ax > page.width || ay > page.height) return result
  let s = 1
  const limit = (v: number, anchor: number, max: number): void => {
    if (v > max && v !== anchor) s = Math.min(s, (max - anchor) / (v - anchor))
    if (v < 0 && v !== anchor) s = Math.min(s, (0 - anchor) / (v - anchor))
  }
  limit(result[0], ax, page.width)
  limit(result[2], ax, page.width)
  limit(result[1], ay, page.height)
  limit(result[3], ay, page.height)
  if (s >= 1) return result
  return [ax + (result[0] - ax) * s, ay + (result[1] - ay) * s, ax + (result[2] - ax) * s, ay + (result[3] - ay) * s]
}
