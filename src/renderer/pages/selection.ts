// The page organizer's selection of pages (the thumbnails sidebar) and its
// drag and drop: which pages a click selects, where a drop goes, the move it
// makes, and where the selected pages are after the layout changed. Pure.
// Page numbers are 0-based.

export interface PageSelection {
  /** Ascending, no repeats. */
  pages: number[]
  /** Where a Shift+click selects from: the page last clicked without Shift. */
  anchor: number | null
}

export const NO_PAGES_SELECTED: PageSelection = { pages: [], anchor: null }

const ascending = (pages: Iterable<number>): number[] => [...new Set(pages)].sort((a, b) => a - b)

const run = (from: number, to: number): number[] => {
  const [lo, hi] = from <= to ? [from, to] : [to, from]
  return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k)
}

/**
 * The selection after a click on `page`: alone, it selects that page; Ctrl
 * adds or takes away that page; Shift selects the run from the anchor to it
 * (Ctrl+Shift adds the run). Shift keeps the anchor, the others move it to `page`.
 */
export function select(sel: PageSelection, page: number, mods: { ctrl: boolean; shift: boolean }): PageSelection {
  if (mods.shift) {
    const anchor = sel.anchor ?? page
    const pages = run(anchor, page)
    return { pages: ascending(mods.ctrl ? [...sel.pages, ...pages] : pages), anchor }
  }
  if (mods.ctrl) {
    const pages = sel.pages.includes(page) ? sel.pages.filter((p) => p !== page) : [...sel.pages, page]
    return { pages: ascending(pages), anchor: page }
  }
  return { pages: [page], anchor: page }
}

/**
 * What the page tools act on (the organizer's and the tools panel's): the
 * selected pages that exist, or else the current page; none when neither does.
 */
export function pageTargets(selected: number[], currentPage: number, count: number): number[] {
  const pages = selected.filter((p) => p < count)
  return pages.length > 0 ? pages : currentPage < count ? [currentPage] : []
}

/**
 * Where a blank page goes for the tools (`before` or after the pages they
 * act on), and the page it is as large as: the selected page next to it when
 * pages are selected, the last page otherwise.
 */
export function blankPlace(targets: number[], selected: boolean, count: number, before = false): { at: number; like: number } {
  const page = before ? Math.min(...targets) : Math.max(...targets)
  return { at: before ? page : page + 1, like: selected ? page : count - 1 }
}

/**
 * The gap a drop at `pointerY` goes into: 0 before the first page, `n` after
 * the last; the nearer of the two gaps around the page under the pointer.
 * `rects` are top to bottom, in the same coordinates as `pointerY`.
 */
export function dropTarget(pointerY: number, rects: { top: number; height: number }[]): number {
  const index = rects.findIndex((r) => pointerY < r.top + r.height / 2)
  return index === -1 ? rects.length : index
}

/**
 * The `move-pages` op that dropping `sel` into gap `drop` (see `dropTarget`)
 * stands for, or null when it would move nothing: no pages, a drop between
 * two of the selected pages (onto the selection itself), or one that leaves
 * the order as it is. A scattered selection dropped elsewhere is gathered there.
 */
export function moveOp(sel: number[], drop: number): { pages: number[]; to: number } | null {
  const pages = ascending(sel)
  if (pages.length === 0) return null
  const chosen = new Set(pages)
  if (chosen.has(drop - 1) && chosen.has(drop)) return null
  const to = drop - pages.filter((p) => p < drop).length
  // In place already: a run that starts where it would go.
  const inPlace = pages.every((p, k) => p === to + k)
  return inPlace ? null : { pages, to }
}

/**
 * The selection after the layout changed from `before` to `origins` (for
 * every page, its index in the base document; null for an inserted page):
 * each selected page is found again by its origin, and a page that went is
 * no longer selected. Inserted pages are told apart only by their order,
 * so they stay selected only while the number of them is the same.
 */
export function afterLayout(
  sel: PageSelection,
  origins: (number | null)[],
  before: (number | null)[]
): PageSelection {
  const inserted = (list: (number | null)[]): number[] =>
    list.flatMap((origin, page) => (origin === null ? [page] : []))
  const newBefore = inserted(before)
  const newAfter = inserted(origins)
  const where = (page: number): number | null => {
    const origin = before[page]
    if (origin === undefined) return null
    if (origin !== null) {
      const index = origins.indexOf(origin)
      return index === -1 ? null : index
    }
    if (newBefore.length !== newAfter.length) return null
    return newAfter[newBefore.indexOf(page)] ?? null
  }
  const pages = ascending(sel.pages.map(where).filter((p): p is number => p !== null))
  const anchor = sel.anchor === null ? null : where(sel.anchor)
  return { pages, anchor: anchor ?? pages[0] ?? null }
}
