// The print choices an app remembers in its settings, and their validator
// (moved out of src/shared/settings-schema.ts, which re-exports them and
// uses validatePrint for its `print` field).
import { bool, oneOf } from '@kadran/settings/core/schema'
import type { PrintParts } from '@kadran/pdf-engine/core/limits'
import { isRecord } from '@kadran/base/core/util'
import type { PagesPerSheet, PrintOrientation, PrintScale } from './printSheets'

/**
 * The print choices remembered for the next job. The number of copies, the
 * page range and odd/even pages are never remembered (no 50 copies by mistake).
 */
export interface PrintSettings {
  /** null: the Windows default printer. At most MAX_PRINTER_NAME characters. */
  printer: string | null
  /** The paper's PaperSize.RawKind; 9 is A4. */
  paper: number
  orientation: PrintOrientation
  scale: PrintScale
  perSheet: PagesPerSheet
  booklet: boolean
  duplex: 'simplex' | 'long' | 'short'
  color: boolean
  parts: PrintParts
}

/** The longest printer name kept, in characters (Windows allows fewer). */
export const MAX_PRINTER_NAME = 260
export const MIN_PRINT_PERCENT = 10
export const MAX_PRINT_PERCENT = 400

/** What the print choices start with (and fall back to, field by field). */
export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  printer: null,
  paper: 9,
  orientation: 'auto',
  scale: { mode: 'fit' },
  perSheet: 1,
  booklet: false,
  duplex: 'simplex',
  color: true,
  parts: 'all'
}

const ORIENTATIONS: readonly PrintOrientation[] = ['auto', 'portrait', 'landscape']
const PAGES_PER_SHEET: readonly PagesPerSheet[] = [1, 2, 4, 6, 9, 16]
const DUPLEX: readonly PrintSettings['duplex'][] = ['simplex', 'long', 'short']
const PARTS: readonly PrintParts[] = ['all', 'document', 'forms']

/** C0 and C1 control characters. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/

/** A printer name of 1..MAX_PRINTER_NAME characters without control characters; null otherwise. */
function validatePrinter(x: unknown): string | null {
  return typeof x === 'string' && x.length >= 1 && x.length <= MAX_PRINTER_NAME && !CONTROL.test(x) ? x : null
}

function validatePrintScale(x: unknown): PrintScale {
  if (isRecord(x)) {
    if (x.mode === 'actual') return { mode: 'actual' }
    if (x.mode === 'custom' && typeof x.percent === 'number' && Number.isFinite(x.percent)) {
      return { mode: 'custom', percent: Math.min(MAX_PRINT_PERCENT, Math.max(MIN_PRINT_PERCENT, x.percent)) }
    }
  }
  return { mode: 'fit' }
}

/**
 * Builds complete, fresh print settings from untrusted input: unknown
 * fields are dropped and invalid fields fall back to their defaults.
 */
export function validatePrint(x: unknown): PrintSettings {
  const input = isRecord(x) ? x : {}
  const d = DEFAULT_PRINT_SETTINGS
  const paper = input.paper
  return {
    printer: validatePrinter(input.printer),
    paper: Number.isInteger(paper) && (paper as number) >= 1 && (paper as number) <= 65535 ? (paper as number) : d.paper,
    orientation: oneOf(ORIENTATIONS, input.orientation, d.orientation),
    scale: validatePrintScale(input.scale),
    perSheet: oneOf(PAGES_PER_SHEET, input.perSheet, d.perSheet),
    booklet: bool(input.booklet, d.booklet),
    duplex: oneOf(DUPLEX, input.duplex, d.duplex),
    color: bool(input.color, d.color),
    parts: oneOf(PARTS, input.parts, d.parts)
  }
}
