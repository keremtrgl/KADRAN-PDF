// Text search inside one page. Pure: no DOM, no Node.

import type { PageChar } from './types'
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

/** Breaks no word: dropped from the text and the query. */
const SOFT_HYPHEN = '\u00ad'
/** Hyphens that may split a word at a line end. */
const HYPHENS = new Set(['-', '\u2010'])

/** A combining mark (a cedilla, a breve, ...): it belongs to the character before it. */
function isMark(c: string): boolean {
  // Fast path: nothing below U+0300 is a combining mark.
  if (c.charCodeAt(0) < 0x300) return false
  return /^\p{M}+$/u.test(c)
}

/**
 * Splits the query into units: a character with the combining marks after
 * it, composed (NFC), so a decomposed 'ğ' is one unit. Whitespace runs are
 * collapsed and the ends trimmed; soft hyphens are dropped.
 */
function queryUnits(query: string): string[] {
  const units: string[] = []
  for (const c of query.normalize('NFC').trim().replace(/\s+/g, ' ')) {
    if (c === SOFT_HYPHEN) continue
    const last = units.length - 1
    if (last >= 0 && units[last] !== ' ' && isMark(c)) units[last] = (units[last] + c).normalize('NFC')
    else units.push(c)
  }
  return units
}

/** Whether only whitespace lies between `chars[i]` and the end of its line. */
function endsLine(chars: PageChar[], i: number): boolean {
  if (chars[i].lineBreakAfter) return true
  for (let j = i + 1; j < chars.length && isSpace(chars[j].c); j++) if (chars[j].lineBreakAfter) return true
  return false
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
 * Text and query are compared composed (NFC): a letter stored as a base
 * letter and combining marks matches the letter typed. Soft hyphens are
 * ignored, and a word split by a hyphen at a line end ("belge-" / "leme")
 * is found without the hyphen as well as with it.
 */
export function findInPage(
  page: number,
  chars: PageChar[],
  query: string,
  caseSensitive: boolean
): Match[] {
  const q = queryUnits(query)
  if (q.length === 0) return []

  // The page text with whitespace collapsed: `units[k]` is either a
  // character (with its combining marks, composed) or a single ' ' standing
  // for a whitespace run and/or a line break. `source[k]` and `ends[k]` are
  // the indices in `chars` the unit starts at and ends before (unused for
  // ' '). `soft[k]`: a hyphen at a line end, or the space after one (or
  // after a soft hyphen there), which a match may skip: "belge-" / "leme"
  // is found as "belgeleme", "belge-leme" and "belge- leme".
  const units: string[] = []
  const source: number[] = []
  const ends: number[] = []
  const soft: boolean[] = []
  /** After a hyphen at a line end: the whitespace up to the next word is a space a match may skip. */
  let joining = false
  const pushSpace = (): void => {
    if (units.length > 0 && units[units.length - 1] !== ' ') {
      units.push(' ')
      source.push(-1)
      ends.push(-1)
      soft.push(joining)
    }
  }
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]
    const c = ch.c
    const last = units.length - 1
    if (isSpace(c)) {
      pushSpace()
    } else if (c === SOFT_HYPHEN) {
      if (endsLine(chars, i)) joining = true
    } else if (last >= 0 && units[last] !== ' ' && isMark(c)) {
      units[last] = (units[last] + c).normalize('NFC')
      ends[last] = i + 1
    } else {
      joining = false
      units.push(c)
      source.push(i)
      ends.push(i + 1)
      const hyphen = HYPHENS.has(c) && endsLine(chars, i)
      soft.push(hyphen)
      if (hyphen) joining = true
    }
    if (ch.lineBreakAfter) pushSpace()
  }

  const matches: Match[] = []
  // A skipped hyphen only makes a match longer than the query.
  const last = units.length - q.length
  let at = 0
  while (at <= last) {
    let k = 0
    let j = at
    while (k < q.length && j < units.length) {
      if (charsMatch(q[k], units[j], caseSensitive)) {
        k++
        j++
      } else if (soft[j] && j > at) j++
      else break
    }
    if (k < q.length) {
      at++
      continue
    }
    // The trimmed query starts and ends with a non-space character, so both
    // ends of the match map back to real characters.
    const start = source[at]
    const end = ends[j - 1]
    matches.push({ page, start, end, rects: lineRects(chars, start, end) })
    at = j
  }
  return matches
}
