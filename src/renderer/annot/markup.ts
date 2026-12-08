// Text markup (highlight, underline, strike out) from a text selection: the
// geometry that turns a run of a page's characters into the quads of the
// annotation. Pure: no DOM, no React. Positions are in page space (PDF
// points, top-left origin, the page's own /Rotate applied), like `PageChar`.
import type { PageChar, Quad } from '../engine/types'

/** A run of a page's characters: `[start, end)` indexes into the page's `PageChar` list. */
export interface PageRange {
  page: number
  start: number
  end: number
}

/** Where every line starts in `chars`, broken where `splitLines` breaks them. */
export function lineCharStarts(chars: PageChar[]): number[] {
  const starts: number[] = []
  let start = 0
  for (let i = 0; i < chars.length; i++) {
    if (!chars[i].lineBreakAfter && i < chars.length - 1) continue
    starts.push(start)
    start = i + 1
  }
  return starts
}

/**
 * The index in `chars` of the character that the UTF-16 offset `offset` of
 * line `line` stands before (a `PageChar.c` may be more than one code unit).
 * An offset inside a character stays before it; one past the line's end
 * gives the line's end.
 */
export function offsetToChar(chars: PageChar[], line: number, offset: number, starts = lineCharStarts(chars)): number {
  let i = starts[line] ?? chars.length
  const end = starts[line + 1] ?? chars.length
  let units = 0
  while (i < end && units + chars[i].c.length <= offset) {
    units += chars[i].c.length
    i++
  }
  return i
}

const isBlank = (c: PageChar): boolean => c.c.trim() === ''

/** Which way a line's text runs on the page (page space, y down). */
type Direction = 'right' | 'down' | 'left' | 'up'

/** The way a line runs, from the `dir` MuPDF gave its first glyph; 'right' without one. */
function direction(first: PageChar): Direction {
  const [dx, dy] = first.dir ?? [1, 0]
  if (Math.abs(dy) > Math.abs(dx)) return dy > 0 ? 'down' : 'up'
  return dx < 0 ? 'left' : 'right'
}

/**
 * The quad of the box (x0, y0)-(x1, y1) in MuPDF's corner order as the text
 * reads it: upper-left, upper-right, lower-left, lower-right of the text, so
 * an underline goes under the text and a strike-out along it also where the
 * text runs down, up or right to left (a page turned by its /Rotate, say).
 */
function quadOf(x0: number, y0: number, x1: number, y1: number, dir: Direction): Quad {
  switch (dir) {
    case 'down':
      return [x1, y0, x1, y1, x0, y0, x0, y1]
    case 'up':
      return [x0, y1, x0, y0, x1, y1, x1, y0]
    case 'left':
      return [x1, y1, x0, y1, x1, y0, x0, y0]
    default:
      return [x0, y0, x1, y0, x0, y1, x1, y1]
  }
}

/**
 * One quad per line for the characters `[start, end)`: around the
 * characters of the line that are in the range, white space at either end
 * of that part left out. A part that is only white space gets none. For
 * text that runs left to right the quad is `[x0,y0, x1,y0, x0,y1, x1,y1]`;
 * for text that runs another way its corners follow the text (see `quadOf`).
 */
export function charsToQuads(chars: PageChar[], start: number, end: number): Quad[] {
  const quads: Quad[] = []
  const starts = lineCharStarts(chars)
  const from = Math.max(0, start)
  const to = Math.min(chars.length, end)
  for (let line = 0; line < starts.length; line++) {
    let lo = Math.max(from, starts[line])
    let hi = Math.min(to, starts[line + 1] ?? chars.length)
    while (lo < hi && isBlank(chars[lo])) lo++
    while (hi > lo && isBlank(chars[hi - 1])) hi--
    if (lo >= hi) continue
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (let i = lo; i < hi; i++) {
      const c = chars[i]
      x0 = Math.min(x0, c.x0)
      y0 = Math.min(y0, c.y0)
      x1 = Math.max(x1, c.x1)
      y1 = Math.max(y1, c.y1)
    }
    quads.push(quadOf(x0, y0, x1, y1, direction(chars[starts[line]])))
  }
  return quads
}
