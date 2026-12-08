// Text search inside one page. Pure: no DOM, no Node.

import type { PageChar } from '../engine/types'
import { charsMatch } from './compare'

type Rect = [number, number, number, number]

export interface Match {
  page: number
  /** Index into the page's `PageChar[]` of the first matched character. */
  start: number
  /** Index one past the last matched character. */
  end: number
  /** One merged [x0, y0, x1, y1] per line the match touches, top line first. */
  rects: Rect[]
}

function isSpace(c: string): boolean {
  // Fast path: printable ASCII other than the space itself.
  const code = c.charCodeAt(0)
  if (code > 0x20 && code < 0x7f) return false
  return /^\s+$/.test(c)
}

/** Splits the query into characters, with whitespace runs collapsed and the ends trimmed. */
function queryUnits(query: string): string[] {
  return Array.from(query.trim().replace(/\s+/g, ' '))
}

/** One merged rect per line over the non-space characters in `chars[start, end)`. */
function lineRects(chars: PageChar[], start: number, end: number): Rect[] {
  const rects: Rect[] = []
  let current: Rect | null = null
  for (let i = start; i < end; i++) {
    const ch = chars[i]
    if (!isSpace(ch.c)) {
      if (current) {
        current[0] = Math.min(current[0], ch.x0)
        current[1] = Math.min(current[1], ch.y0)
        current[2] = Math.max(current[2], ch.x1)
        current[3] = Math.max(current[3], ch.y1)
      } else {
        current = [ch.x0, ch.y0, ch.x1, ch.y1]
        rects.push(current)
      }
    }
    if (ch.lineBreakAfter) current = null
  }
  return rects
}

/**
 * Finds every non-overlapping occurrence of `query` in a page's characters,
 * in reading order. A line break counts as a single space, and a run of
 * whitespace (in the text or in the query) matches as one space. Leading and
 * trailing whitespace of the query is ignored; an empty query finds nothing.
 */
export function findInPage(
  page: number,
  chars: PageChar[],
  query: string,
  caseSensitive: boolean
): Match[] {
  const q = queryUnits(query)
  if (q.length === 0) return []

  // The page text with whitespace collapsed: `units[k]` is either a character
  // or a single ' ' standing for a whitespace run and/or a line break.
  // `source[k]` is the index in `chars` the unit came from (unused for ' ').
  const units: string[] = []
  const source: number[] = []
  const pushSpace = (): void => {
    if (units.length > 0 && units[units.length - 1] !== ' ') {
      units.push(' ')
      source.push(-1)
    }
  }
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]
    if (isSpace(ch.c)) {
      pushSpace()
    } else {
      units.push(ch.c)
      source.push(i)
    }
    if (ch.lineBreakAfter) pushSpace()
  }

  const matches: Match[] = []
  const last = units.length - q.length
  let at = 0
  while (at <= last) {
    let k = 0
    while (k < q.length && charsMatch(q[k], units[at + k], caseSensitive)) k++
    if (k < q.length) {
      at++
      continue
    }
    // The trimmed query starts and ends with a non-space character, so both
    // ends of the match map back to real characters.
    const start = source[at]
    const end = source[at + q.length - 1] + 1
    matches.push({ page, start, end, rects: lineRects(chars, start, end) })
    at += q.length
  }
  return matches
}
