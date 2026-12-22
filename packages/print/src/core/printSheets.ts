// Which page goes where on which sheet of paper. The preview and the print
// itself both use this plan. Pure: no DOM, no Node, no Electron.
// Page indices are 0-based; every length is in PDF points.
import type { PrintPageSize } from './printPages'

/** `percent` is within 10..400. */
export type PrintScale = { mode: 'fit' } | { mode: 'actual' } | { mode: 'custom'; percent: number }
export type PagesPerSheet = 1 | 2 | 4 | 6 | 9 | 16
export type PrintOrientation = 'auto' | 'portrait' | 'landscape'

export interface Margins {
  left: number
  top: number
  right: number
  bottom: number
}

export interface SheetSpec {
  /** The paper, upright. */
  paper: PrintPageSize
  /** The edges the printer cannot print on, for the upright paper. */
  margins: Margins
  orientation: PrintOrientation
  /** For one page per sheet only; several pages always fit their cells. */
  scale: PrintScale
  perSheet: PagesPerSheet
  /** Wins over `orientation`, `scale` and `perSheet`. */
  booklet: boolean
}

/** A page on a sheet; `rect` is measured from the sheet's top left corner. */
export interface Placement {
  page: number
  rect: { x: number; y: number; width: number; height: number }
}

/** One side of paper; `width` and `height` are as it is turned. */
export interface Sheet {
  landscape: boolean
  width: number
  height: number
  placements: Placement[]
}

type Rect = Placement['rect']

/** The space between the pages that share a sheet. */
const GAP = 9

/** Columns and rows on an upright sheet; a turned one has them swapped. */
const GRIDS: Record<PagesPerSheet, { columns: number; rows: number }> = {
  1: { columns: 1, rows: 1 },
  2: { columns: 1, rows: 2 },
  4: { columns: 2, rows: 2 },
  6: { columns: 2, rows: 3 },
  9: { columns: 3, rows: 3 },
  16: { columns: 4, rows: 4 }
}

function blankSheet({ paper }: SheetSpec, landscape: boolean): Sheet {
  return {
    landscape,
    width: landscape ? paper.height : paper.width,
    height: landscape ? paper.width : paper.height,
    placements: []
  }
}

/**
 * The part of the sheet that can be printed on. A driver turns a landscape
 * sheet by 90 or by 270 degrees and does not say which, so each side of such
 * a sheet keeps the larger of the two margins it may get. The print preview
 * draws its edge.
 */
export function printableArea(sheet: Sheet, { margins }: Pick<SheetSpec, 'margins'>): Rect {
  const alongTop = Math.max(margins.left, margins.right)
  const alongSide = Math.max(margins.top, margins.bottom)
  const { left, top, right, bottom } = sheet.landscape
    ? { left: alongSide, top: alongTop, right: alongSide, bottom: alongTop }
    : margins
  return { x: left, y: top, width: sheet.width - left - right, height: sheet.height - top - bottom }
}

/** The cells of a grid over `area`, row by row. */
function cells(area: Rect, columns: number, rows: number): Rect[] {
  const width = (area.width - GAP * (columns - 1)) / columns
  const height = (area.height - GAP * (rows - 1)) / rows
  return Array.from({ length: columns * rows }, (_, i) => ({
    x: area.x + (i % columns) * (width + GAP),
    y: area.y + Math.floor(i / columns) * (height + GAP),
    width,
    height
  }))
}

/**
 * Puts a page in the middle of `box`, at `scale` or as large as fits. A page
 * without a size, or one there is no room for, is left out.
 */
function place(sheet: Sheet, page: number, size: PrintPageSize | undefined, box: Rect, scale?: number): void {
  if (!size) return
  const factor = scale ?? Math.min(box.width / size.width, box.height / size.height)
  const width = size.width * factor
  const height = size.height * factor
  if (!(size.width > 0 && size.height > 0 && width > 0 && height > 0)) return
  const x = box.x + (box.width - width) / 2
  const y = box.y + (box.height - height) / 2
  sheet.placements.push({ page, rect: { x, y, width, height } })
}

/** Whether the sheet that begins with a page of this size is turned. */
function isLandscape(first: PrintPageSize | undefined, { orientation, perSheet }: SheetSpec): boolean {
  if (orientation !== 'auto') return orientation === 'landscape'
  const wide = first !== undefined && first.width > first.height
  return perSheet === 2 || perSheet === 6 ? !wide : wide
}

/**
 * A booklet's sides in printing order: fold the stack in the middle and the
 * pages are in order. The pages are filled up with blank ones to a multiple
 * of four; the backs are for paper turned over its short edge.
 */
function planBooklet(pages: number[], sizes: PrintPageSize[], spec: SheetSpec): Sheet[] {
  const count = Math.ceil(pages.length / 4) * 4
  const side = (...numbers: [number, number]): Sheet => {
    const sheet = blankSheet(spec, true)
    const halves = cells(printableArea(sheet, spec), 2, 1)
    numbers.forEach((number, i) => {
      if (number <= pages.length) place(sheet, pages[number - 1], sizes[pages[number - 1]], halves[i])
    })
    return sheet
  }
  const sheets: Sheet[] = []
  for (let i = 0; i < count / 4; i++) {
    sheets.push(side(count - 2 * i, 2 * i + 1), side(2 * i + 2, count - 2 * i - 1))
  }
  return sheets
}

/**
 * The sheets to print `pages` on, one for each side of paper. `sizes[i]` is
 * the size of the page with index `i` in the document.
 */
export function planSheets(pages: number[], sizes: PrintPageSize[], spec: SheetSpec): Sheet[] {
  if (spec.booklet) return planBooklet(pages, sizes, spec)
  const { perSheet, scale } = spec
  const sheets: Sheet[] = []
  for (let from = 0; from < pages.length; from += perSheet) {
    const sheet = blankSheet(spec, isLandscape(sizes[pages[from]], spec))
    if (perSheet === 1 && scale.mode !== 'fit') {
      const paper = { x: 0, y: 0, width: sheet.width, height: sheet.height }
      place(sheet, pages[from], sizes[pages[from]], paper, scale.mode === 'custom' ? scale.percent / 100 : 1)
    } else {
      const { columns, rows } = GRIDS[perSheet]
      const area = printableArea(sheet, spec)
      const grid = sheet.landscape ? cells(area, rows, columns) : cells(area, columns, rows)
      pages.slice(from, from + perSheet).forEach((page, i) => place(sheet, page, sizes[page], grid[i]))
    }
    sheets.push(sheet)
  }
  return sheets
}

/**
 * Leaves the copies to the driver when it can make that many; otherwise the
 * sheets themselves are repeated, copy after copy. On both sides of the paper
 * (`duplex`) a blank sheet then follows every copy with an odd number of
 * sheets but the last, so that no copy begins on the back of another.
 */
export function expandCopies(
  sheets: Sheet[],
  copies: number,
  maxCopies: number,
  duplex: boolean
): { sheets: Sheet[]; driverCopies: number } {
  if (copies <= maxCopies) return { sheets, driverCopies: copies }
  const between: Sheet[] =
    duplex && sheets.length % 2 === 1 ? [{ ...sheets[sheets.length - 1], placements: [] }] : []
  const repeated = Array.from({ length: copies }, (_, i) => (i === 0 ? sheets : [...between, ...sheets])).flat()
  return { sheets: repeated, driverCopies: 1 }
}
