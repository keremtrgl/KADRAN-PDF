// What the print dialog's choices come to: the pages to print, the layout,
// the printer to start with. Pure: no DOM. Pages are 0-based.
import type { PrinterInfo } from '../../shared/ipc'
import { filterParity, MAX_PRINT_COPIES, parsePageRange, type Parity } from '../../shared/printPages'
import type { PagesPerSheet } from '../../shared/printSheets'
import type { PrintSettings } from '../../shared/settings-schema'

/** The dialog's choices; only `settings` is remembered for the next job. */
export interface PrintForm {
  settings: PrintSettings
  copies: number
  range: { kind: 'all' | 'current' | 'ranges'; text: string }
  parity: Parity
}

/**
 * The pages to print, in order; null when there is none: ranges that do not
 * read ("1-3, 7, 10-12", see parsePageRange), or odd/even leaving nothing.
 * Odd and even apply to all pages and to ranges, not to the current page.
 */
export function formPages(form: PrintForm, ctx: { pageCount: number; currentPage: number }): number[] | null {
  const { pageCount, currentPage } = ctx
  if (pageCount < 1) return null
  if (form.range.kind === 'current') {
    return currentPage >= 0 && currentPage < pageCount ? [currentPage] : null
  }
  const pages =
    form.range.kind === 'all'
      ? Array.from({ length: pageCount }, (_, page) => page)
      : parsePageRange(form.range.text, pageCount)
  if (!pages) return null
  const kept = filterParity(pages, form.parity)
  return kept.length > 0 ? kept : null
}

/** The ranges typed do not read; true only once something was typed. */
export function rangesWrong(form: PrintForm, pageCount: number): boolean {
  const { kind, text } = form.range
  return kind === 'ranges' && text.trim() !== '' && parsePageRange(text, pageCount) === null
}

/** How the pages go onto the sheets: so many per sheet, or a booklet. */
export type Layout = PagesPerSheet | 'booklet'

export function layoutOf(settings: PrintSettings): Layout {
  return settings.booklet ? 'booklet' : settings.perSheet
}

/**
 * A booklet lays out its pages itself. It is printed on both sides, turned
 * over the short edge, whatever `duplex` says (main does that): `duplex`
 * keeps the sides chosen before, which are remembered and come back when
 * the layout leaves the booklet.
 */
export function withLayout(settings: PrintSettings, layout: Layout): PrintSettings {
  if (layout === 'booklet') return { ...settings, booklet: true, perSheet: 1 }
  return { ...settings, booklet: false, perSheet: layout }
}

/**
 * What the Two-sided choice shows and whether it can be changed: one side
 * on a printer that cannot print both, the short edge for a booklet, else
 * the choice itself.
 */
export function duplexShown(
  settings: PrintSettings,
  canDuplex: boolean
): { value: PrintSettings['duplex']; locked: boolean } {
  if (!canDuplex) return { value: 'simplex', locked: true }
  if (settings.booklet) return { value: 'short', locked: true }
  return { value: settings.duplex, locked: false }
}

/** The remembered printer while it is there; else the Windows default, else the first one; null without printers. */
export function choosePrinter(printers: readonly PrinterInfo[], remembered: string | null): string | null {
  const found =
    printers.find((printer) => printer.name === remembered) ?? printers.find((printer) => printer.isDefault) ?? printers[0]
  return found?.name ?? null
}

export function copiesValid(copies: number): boolean {
  return Number.isInteger(copies) && copies >= 1 && copies <= MAX_PRINT_COPIES
}
