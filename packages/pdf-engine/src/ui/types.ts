// Shared PDF engine types. Used in Node (tests), the Web Worker and the
// renderer UI, so this file must stay free of DOM and Node imports.
// Page indices are 0-based everywhere.

import type { OverlayFontId, PrintParts, SourceId } from '../core/limits'

export type { PrintParts }

export type Rotation = 0 | 90 | 180 | 270

/** What `renderForPrint` accepts as `parts`. */
export const PRINT_PARTS: ReadonlySet<string> = new Set<PrintParts>(['all', 'document', 'forms'])

/** Page size in PDF points with the page's own /Rotate applied. */
export interface PageSize {
  width: number
  height: number
}

export interface DocInfo {
  pageCount: number
  pageSizes: PageSize[]
  title: string | null
  /** The document's language (/Root /Lang) as a BCP 47 tag of at most 35 characters, in Intl's form; null when it has none or not one. */
  lang: string | null
  /**
   * What the document's owner allows. `annotate` covers adding and changing
   * annotations; `form` is form filling, which annotating permission implies.
   * `pages` covers page ops (rotating, deleting, moving, inserting, overlays):
   * both assembling and changing the document must be allowed.
   * `accessibility`: text may be taken out for screen readers and read aloud.
   * `owner`: opened with the owner password, or nothing is restricted at all
   * (accessibility is not asked for that).
   */
  permissions: { print: boolean; copy: boolean; annotate: boolean; form: boolean; pages: boolean; accessibility: boolean; owner: boolean }
  /** True when the file is encrypted (it is saved again with the same password). */
  encrypted: boolean
  /** True when a signature field holds a signature (a full rewrite would break it). */
  signed: boolean
  /** True when MuPDF had to repair a damaged file to open it. */
  repaired: boolean
}

export type OpenFailure = 'password-required' | 'wrong-password' | 'corrupt'

export type OpenResult = { ok: true; info: DocInfo } | { ok: false; reason: OpenFailure }

export interface RenderedPage {
  width: number
  height: number
  /** Backed by a plain ArrayBuffer of its own, so it can go straight into an ImageData. */
  rgba: Uint8ClampedArray<ArrayBuffer>
}

/**
 * One character with its bounding box in PDF points, in page coordinates:
 * origin at the top-left corner of the page, y growing downwards, the page's
 * own /Rotate applied (the same space as `DocInfo.pageSizes`). The viewer's
 * view rotation is NOT applied; the viewer transforms these itself.
 */
export interface PageChar {
  c: string
  x0: number
  y0: number
  x1: number
  y1: number
  lineBreakAfter: boolean
  /**
   * Only on the first character of a line: the way the line's text runs, a
   * unit vector in page space from the left edge of that glyph to its right
   * edge as MuPDF reads it ([1, 0] for text that runs left to right, [0, 1]
   * for text that runs down the page).
   */
  dir?: [number, number]
}

export interface OutlineItem {
  title: string
  page: number | null
  children: OutlineItem[]
}

/** `rect` is [x0, y0, x1, y1] in the same coordinate space as `PageChar`. */
export interface LinkItem {
  rect: [number, number, number, number]
  page?: number
  uri?: string
}

export type Point = [number, number]
/** Corners: upper-left, upper-right, lower-left, lower-right (x, y each), page space. MuPDF's order. */
export type Quad = [number, number, number, number, number, number, number, number]
/** [x0, y0, x1, y1], page space. */
export type Box = [number, number, number, number]
/** Each 0..1. */
export type Rgb = [number, number, number]

/**
 * The object number of an annotation, as text ("25"); it survives undo and
 * redo. A rare annotation stored as a direct object gets "d<page>:<index>"
 * instead and is treated as locked.
 */
export type AnnotId = string

export type AnnotKind =
  | 'highlight'
  | 'underline'
  | 'strikeout'
  | 'squiggly'
  | 'note'
  | 'freetext'
  | 'ink'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'polygon'
  | 'stamp'
  | 'other'

/** One annotation of a page. Every geometry is in page space, like `PageChar`. */
export interface AnnotInfo {
  id: AnnotId
  page: number
  kind: AnnotKind
  /** MuPDF's type name ('Square', 'Caret', ...). */
  subtype: string
  bounds: Box
  /** Only for kinds that have a /Rect of their own (hasRect()). */
  rect: Box | null
  color: Rgb | null
  opacity: number
  borderWidth: number
  contents: string
  author: string
  /** ms since epoch, or null. */
  modified: number | null
  quads?: Quad[]
  ink?: Point[][]
  line?: [Point, Point]
  lineEnd?: 'none' | 'arrow'
  fontSize?: number
  /** Locked flag set, or a direct object this app cannot address: shown and exported, never changed. */
  locked: boolean
}

/**
 * One annotation as the notes export lists it (see `PdfCore.noteItems`).
 * `page` is 0-based; `modified` is ms since epoch, or null.
 */
export interface NoteItem {
  page: number
  kind: AnnotKind
  author: string
  modified: number | null
  contents: string
  /** For text markup: the text under its quads ('' otherwise, and when the document forbids copying). */
  markedText: string
  /** A reply (/IRT) to the item before it (or to that item's parent); listed right after its parent. */
  reply: boolean
}

/**
 * Like `AnnotId`: the widget's object number as text, or "d<page>:<index>" for
 * a direct object, which is then reported read-only.
 */
export type WidgetId = string

export type FieldKind = 'text' | 'checkbox' | 'radio' | 'combo' | 'list' | 'other'

/** One form field widget of a page; `bounds` is in page space. */
export interface WidgetInfo {
  id: WidgetId
  page: number
  /** The field's full name; the kids of a radio group share it. */
  name: string
  kind: FieldKind
  bounds: Box
  /** The field's value; for a combo box or list, the export value of the choice (see `exportValues`). */
  value: string
  /** What a combo box or list shows for each option. */
  options: string[]
  /**
   * The value each option of `options` writes (/Opt pairs): `value` and a
   * choice sent are among these. The same as `options` when the field
   * pairs none; absent for other kinds.
   */
  exportValues?: string[]
  /** A list that takes several choices; `selected` holds them. */
  multiSelect?: boolean
  /** Every chosen export value of a multi-select list; absent for other fields. */
  selected?: string[]
  readOnly: boolean
  multiline: boolean
  maxLen: number
  /** A check box or radio button that is on (its appearance state is not Off); false for every other kind. */
  checked: boolean
}

/**
 * The language a free text or text field value is drawn in, when the edit
 * says so: 'zh-Hans' when it was typed in a Chinese interface, which makes
 * text of Han characters only Chinese rather than Japanese (see
 * `chineseText` in ops.ts). Kept in the edit, so that a replay draws it the
 * same in any interface language.
 */
export type TextLang = 'zh-Hans'

/** What a new annotation is made of. Geometry in page space, colours 0..1. */
export type AnnotSpec =
  | { kind: 'highlight' | 'underline' | 'strikeout'; quads: Quad[]; color: Rgb }
  | { kind: 'note'; at: Point; color: Rgb; contents: string }
  | { kind: 'freetext'; rect: Box; contents: string; fontSize: number; color: Rgb; lang?: TextLang }
  | { kind: 'ink'; strokes: Point[][]; color: Rgb; width: number }
  | { kind: 'rect' | 'ellipse'; rect: Box; color: Rgb; width: number }
  | { kind: 'line' | 'arrow'; from: Point; to: Point; color: Rgb; width: number }
  | { kind: 'stamp'; rect: Box; image: Uint8Array /* PNG or JPEG */ }

/** Changes to an existing annotation; only the fields given change. */
export interface AnnotPatch {
  color?: Rgb
  width?: number
  contents?: string
  /** The language of `contents` (see TextLang); only with it. */
  lang?: TextLang
  fontSize?: number
  line?: [Point, Point]
}

/**
 * A choice's `value` is an export value (a label is taken too and written
 * as its export value). `values`, for a multi-select list only, are all
 * the chosen export values; `value` is then the first of them or ''.
 */
export type FieldValue = { kind: 'text'; text: string; lang?: TextLang } | { kind: 'toggle' } | { kind: 'choice'; value: string; values?: string[] }

/**
 * One change to the document, as the UI sends it to the engine. Serializable,
 * so the same list can be replayed onto a fresh copy of the document. `at` is
 * ms since epoch; PDF dates keep whole seconds only.
 */
export type EditOp =
  | AnnotOp
  | PageOp
  /** Several annotation ops as one undo step; not nested, no page ops. */
  | { type: 'batch'; ops: AnnotOp[] }

/** The ops on annotations and form fields; the only ones a batch may carry. */
export type AnnotOp =
  | { type: 'create'; page: number; spec: AnnotSpec; author: string; at: number }
  | { type: 'update'; page: number; id: AnnotId; patch: AnnotPatch; at: number }
  | { type: 'move'; page: number; id: AnnotId; dx: number; dy: number; at: number }
  | { type: 'resize'; page: number; id: AnnotId; rect: Box; at: number }
  | { type: 'delete'; targets: { page: number; id: AnnotId }[] }
  | { type: 'field'; page: number; id: WidgetId; value: FieldValue }

/** A source PDF for `insert-pdf`: the SHA-256 of its bytes, 64 lowercase hex digits (shared with the main process). */
export type { SourceId }

/**
 * What registering a source did: its page count, or why it was refused
 * (`encrypted`: it has a password or other encryption; `corrupt`: MuPDF
 * cannot open it or it has no pages; `too-many`/`too-large`: the document
 * holds as many sources, or as many source bytes, as it may).
 */
export type AddSourceResult = { ok: true; pageCount: number } | { ok: false; reason: 'encrypted' | 'corrupt' | 'too-many' | 'too-large' }

/**
 * The passwords and permissions a new file is encrypted with (AES-256).
 * Each password is 1..64 characters, without a comma or a control
 * character, and the two differ (`canonicalProtect`, ops.ts). `allow.pages`
 * covers assembling and changing the document.
 */
export interface ProtectSpec {
  user: string
  owner: string
  allow: { print: boolean; copy: boolean; annotate: boolean; form: boolean; pages: boolean }
}

/** How hard `compress` works on the images: `low` leaves them alone. */
export type CompressLevel = 'low' | 'medium' | 'high'

/** One part of a merge: an open document as it is now, or the bytes of a file. `title` heads its outline item. */
export type MergePart = { title: string; docId: string } | { title: string; bytes: Uint8Array }

/** Clockwise, added to the page's existing /Rotate. */
export type PageTurn = 90 | 180 | 270

export type OverlayPosition = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'

/**
 * Text drawn onto pages. Texts hold only what `isOverlayText` (ops.ts) allows, in NFC. In page numbers and
 * header/footer parts, `{n}` stands for `start + k` (`k`: the place among the
 * op's pages) and `{total}` for `start + pages.length - 1`; `date` is the
 * text for `{date}`, formatted when the op was made.
 */
export type Overlay =
  | { kind: 'watermark'; text: string; size: number; opacity: number; angle: number; color: Rgb }
  | { kind: 'page-numbers'; format: 'n' | 'n-of-total'; position: OverlayPosition; start: number; size: number; color: Rgb }
  | {
      kind: 'header-footer'
      place: 'header' | 'footer'
      left: string
      center: string
      right: string
      size: number
      color: Rgb
      start: number
      date: string
    }

/**
 * Ops on the page tree and page content. Page numbers refer to the document
 * as it is just before the op; `pages` lists are strictly ascending.
 */
export type PageOp =
  | { type: 'rotate-pages'; pages: number[]; by: PageTurn }
  | { type: 'delete-pages'; pages: number[] }
  /**
   * `pages` are taken out and put back, in the same order, at `to` in the
   * remaining list (so `to` is where the first moved page ends up);
   * 0 <= to <= pageCount - pages.length.
   */
  | { type: 'move-pages'; pages: number[]; to: number }
  | { type: 'insert-blank'; at: number; size: PageSize }
  /** `pages`: pages of the source, inserted in this order at `at`. */
  | { type: 'insert-pdf'; at: number; source: SourceId; pages: number[] }
  /**
   * `font`: the Windows font the texts are stamped with (its bytes
   * registered with `PdfCore.addFont`), there exactly when Helvetica cannot
   * draw them (see `isHelveticaText`); without it, built-in Helvetica.
   */
  | { type: 'overlay'; pages: number[]; overlay: Overlay; font?: OverlayFontId }

/** Every page op type, exactly: the compiler refuses a missing or an unknown one. */
const PAGE_OP_TYPE_KEYS = {
  'rotate-pages': true,
  'delete-pages': true,
  'move-pages': true,
  'insert-blank': true,
  'insert-pdf': true,
  overlay: true
} satisfies Record<PageOp['type'], true>

export const PAGE_OP_TYPES: ReadonlySet<PageOp['type']> = new Set(Object.keys(PAGE_OP_TYPE_KEYS) as PageOp['type'][])

export interface EditState {
  canUndo: boolean
  canRedo: boolean
  /** Changed since the document was opened (or last rebased); undoing back to that point makes it clean again. */
  dirty: boolean
  /**
   * How long the document's history (`HistoryAction`s) is now: a log that
   * records the same actions has this many entries.
   */
  revision: number
  /** A step in effect changed the page tree (delete, move, insert): the next save is a full rewrite. */
  rewrite: boolean
}

/**
 * `pages`: the pages that look different now, ascending, no repeats. `created`: ids of new annotations.
 * After a step that changed the page count or sizes, or put an overlay on
 * pages (an apply, undo or redo of one): `info`, the document as it is now,
 * and `origins`, for every current page its index in the base document (null
 * for a new page). `actions`: after a replay whose ids came out as others
 * than recorded, the same actions with the ids of now (`PdfCore.replayResult`).
 */
export interface EditResult {
  pages: number[]
  created: AnnotId[]
  state: EditState
  info?: DocInfo
  origins?: (number | null)[]
  actions?: HistoryAction[]
}

/**
 * One entry of a document's edit history; replaying the whole list rebuilds
 * the document. An op carries the ids it created, which a replay checks. An
 * op that failed after it had begun (`failed`) is kept too: it may have used
 * up object numbers, so a replay runs it again and expects it to fail again.
 */
export type HistoryAction =
  | { kind: 'op'; op: EditOp; created: AnnotId[]; failed?: true }
  | { kind: 'undo' }
  | { kind: 'redo' }

/** `no-font`: an overlay's font is not registered, or has no glyph for one of its characters. */
export type EditFailure = 'locked' | 'not-permitted' | 'not-found' | 'invalid' | 'no-font'

/**
 * The bytes to write to disk, made from the opened bytes and the whole edit
 * history. `incremental`: the original bytes come first, unchanged, and the
 * changes are appended; otherwise the file was written out in full.
 * `revision`: how far the history went when the bytes were made; `rebase`
 * takes it back to refuse bytes that miss later edits.
 * `removedContentKept`: a full rewrite of a repaired file had to fall back
 * to a save without garbage collection, so parts of removed pages (images,
 * fonts, other resources; never their content streams) may still be in the
 * file; false otherwise.
 */
export interface SaveSnapshot {
  bytes: Uint8Array
  incremental: boolean
  revision: number
  removedContentKept: boolean
}

/**
 * Why making or adopting the saved bytes failed:
 * - `replay-failed`: the history could not be rebuilt on a copy of the
 *   opened bytes (an engine fault, never the user's edit);
 * - `repair-during-save`: MuPDF repaired that copy while it was rebuilt or
 *   saved, which drops the edits in memory; nothing was saved;
 * - `repaired-after-open`: MuPDF repaired the open document after it was
 *   opened, so what it shows may have lost edits; it cannot be saved (the
 *   UI tells the user, and the history is still there for recovery);
 * - `save-failed`: MuPDF could not write the copy;
 * - `stale`: the document changed after the snapshot.
 */
export type SaveFailure = 'replay-failed' | 'repair-during-save' | 'repaired-after-open' | 'save-failed' | 'stale'

/** What a page is saved as when it is turned into an image file. */
export type ImageFormat = 'png' | 'jpg'

/** The resolutions a page can be turned into an image at (`EXPORT_DPIS`, ops.ts). */
export type ExportDpi = 72 | 150 | 300 | 600

/** How a page is turned into an image file; `quality` (a whole number, 60..95) is used for JPEG only. */
export interface ImageSpec {
  format: ImageFormat
  dpi: ExportDpi
  quality: number
}

/**
 * A page as an image file (`width` × `height` pixels), or `too-large`: the
 * page needs more pixels than the budget at that DPI (MAX_EXPORT_PIXELS,
 * checked before anything is drawn), or the encoded file is larger than
 * MAX_EXPORT_BYTES.
 */
export type PageImageResult = { ok: true; bytes: Uint8Array; width: number; height: number } | { ok: false; reason: 'too-large' }

/**
 * How images are laid out as PDF pages: each on a page of its own size
 * (`image`, from its resolution) or fitted onto A4 or Letter, turned to
 * landscape for a wide image; `small` keeps a 36 pt margin on A4 and Letter.
 */
export interface ImagesLayout {
  page: 'image' | 'a4' | 'letter'
  margin: 'none' | 'small'
}

/**
 * The new PDF, one page per image in order; or `corrupt`: image `index`
 * (0-based) is no PNG or JPEG MuPDF can open, and nothing was built.
 */
export type ImagesToPdfResult = { ok: true; bytes: Uint8Array } | { ok: false; reason: 'corrupt'; index: number }
