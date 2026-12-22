// The PDF engine's limits and the small types it shares with the main
// process. Pure values, free of DOM and Node imports: the main process, the
// page and the engine worker all read them (the app's ipc.ts, printPages.ts
// and settings-schema.ts re-export them).

/** A source PDF for `insert-pdf`: the SHA-256 of its bytes, 64 lowercase hex digits (the main process computes it). */
export type SourceId = string

/** How many sources a document (and so its recovery log) holds at most; also how many PDFs one pick reads. */
export const MAX_SOURCES = 20

/**
 * The Windows fonts overlay text that Helvetica cannot draw is stamped
 * with, in their order of preference (see `chooseOverlayFont`): the only
 * files `fontsRead` reads.
 */
export const OVERLAY_FONT_IDS = ['arial', 'yahei', 'yugothic', 'malgun'] as const
export type OverlayFontId = (typeof OVERLAY_FONT_IDS)[number]

export const isOverlayFontId = (x: unknown): x is OverlayFontId => (OVERLAY_FONT_IDS as readonly unknown[]).includes(x)

/** The largest file an export writes (a notes list, a new file from the page tools, a page image); shared by main and the engine. */
export const MAX_EXPORT_BYTES = 200 * 1024 ** 2

/**
 * The most pixels an image may claim to be turned into a PDF page: a tiny
 * file can claim a huge size, and decoding it would run the engine's WASM
 * memory (2 GiB at most, never given back) out.
 */
export const MAX_IMAGE_PIXELS = 100_000_000

/**
 * The longest side, in pixels, a page is drawn with for printing. A4 at
 * 300 dpi is 2480 x 3508; an A0 poster would be 9933 x 14043 (530 MB as a
 * bitmap), so such pages are drawn at a lower resolution instead.
 */
export const MAX_PRINT_SIDE = 8000

/** What is printed: `all` = pages, notes and form fields; `document` = pages and form fields; `forms` = form fields only. */
export type PrintParts = 'all' | 'document' | 'forms'
