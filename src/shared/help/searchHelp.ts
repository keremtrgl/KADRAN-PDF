// Search in the help pages: every word of the query must be on the page
// (its title or its text, with the interface's names and keys filled in).
// Letters are folded by Turkish rules and English ones at once, so "imza"
// finds "İmza" and "IŞIK" finds "ışık": I, ı, İ and i are one letter.
import { plainText, type HelpPage, type HelpResolver } from './helpDoc'

export interface HelpHit {
  id: string
  title: string
  /** The text around the first match (or the start of the page): one line. */
  snippet: string
}

/** How many characters of text the snippet shows on each side of the match. */
const AROUND = 40

/** Folds a text for matching, one character for one (so indexes stay those of the text). */
function fold(text: string): string {
  let out = ''
  for (const c of text) {
    if (c === 'I' || c === 'ı' || c === 'İ' || c === 'i') {
      out += 'i'
      continue
    }
    const lower = c.toLowerCase()
    out += lower.length === c.length ? lower : c
  }
  return out
}

function snippetAt(text: string, at: number, length: number): string {
  const start = Math.max(0, at - AROUND)
  const end = Math.min(text.length, at + length + AROUND)
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}

/** The pages that hold every word of the query: those with all of them in their title first, then in page order. */
export function searchHelp(pages: HelpPage[], query: string, resolve: HelpResolver): HelpHit[] {
  const words = fold(query).split(/\s+/).filter((word) => word !== '')
  if (words.length === 0) return []
  const titled: HelpHit[] = []
  const others: HelpHit[] = []
  for (const page of pages) {
    // One line: the snippet is shown as one.
    const text = plainText(page, resolve).replace(/\n/g, ' ')
    const foldedText = fold(text)
    const foldedTitle = fold(page.title)
    if (!words.every((word) => foldedTitle.includes(word) || foldedText.includes(word))) continue
    const at = words.map((word) => [foldedText.indexOf(word), word.length]).filter(([index]) => index >= 0)
    const first = at.sort((a, b) => a[0] - b[0])[0]
    const snippet = first ? snippetAt(text, first[0], first[1]) : snippetAt(text, 0, AROUND)
    const hit = { id: page.id, title: page.title, snippet }
    if (words.every((word) => foldedTitle.includes(word))) titled.push(hit)
    else others.push(hit)
  }
  return [...titled, ...others]
}
