// The geometry of the shape tools (rectangle, ellipse, line, arrow): what a
// drag from one page point to another draws. Pure: page space in, page
// space out (PDF points, top-left origin, y down).
import type { Box, PageSize, Point } from '../engine/types'
import { clampBox, clampPoint } from './geometry'

/** The smallest shape drawn, in PDF points: a box both of whose sides are shorter, or a shorter line, is not created. */
export const MIN_SHAPE_PT = 4

/** The box a drag from `a` to `b` spans; with `square` a square of the longer side, towards the drag. */
export function boxFromDrag(a: Point, b: Point, square: boolean): Box {
  let [bx, by] = b
  if (square) {
    const side = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))
    bx = a[0] + (b[0] < a[0] ? -side : side)
    by = a[1] + (b[1] < a[1] ? -side : side)
  }
  return [Math.min(a[0], bx), Math.min(a[1], by), Math.max(a[0], bx), Math.max(a[1], by)]
}

/** The line a drag from `a` to `b` draws; with `snap` its angle is the nearest multiple of 45° (the end projected on it). */
export function lineFromDrag(a: Point, b: Point, snap: boolean): [Point, Point] {
  if (!snap) return [a, b]
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const step = Math.PI / 4
  const angle = Math.round(Math.atan2(dy, dx) / step) * step
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  const len = dx * ux + dy * uy
  return [a, [a[0] + ux * len, a[1] + uy * len]]
}

/**
 * The rect of a box shape: the box cut to the page, a side shorter than
 * MIN_SHAPE_PT grown to it (still on the page), or null when both are.
 */
export function shapeBox(box: Box, page: PageSize): Box | null {
  const [x0, y0, x1, y1] = clampBox(box, page)
  if (x1 - x0 < MIN_SHAPE_PT && y1 - y0 < MIN_SHAPE_PT) return null
  const grow = (lo: number, hi: number, max: number): [number, number] => {
    if (hi - lo >= MIN_SHAPE_PT) return [lo, hi]
    const mid = (lo + hi) / 2
    const from = Math.max(0, Math.min(max - MIN_SHAPE_PT, mid - MIN_SHAPE_PT / 2))
    return [from, from + MIN_SHAPE_PT]
  }
  const [nx0, nx1] = grow(x0, x1, page.width)
  const [ny0, ny1] = grow(y0, y1, page.height)
  return [nx0, ny0, nx1, ny1]
}

/** The ends of a line shape, kept on the page, or null when it is shorter than MIN_SHAPE_PT. */
export function shapeLine(from: Point, to: Point, page: PageSize): [Point, Point] | null {
  const a = clampPoint(from, page)
  const b = clampPoint(to, page)
  return Math.hypot(b[0] - a[0], b[1] - a[1]) < MIN_SHAPE_PT ? null : [a, b]
}
