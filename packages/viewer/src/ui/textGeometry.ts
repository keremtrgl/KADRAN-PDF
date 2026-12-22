// Geometry of the layers that lie on top of a page's canvas (text, links).
// Pure: no DOM, no React. The engine gives positions in PDF points in page
// space (top-left origin, the page's own /Rotate applied); the functions here
// take them to CSS pixels inside the page's box on screen, which is scaled
// and turned by the view rotation exactly like the canvas.
import type { PageChar, Rotation } from '@kadran/pdf-engine/ui/types'
import { PX_PER_POINT } from './layout'

/**
 * Page space to the page's box on screen: a point (x, y) in PDF points lands
 * on (originX * box.width + a*x + c*y, originY * box.height + b*x + d*y).
 */
export interface ViewTransform {
  /** The corner of the box the page's own top-left corner lands on, as a fraction of the box's size. */
  originX: 0 | 1
  originY: 0 | 1
  /** The linear part, named as in a CSS `matrix(a, b, c, d, 0, 0)`. */
  a: number
  b: number
  c: number
  d: number
}

/** `scale` 1 is 100%. `rotation` is the clockwise view rotation, as the engine renders it. */
export function viewTransform(scale: number, rotation: Rotation): ViewTransform {
  const k = scale * PX_PER_POINT
  switch (rotation) {
    case 90:
      return { originX: 1, originY: 0, a: 0, b: k, c: -k, d: 0 }
    case 180:
      return { originX: 1, originY: 1, a: -k, b: 0, c: 0, d: -k }
    case 270:
      return { originX: 0, originY: 1, a: 0, b: -k, c: k, d: 0 }
    default:
      return { originX: 0, originY: 0, a: k, b: 0, c: 0, d: k }
  }
}

/** Where the point (x, y) of the page is inside the page's box on screen. */
export function toView(
  t: ViewTransform,
  box: { width: number; height: number },
  x: number,
  y: number
): { x: number; y: number } {
  return {
    x: t.originX * box.width + t.a * x + t.c * y,
    y: t.originY * box.height + t.b * x + t.d * y
  }
}

/** The inverse of `toView`: the point of the page (PDF points, page space) at (x, y) of the page's box on screen. */
export function fromView(
  t: ViewTransform,
  box: { width: number; height: number },
  x: number,
  y: number
): { x: number; y: number } {
  const vx = x - t.originX * box.width
  const vy = y - t.originY * box.height
  const det = t.a * t.d - t.b * t.c
  return { x: (t.d * vx - t.c * vy) / det, y: (t.a * vy - t.b * vx) / det }
}

export interface LayerStyle {
  left: string
  top: string
  transform: string
  transformOrigin: string
}

/**
 * CSS for an absolutely positioned layer inside the page's box whose content
 * is laid out in PDF points: the same mapping as `toView`, with the box's
 * size left to the browser (percentages).
 */
export function layerStyle(t: ViewTransform): LayerStyle {
  return {
    left: t.originX === 1 ? '100%' : '0',
    top: t.originY === 1 ? '100%' : '0',
    transform: `matrix(${t.a}, ${t.b}, ${t.c}, ${t.d}, 0, 0)`,
    transformOrigin: '0 0'
  }
}

/** A line of text and the bounds of its characters, in PDF points in page space. */
export interface TextLine {
  text: string
  x: number
  y: number
  width: number
  height: number
}

/** Groups the characters of a page into its lines. */
export function splitLines(chars: PageChar[]): TextLine[] {
  const lines: TextLine[] = []
  let start = 0
  for (let i = 0; i < chars.length; i++) {
    if (!chars[i].lineBreakAfter && i < chars.length - 1) continue
    let text = ''
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (let j = start; j <= i; j++) {
      const ch = chars[j]
      text += ch.c
      x0 = Math.min(x0, ch.x0)
      y0 = Math.min(y0, ch.y0)
      x1 = Math.max(x1, ch.x1)
      y1 = Math.max(y1, ch.y1)
    }
    lines.push({ text, x: x0, y: y0, width: x1 - x0, height: y1 - y0 })
    start = i + 1
  }
  return lines
}
