// Pure helpers for printing, shared by the main process, the hidden print
// window and (Plan 5) the print dialog. No DOM, no Node, no Electron.
// Page indices are 0-based; page numbers typed by the user are 1-based.
import type { DirectPrint, PrintJob } from './types'
import { validatePrint } from './settings'
import { MAX_PRINT_SIDE } from '@kadran/pdf-engine/core/limits'

/**
 * Reads a page selection such as "1-3, 7, 10-12" and returns the pages as
 * 0-based indices, each once, in ascending order. A range may be written
 * backwards ("3-1"), with a hyphen or an en dash ("1–3", as the page dialogs
 * take it). Spaces are allowed anywhere around numbers, dashes and
 * commas, and a comma with nothing next to it is ignored ("1-3,").
 *
 * Returns null for anything else: no page at all, a page outside
 * 1..pageCount, an open range ("5-", "-5") or any other character.
 */
export function parsePageRange(input: string, pageCount: number): number[] | null {
  if (!Number.isInteger(pageCount) || pageCount < 1) return null
  const pages = new Set<number>()
  for (const part of input.split(',')) {
    const token = part.trim()
    if (token === '') continue
    const match = /^(\d+)(?:\s*[-\u2013]\s*(\d+))?$/.exec(token)
    if (!match) return null
    const first = Number(match[1])
    const second = match[2] === undefined ? first : Number(match[2])
    const from = Math.min(first, second)
    const to = Math.max(first, second)
    if (from < 1 || to > pageCount) return null
    for (let page = from; page <= to; page++) pages.add(page - 1)
  }
  if (pages.size === 0) return null
  return [...pages].sort((a, b) => a - b)
}

export type Parity = 'all' | 'odd' | 'even'

/** The pages with an odd or an even number; page index 0 is number 1, odd. */
export function filterParity(pages: number[], parity: Parity): number[] {
  if (parity === 'all') return [...pages]
  const remainder = parity === 'odd' ? 0 : 1
  return pages.filter((page) => page % 2 === remainder)
}

export const MIN_PRINT_DPI = 72
export const MAX_PRINT_DPI = 1200
/** More pages than any document has; keeps a forged job from being huge. */
export const MAX_JOB_PAGES = 100_000
/** The most copies of one job. */
export const MAX_PRINT_COPIES = 99
/** A longer job name is not a file name. */
const MAX_TITLE = 1024
const JOB_KEYS = new Set(['path', 'password', 'pages', 'dpi', 'bytes', 'stamp', 'direct'])
const DIRECT_KEYS = new Set(['settings', 'copies', 'title'])

function isPlainRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

/** The stamp of a job, rebuilt from its checked fields; null when it is not one. */
function parseStamp(raw: unknown): NonNullable<PrintJob['stamp']> | null {
  if (!isPlainRecord(raw)) return null
  const { size, mtimeMs, ino } = raw
  if (typeof size !== 'number' || !Number.isFinite(size) || typeof mtimeMs !== 'number' || !Number.isFinite(mtimeMs)) return null
  return typeof ino === 'string' ? { size, mtimeMs, ino } : null
}

/** The same plain data: the same keys, and values that are the same (NaN too). */
function sameData(a: unknown, b: unknown): boolean {
  if (!isPlainRecord(a) || !isPlainRecord(b)) return Object.is(a, b)
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && sameData(a[key], b[key]))
}

/**
 * The direct part of a job, or null when it is not exactly one: settings the
 * settings validator keeps as they are (a field it would change or drop
 * refuses the job), whole copies within 1..MAX_PRINT_COPIES, a title, and no
 * other field.
 */
function parseDirect(raw: unknown): DirectPrint | null {
  if (!isPlainRecord(raw) || Object.keys(raw).some((key) => !DIRECT_KEYS.has(key))) return null
  const { settings, copies, title } = raw
  if (typeof copies !== 'number' || !Number.isInteger(copies) || copies < 1 || copies > MAX_PRINT_COPIES) return null
  if (typeof title !== 'string' || title.length > MAX_TITLE) return null
  const clean = validatePrint(settings)
  if (!sameData(clean, settings)) return null
  return { settings: clean, copies, title }
}

/**
 * Checks a print job that came over IPC and returns a clean copy, or null
 * when it is not a job. The resolution is brought into
 * MIN_PRINT_DPI..MAX_PRINT_DPI. A job straight to the printer (`direct`)
 * must be exact (see parseDirect) and have no other field than a job's.
 * Whether the path may be read, how many bytes may come with it, whether
 * the pages exist and whether the printer was listed is for the caller to
 * check.
 */
export function parsePrintJob(raw: unknown): PrintJob | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const { path, password, pages, dpi, bytes, stamp, direct } = raw as Record<string, unknown>
  if (typeof path !== 'string' || path === '') return null
  if (password !== undefined && typeof password !== 'string') return null
  if (bytes !== undefined && !(bytes instanceof Uint8Array)) return null
  if (!Array.isArray(pages) || pages.length === 0 || pages.length > MAX_JOB_PAGES) return null
  if (!pages.every((p): p is number => Number.isSafeInteger(p) && p >= 0)) return null
  if (typeof dpi !== 'number' || !Number.isFinite(dpi)) return null
  const job: PrintJob = {
    path,
    pages: [...pages],
    dpi: Math.min(Math.max(dpi, MIN_PRINT_DPI), MAX_PRINT_DPI)
  }
  if (password !== undefined) job.password = password
  if (bytes !== undefined) job.bytes = bytes
  if (stamp !== undefined) {
    const clean = parseStamp(stamp)
    if (!clean) return null
    job.stamp = clean
  }
  if (direct !== undefined) {
    if (Object.keys(raw).some((key) => !JOB_KEYS.has(key))) return null
    const clean = parseDirect(direct)
    if (!clean) return null
    job.direct = clean
  }
  return job
}

/** A page size in PDF points, the page's own /Rotate applied. */
export interface PrintPageSize {
  width: number
  height: number
}

// The longest side a page is drawn with for printing moved to the shared pdf-engine package.
export { MAX_PRINT_SIDE }

/**
 * The scale to draw a page with for printing at `dpi` (1 is 72 dpi), lowered
 * for a page whose longer side would pass MAX_PRINT_SIDE pixels.
 */
export function printScale(size: PrintPageSize, dpi: number): { scale: number; capped: boolean } {
  const scale = dpi / 72
  const longest = Math.max(size.width, size.height)
  if (longest * scale <= MAX_PRINT_SIDE) return { scale, capped: false }
  return { scale: MAX_PRINT_SIDE / longest, capped: true }
}

/**
 * How many pixels may be in flight (drawn but not yet encoded) at a time:
 * four A4 pages at 300 dpi. Every pixel costs about 8 bytes meanwhile (the
 * bitmap and the canvas it is encoded from).
 */
export const PRINT_GROUP_PIXELS = 36_000_000

/**
 * Splits the pages into groups that are drawn together, so that the pixels
 * in flight stay within `budget`. `pixels[i]` is the size of page `i` when
 * drawn; the groups hold indices into it, in order. A page larger than the
 * budget is drawn alone.
 */
export function printGroups(pixels: number[], budget = PRINT_GROUP_PIXELS): number[][] {
  const groups: number[][] = []
  let group: number[] = []
  let used = 0
  pixels.forEach((size, i) => {
    if (group.length > 0 && used + size > budget) {
      groups.push(group)
      group = []
      used = 0
    }
    group.push(i)
    used += size
  })
  if (group.length > 0) groups.push(group)
  return groups
}

/** A length in points for CSS, without rounding noise. */
function pt(value: number): string {
  return `${Number(value.toFixed(3))}pt`
}

/**
 * The CSS that puts every page on a sheet of exactly its own size: one named
 * `@page` rule per distinct size, without margins, and a class that selects
 * it and gives the element that size. `classes[i]` is the class for
 * `sizes[i]`. Pages of different sizes or orientations in one document each
 * keep theirs this way.
 */
export function printLayout(sizes: PrintPageSize[]): { css: string; classes: string[] } {
  const names = new Map<string, string>()
  const rules: string[] = []
  const classes = sizes.map(({ width, height }) => {
    const key = `${pt(width)} ${pt(height)}`
    let name = names.get(key)
    if (name === undefined) {
      name = `size-${names.size}`
      names.set(key, name)
      rules.push(
        `@page ${name} { size: ${key}; margin: 0 }`,
        `.${name} { page: ${name}; width: ${pt(width)}; height: ${pt(height)} }`
      )
    }
    return name
  })
  return { css: rules.join('\n'), classes }
}

/**
 * Turns RGBA pixels grey in place (Rec. 601 luma), leaving alpha as it is:
 * a sheet printed in black and white holds no colour at all.
 */
export function greyPixels(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const grey = (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2] + 128) >> 8
    data[i] = grey
    data[i + 1] = grey
    data[i + 2] = grey
  }
}

/**
 * How many bytes of finished sheets are kept for the copies that repeat them
 * (see expandCopies); beyond it a sheet is drawn again.
 */
export const KEEP_SHEET_BYTES = 256 * 1024 * 1024

/**
 * Hands out the bytes of `items`, which are taken one after the other in
 * their order. An item that comes again (the copies of a job whose sheets
 * are repeated share the sheet objects) is made only once while the bytes
 * kept stay within `budget`, and its bytes are dropped after its last turn.
 */
export function sheetMaker<T extends object>(
  items: readonly T[],
  make: (item: T) => Promise<Uint8Array>,
  budget = KEEP_SHEET_BYTES
): (item: T) => Promise<Uint8Array> {
  const left = new Map<T, number>()
  for (const item of items) left.set(item, (left.get(item) ?? 0) + 1)
  const kept = new Map<T, Uint8Array>()
  let used = 0
  return async (item) => {
    const bytes = kept.get(item) ?? (await make(item))
    const remaining = (left.get(item) ?? 1) - 1
    left.set(item, remaining)
    if (remaining <= 0) {
      if (kept.delete(item)) used -= bytes.length
    } else if (!kept.has(item) && used + bytes.length <= budget) {
      kept.set(item, bytes)
      used += bytes.length
    }
    return bytes
  }
}
