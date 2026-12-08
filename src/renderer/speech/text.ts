// What read aloud says: a page's text as sentences, each with the run of the
// page's characters it was read from, so the sentence being spoken can be
// marked on the page. Pure: no DOM, no React.
import { charsToQuads } from '../annot/markup'
import type { PageChar } from '../engine/types'

/** A sentence of page `page`: `text` is read from the characters `chars[start, end)`. */
export interface Sentence {
  page: number
  start: number
  end: number
  text: string
}

/** The longest sentence spoken at once; a longer one is cut at its last space before this. */
export const MAX_SENTENCE_CHARS = 400

const isBlank = (c: PageChar): boolean => c.c.trim() === ''
const HYPHEN = '-'
const LOWER = /^\p{Ll}/u

/**
 * The page's text with its lines joined by a space, and the index in `chars`
 * of the character every UTF-16 unit of it comes from. A line that ends in a
 * hyphen before a line that starts with a lower-case letter is joined
 * without the hyphen and without a space ("Türk-" + "çe" is "Türkçe").
 */
function joinLines(chars: PageChar[]): { text: string; from: number[] } {
  let text = ''
  const from: number[] = []
  const put = (s: string, index: number): void => {
    text += s
    for (let k = 0; k < s.length; k++) from.push(index)
  }
  // Every line as the run of its characters without blanks at either end.
  const lines: [number, number][] = []
  let start = 0
  for (let i = 0; i < chars.length; i++) {
    if (!chars[i].lineBreakAfter && i < chars.length - 1) continue
    let lo = start
    let hi = i + 1
    while (lo < hi && isBlank(chars[lo])) lo++
    while (hi > lo && isBlank(chars[hi - 1])) hi--
    if (lo < hi) lines.push([lo, hi])
    start = i + 1
  }
  lines.forEach(([lo, hi], n) => {
    const next = lines[n + 1]
    const hyphenated = next !== undefined && chars[hi - 1].c === HYPHEN && hi - 1 > lo && LOWER.test(chars[next[0]].c)
    const last = hyphenated ? hi - 1 : hi
    for (let i = lo; i < last; i++) put(chars[i].c, i)
    // The joining space stands for the line's last character.
    if (next !== undefined && !hyphenated) put(' ', hi - 1)
  })
  return { text, from }
}

function segmenter(lang: string): Intl.Segmenter {
  try {
    return new Intl.Segmenter(lang.replace(/_/g, '-'), { granularity: 'sentence' })
  } catch {
    // A tag Intl does not take: the default rules split sentences well enough.
    return new Intl.Segmenter(undefined, { granularity: 'sentence' })
  }
}

/** `[a, b)` of `text` without white space at either end; empty (a >= b) when it is all white space. */
function trimmed(text: string, a: number, b: number): [number, number] {
  while (a < b && /\s/.test(text[a])) a++
  while (b > a && /\s/.test(text[b - 1])) b--
  return [a, b]
}

/** `[a, b)` of `text` cut into pieces of at most MAX_SENTENCE_CHARS, at the last space that fits. */
function pieces(text: string, a: number, b: number): [number, number][] {
  const out: [number, number][] = []
  ;[a, b] = trimmed(text, a, b)
  while (b - a > MAX_SENTENCE_CHARS) {
    let cut = text.lastIndexOf(' ', a + MAX_SENTENCE_CHARS)
    if (cut <= a) {
      // No space to cut at: cut where it must be, not inside a surrogate pair.
      cut = a + MAX_SENTENCE_CHARS
      if (/[\uD800-\uDBFF]/.test(text[cut - 1])) cut--
    }
    const [x, y] = trimmed(text, a, cut)
    if (x < y) out.push([x, y])
    ;[a, b] = trimmed(text, cut, b)
  }
  if (a < b) out.push([a, b])
  return out
}

/**
 * The sentences of a page, in reading order, split by `Intl.Segmenter` for
 * `lang`. No sentence goes past the page or is longer than
 * MAX_SENTENCE_CHARS. A page without text has none.
 */
export function pageSentences(chars: PageChar[], page: number, lang: string): Sentence[] {
  const { text, from } = joinLines(chars)
  const sentences: Sentence[] = []
  for (const { index, segment } of segmenter(lang).segment(text)) {
    for (const [a, b] of pieces(text, index, index + segment.length)) {
      sentences.push({ page, start: from[a], end: from[b - 1] + 1, text: text.slice(a, b).replace(/\s+/g, ' ') })
    }
  }
  return sentences
}

/** One [x0, y0, x1, y1] box per line the sentence touches, top line first, in page space. */
export function sentenceRects(chars: PageChar[], s: Sentence): [number, number, number, number][] {
  return charsToQuads(chars, s.start, s.end).map((q) => [
    Math.min(q[0], q[2], q[4], q[6]),
    Math.min(q[1], q[3], q[5], q[7]),
    Math.max(q[0], q[2], q[4], q[6]),
    Math.max(q[1], q[3], q[5], q[7])
  ])
}
