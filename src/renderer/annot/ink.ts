// Geometry of the pen and the eraser: a freehand stroke made smaller before
// it is written into the PDF, and whether an eraser path touches a stroke.
// Pure: no DOM, no React. Everything is in page space (PDF points).
import type { Point } from '../engine/types'

/** A stroke has at most this many points when it is written (see `prepareStroke`). */
export const MAX_INK_POINTS = 4000

/** How far (points) a simplified stroke may stray from the one drawn. */
const TOLERANCE = 0.35

/** The distance from `p` to the segment a–b (a point when a and b are the same). */
function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = dx * dx + dy * dy
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

/**
 * The polyline with the points left out that lie within `tolerance` of the
 * line between the points kept around them (Ramer–Douglas–Peucker). The
 * first and the last point are always kept. Works without recursion, so a
 * stroke of any length is safe.
 */
export function simplify(points: Point[], tolerance: number): Point[] {
  const n = points.length
  if (n <= 2) return points.slice()
  const keep = new Uint8Array(n)
  keep[0] = 1
  keep[n - 1] = 1
  const limit = tolerance * tolerance
  const stack: number[] = [0, n - 1]
  while (stack.length > 0) {
    const last = stack.pop()!
    const first = stack.pop()!
    const [ax, ay] = points[first]
    const [bx, by] = points[last]
    const dx = bx - ax
    const dy = by - ay
    const len = dx * dx + dy * dy
    let worst = -1
    let index = -1
    // Squared distances to the segment: no square roots in the hot loop.
    for (let i = first + 1; i < last; i++) {
      const [px, py] = points[i]
      let t = len === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const ex = px - (ax + t * dx)
      const ey = py - (ay + t * dy)
      const d = ex * ex + ey * ey
      if (d > worst) {
        worst = d
        index = i
      }
    }
    if (index !== -1 && worst > limit) {
      keep[index] = 1
      stack.push(first, index, index, last)
    }
  }
  const out: Point[] = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(points[i])
  return out
}

/**
 * A stroke as it is written into the PDF: simplified, and with the
 * tolerance doubled until it has at most `MAX_INK_POINTS` points. A stroke
 * that never moved (a click) becomes a tiny line, so it still shows.
 */
export function prepareStroke(points: Point[]): Point[] {
  if (points.length === 0) return []
  const p = points[0]
  if (points.every((q) => q[0] === p[0] && q[1] === p[1])) return [p, [p[0] + 0.1, p[1]]]
  let tolerance = TOLERANCE
  let stroke = simplify(points, tolerance)
  while (stroke.length > MAX_INK_POINTS) {
    tolerance *= 2
    stroke = simplify(points, tolerance)
  }
  return stroke
}

/** The distance between the segments a–b and c–d (0 when they cross). */
function segmentDistance(a: Point, b: Point, c: Point, d: Point): number {
  const cross = (o: Point, p: Point, q: Point): number => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
  const d1 = cross(a, b, c)
  const d2 = cross(a, b, d)
  const d3 = cross(c, d, a)
  const d4 = cross(c, d, b)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0
  return Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d), distanceToSegment(c, a, b), distanceToSegment(d, a, b))
}

/**
 * True when the eraser path (one point for a click) comes within `radius`
 * of the stroke (one point counts too). Segments far from each other are
 * skipped by their boxes first, so a long stroke costs little.
 */
export function strokeHits(stroke: Point[], eraser: Point[], radius: number): boolean {
  if (stroke.length === 0 || eraser.length === 0) return false
  const segs = (pts: Point[]): [Point, Point][] =>
    pts.length === 1 ? [[pts[0], pts[0]]] : pts.slice(1).map((p, i): [Point, Point] => [pts[i], p])
  const erasing = segs(eraser)
  // The box around the eraser path, grown by the radius: stroke segments outside it cannot be hit.
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [x, y] of eraser) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  x0 -= radius
  y0 -= radius
  x1 += radius
  y1 += radius
  const n = stroke.length === 1 ? 1 : stroke.length - 1
  for (let i = 0; i < n; i++) {
    const a = stroke[i]
    const b = stroke.length === 1 ? a : stroke[i + 1]
    if (Math.max(a[0], b[0]) < x0 || Math.min(a[0], b[0]) > x1 || Math.max(a[1], b[1]) < y0 || Math.min(a[1], b[1]) > y1) {
      continue
    }
    for (const [c, d] of erasing) {
      if (
        Math.max(c[0], d[0]) < Math.min(a[0], b[0]) - radius ||
        Math.min(c[0], d[0]) > Math.max(a[0], b[0]) + radius ||
        Math.max(c[1], d[1]) < Math.min(a[1], b[1]) - radius ||
        Math.min(c[1], d[1]) > Math.max(a[1], b[1]) + radius
      ) {
        continue
      }
      if (segmentDistance(a, b, c, d) <= radius) return true
    }
  }
  return false
}
