// Page ranges as the user types them ("1-3, 5, 8-", 1-based) and the groups
// a split makes. Pure: no DOM. Groups hold 0-based page numbers, ascending.

/** One part of a range list: a page, a range, or a range to the last page ("8-"). */
const PART = /^(\d+)(?:\s*[-–]\s*(\d*))?$/

/**
 * The groups of pages `text` names, in the order written: `"1-3, 5, 8-"` with
 * 10 pages is `[[0,1,2],[4],[7,8,9]]`. Spaces go anywhere. Null for an
 * empty part, a reversed range, page 0, a page past `pageCount`, anything
 * that is not a page number, or a page named twice.
 */
export function parseRanges(text: string, pageCount: number): number[][] | null {
  const groups: number[][] = []
  const seen = new Set<number>()
  for (const raw of text.split(',')) {
    const match = PART.exec(raw.trim())
    if (!match) return null
    const from = Number(match[1])
    const to = match[2] === undefined ? from : match[2] === '' ? pageCount : Number(match[2])
    if (from < 1 || to < from || to > pageCount) return null
    const group: number[] = []
    for (let page = from - 1; page < to; page++) {
      if (seen.has(page)) return null
      seen.add(page)
      group.push(page)
    }
    groups.push(group)
  }
  return groups
}

/** Ascending 0-based pages as the user reads them: `[0,1,2,4]` is "1-3, 5". */
export function formatRanges(pages: number[]): string {
  const parts: string[] = []
  for (let i = 0; i < pages.length; i++) {
    let j = i
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++
    parts.push(j > i ? `${pages[i] + 1}-${pages[j] + 1}` : `${pages[i] + 1}`)
    i = j
  }
  return parts.join(', ')
}

/** How a split cuts the document: by page ranges, one file per page, or `size` pages per file. */
export type SplitMode = { kind: 'ranges'; text: string } | { kind: 'every' } | { kind: 'chunks'; size: number }

/** The groups of pages, one per new file; null when the ranges or the size do not work. */
export function splitGroups(mode: SplitMode, pageCount: number): number[][] | null {
  if (mode.kind === 'ranges') return parseRanges(mode.text, pageCount)
  const size = mode.kind === 'every' ? 1 : mode.size
  if (!Number.isSafeInteger(size) || size < 1 || pageCount < 1) return null
  const groups: number[][] = []
  for (let first = 0; first < pageCount; first += size) {
    groups.push(Array.from({ length: Math.min(size, pageCount - first) }, (_, k) => first + k))
  }
  return groups
}
