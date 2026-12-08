// Which pages a conversion takes, and the resolutions they can be drawn at.
// Pure: no DOM. Page numbers are 0-based.
import { EXPORT_DPIS, fitsExport } from '../engine/ops'
import type { ExportDpi, PageSize } from '../engine/types'
import { parseRanges } from '../pages/ranges'

export type PagesChoice = { kind: 'all' } | { kind: 'current' } | { kind: 'selected' } | { kind: 'ranges'; text: string }

interface PagesContext {
  pageCount: number
  currentPage: number
  /** The organizer's selection. */
  selected: number[]
}

/**
 * The pages `choice` stands for, ascending and without repeats; null when it
 * stands for none (nothing selected, ranges that do not read).
 */
export function choosePages(choice: PagesChoice, ctx: PagesContext): number[] | null {
  const pages = wanted(choice, ctx).filter((page) => page < ctx.pageCount)
  return pages.length > 0 ? [...new Set(pages)].sort((a, b) => a - b) : null
}

function wanted(choice: PagesChoice, ctx: PagesContext): number[] {
  switch (choice.kind) {
    case 'all':
      return Array.from({ length: ctx.pageCount }, (_, page) => page)
    case 'current':
      return [ctx.currentPage]
    case 'selected':
      return ctx.selected
    case 'ranges':
      return parseRanges(choice.text, ctx.pageCount)?.flat() ?? []
  }
}

/** The largest resolution all of `pages` fit the pixel budget at (`fitsExport`); null when one does not even at the smallest. */
export function maxDpiFor(pages: number[], sizes: PageSize[]): ExportDpi | null {
  return EXPORT_DPIS.findLast((dpi) => tooLargePage(pages, sizes, dpi) === null) ?? null
}

/** The first of `pages` that does not fit the pixel budget at `dpi`; null when they all do. */
export function tooLargePage(pages: number[], sizes: PageSize[], dpi: number): number | null {
  return pages.find((page) => !fitsExport(sizes[page], dpi)) ?? null
}
