// The place in a page's text nearest to a point of the page, for selecting
// text with the pointer: past a line's end, between lines and in the margin
// the nearest line and letter count. Pure: no DOM. Positions are in page
// space (PDF points, top-left origin, the page's own /Rotate applied).
import type { PageChar } from '../engine/types'
import { lineCharStarts } from '../annot/markup'

/** A place in a page's text: before character `char`, on line `line` (a line's end is also the next one's start). */
export interface LinePoint {
  line: number
  char: number
}

/** A line's box, seen along and across the way its text runs. */
interface Line {
  /** The index of its first character, and the one after its last. */
  start: number
  end: number
  /** True when the text runs up or down the page. */
  vertical: boolean
  /** True when it runs at an angle: its box says little about where it is. */
  skew: boolean
  /** Its extent along the text (x for a horizontal line) and across it. */
  a0: number
  a1: number
  c0: number
  c1: number
  block: Block
}

/** Lines under each other: a column, a paragraph, a table's column. */
interface Block {
  vertical: boolean
  a0: number
  a1: number
  c0: number
  c1: number
  /** The height of its last line. */
  size: number
  /** How far to its sides a point still belongs to it: half way to the text beside it (worked out when asked for). */
  reach?: [number, number]
}

interface PageLines {
  lines: Line[]
  blocks: Block[]
}

/** A run at more than about 6 degrees to the page's edges is skew. */
const SKEW = 0.1
/** A new line may join one of the last blocks only (a table's row is that many cells wide). */
const RECENT_BLOCKS = 12
/** Distances closer than this (points) are the same. */
const EPS = 0.01

const cache = new WeakMap<PageChar[], PageLines>()

/** True when a line of this box goes on under (or over) the block. */
function continues(b: Block, a0: number, a1: number, c0: number, c1: number): boolean {
  const size = c1 - c0
  if (size <= 0 || b.size <= 0 || size > b.size * 1.6 || b.size > size * 1.6) return false
  const overlap = Math.min(b.a1, a1) - Math.max(b.a0, a0)
  if (overlap < Math.min(b.a1 - b.a0, a1 - a0) / 2) return false
  const gap = Math.max(c0 - b.c1, b.c0 - c1)
  return gap < size * 1.2 && gap > -size * 0.6
}

function pageLines(chars: PageChar[]): PageLines {
  const known = cache.get(chars)
  if (known) return known
  const starts = lineCharStarts(chars)
  const lines: Line[] = []
  const blocks: Block[] = []
  starts.forEach((start, i) => {
    const end = starts[i + 1] ?? chars.length
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (let k = start; k < end; k++) {
      const c = chars[k]
      x0 = Math.min(x0, c.x0)
      y0 = Math.min(y0, c.y0)
      x1 = Math.max(x1, c.x1)
      y1 = Math.max(y1, c.y1)
    }
    const [dx, dy] = chars[start].dir ?? [1, 0]
    const vertical = Math.abs(dy) > Math.abs(dx)
    const skew = Math.min(Math.abs(dx), Math.abs(dy)) > SKEW
    const [a0, a1, c0, c1] = vertical ? [y0, y1, x0, x1] : [x0, x1, y0, y1]
    let block = skew
      ? undefined
      : blocks.slice(-RECENT_BLOCKS).findLast((b) => b.vertical === vertical && continues(b, a0, a1, c0, c1))
    if (block) {
      block.a0 = Math.min(block.a0, a0)
      block.a1 = Math.max(block.a1, a1)
      block.c0 = Math.min(block.c0, c0)
      block.c1 = Math.max(block.c1, c1)
      block.size = c1 - c0
    } else {
      block = { vertical, a0, a1, c0, c1, size: c1 - c0 }
      if (!skew) blocks.push(block)
    }
    lines.push({ start, end, vertical, skew, a0, a1, c0, c1, block })
  })
  const made = { lines, blocks }
  cache.set(chars, made)
  return made
}

/** Half way from the block to the text beside it, on either side. */
function reachOf(block: Block, blocks: Block[]): [number, number] {
  if (block.reach) return block.reach
  let lo = -Infinity
  let hi = Infinity
  for (const b of blocks) {
    if (b === block || b.vertical !== block.vertical) continue
    if (b.c0 >= block.c1 - EPS || b.c1 <= block.c0 + EPS) continue
    if (b.a1 <= block.a0 + EPS) lo = Math.max(lo, (b.a1 + block.a0) / 2)
    else if (b.a0 >= block.a1 - EPS) hi = Math.min(hi, (block.a1 + b.a0) / 2)
  }
  return (block.reach = [lo, hi])
}

const outside = (v: number, lo: number, hi: number): number => Math.max(lo - v, v - hi, 0)

/** The line nearest to (x, y); null on a page without text. */
function nearestLine(chars: PageChar[], x: number, y: number): number | null {
  const { lines, blocks } = pageLines(chars)
  if (lines.length === 0) return null
  // Which way most of the text runs; a line that runs another way (a note
  // up the margin, a slanted stamp) counts only right under the pointer.
  let across = 0
  let along = 0
  for (const l of lines) if (!l.skew) l.vertical ? (across += l.end - l.start) : (along += l.end - l.start)
  const mainVertical = across > along
  const anyStraight = across + along > 0
  let best = -1
  let bestGap = Infinity
  let bestSide = Infinity
  let bestMid = Infinity
  let under = -1
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    const a = l.vertical ? y : x
    const c = l.vertical ? x : y
    const gap = outside(c, l.c0, l.c1)
    if (l.skew || l.vertical !== mainVertical) {
      if (gap === 0 && outside(a, l.a0, l.a1) === 0 && onLetter(chars, l, x, y)) under = i
      continue
    }
    if (gap > bestGap + EPS) continue
    const side = outside(a, l.a0, l.a1)
    const mid = Math.abs(c - (l.c0 + l.c1) / 2) / Math.max(l.c1 - l.c0, EPS)
    if (Math.abs(gap - bestGap) <= EPS) {
      // Lines whose boxes overlap: in one block the one whose middle is nearer, else the one beside the point.
      const closer = lines[best].block === l.block || Math.abs(side - bestSide) <= EPS ? mid < bestMid : side < bestSide
      if (!closer) continue
    }
    const [lo, hi] = reachOf(l.block, blocks)
    if (a < lo - EPS || a > hi + EPS) continue
    best = i
    bestGap = gap
    bestSide = side
    bestMid = mid
  }
  if (under >= 0 && (best < 0 || bestGap > 0 || bestSide > 0)) return under
  if (best >= 0) return best
  // No line reaches here (or the page has only slanted text): the nearest box.
  let nearest = 0
  let distance = Infinity
  lines.forEach((l, i) => {
    if (l.skew && anyStraight) return
    const d = l.skew
      ? letterDistance(chars, l, x, y)
      : Math.hypot(outside(l.vertical ? y : x, l.a0, l.a1), outside(l.vertical ? x : y, l.c0, l.c1))
    if (d < distance) {
      distance = d
      nearest = i
    }
  })
  return nearest
}

function letterDistance(chars: PageChar[], l: Line, x: number, y: number): number {
  let d = Infinity
  for (let i = l.start; i < l.end; i++) {
    const c = chars[i]
    d = Math.min(d, Math.hypot(outside(x, c.x0, c.x1), outside(y, c.y0, c.y1)))
  }
  return d
}

const onLetter = (chars: PageChar[], l: Line, x: number, y: number): boolean => letterDistance(chars, l, x, y) === 0

/**
 * Whether the text reads towards higher coordinates at character `i`: from
 * where the closer of its neighbours on the line is (text that runs right
 * to left, or both ways on one line).
 */
function forwardAt(chars: PageChar[], l: Line, i: number, lo: (c: PageChar) => number, hi: (c: PageChar) => number): boolean {
  const mid = (k: number): number => (lo(chars[k]) + hi(chars[k])) / 2
  let forward = true
  let closest = Infinity
  for (const k of [i - 1, i + 1]) {
    if (k < l.start || k >= l.end) continue
    const step = mid(k) - mid(i)
    if (Math.abs(step) <= EPS || Math.abs(step) >= closest) continue
    closest = Math.abs(step)
    forward = step > 0 === k > i
  }
  return forward
}

/**
 * The place in the text nearest to the point (x, y) of the page, and the
 * nearest letter itself (`letter`: it is before or after the place); null
 * on a page without text.
 */
export function nearestText(chars: PageChar[], x: number, y: number): (LinePoint & { letter: number }) | null {
  const line = nearestLine(chars, x, y)
  if (line === null) return null
  const l = pageLines(chars).lines[line]
  const lo = (c: PageChar): number => (l.skew || !l.vertical ? c.x0 : c.y0)
  const hi = (c: PageChar): number => (l.skew || !l.vertical ? c.x1 : c.y1)
  const at = l.skew || !l.vertical ? x : y
  let first = l.start
  let last = l.start
  let distance = Infinity
  for (let i = l.start; i < l.end; i++) {
    const c = chars[i]
    const d = l.skew ? Math.hypot(outside(x, c.x0, c.x1), outside(y, c.y0, c.y1)) : outside(at, lo(c), hi(c))
    if (d < distance - EPS) {
      distance = d
      first = i
      last = i
    } else if (d <= distance + EPS && i === last + 1 && Math.abs(lo(c) - lo(chars[first])) <= EPS && Math.abs(hi(c) - hi(chars[first])) <= EPS) {
      // Letters drawn as one (a ligature) are taken together.
      last = i
    }
  }
  const upper = at >= (lo(chars[first]) + hi(chars[first])) / 2
  return { line, char: upper === forwardAt(chars, l, first, lo, hi) ? last + 1 : first, letter: first }
}

/** The characters `[start, end)` of line `line`. */
export function lineBounds(chars: PageChar[], line: number): [number, number] {
  const l = pageLines(chars).lines[line]
  return l ? [l.start, l.end] : [chars.length, chars.length]
}

/** How many lines the page has. */
export const lineCount = (chars: PageChar[]): number => pageLines(chars).lines.length

let segmenter: Intl.Segmenter | undefined

/**
 * The characters `[start, end)` of the word that letter `letter` of line
 * `line` is in, with the blank after it, as Windows programs select words;
 * or of the blank itself.
 */
export function wordBounds(chars: PageChar[], line: number, letter: number): [number, number] {
  const [start, end] = lineBounds(chars, line)
  const text = chars.slice(start, end).map((c) => c.c)
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' })
  let units = 0
  const offsets = text.map((c) => (units += c.length) - c.length)
  const wanted = offsets[letter - start] ?? 0
  for (const { index, segment } of segmenter.segment(text.join(''))) {
    const stop = index + segment.length
    if (wanted < index || wanted >= stop) continue
    const from = offsets.findIndex((o, i) => o + text[i].length > index)
    let to = offsets.findIndex((o) => o >= stop)
    if (to < 0) return [start + from, end]
    if (segment.trim() !== '') while (to < text.length && text[to].trim() === '') to++
    return [start + from, start + to]
  }
  return [start, end]
}
