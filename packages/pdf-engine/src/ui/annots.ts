// Reading and changing the annotations and form widgets of a MuPDF page, for
// PdfCore.
// Free of DOM and Node imports like the rest of the engine core.
//
// Every geometry MuPDF hands out here is already in page space (top-left
// origin, y downwards, the page's /Rotate applied), the same space as
// `PageChar`. `getRect()` throws for kinds without a /Rect of their own (Ink,
// Line, text markup), so bounds always come from `getBounds()` and `rect`
// only when `hasRect()` says so.
//
// Files from other programs can be malformed: one bad entry is skipped and
// the rest of the page is still read.
import * as mupdf from 'mupdf'
import { mendAppearance, neverShared } from './kept'
import type { AnnotRef, ReplyIndex } from './links'
import { chineseText, EditError, hasHan } from './ops'
import { subsetAppearanceFonts, type SubsetFonts } from './systemFonts'
import type {
  AnnotId,
  AnnotInfo,
  AnnotKind,
  AnnotPatch,
  AnnotSpec,
  Box,
  FieldKind,
  FieldValue,
  PageChar,
  Point,
  Quad,
  Rgb,
  WidgetId,
  TextLang,
  WidgetInfo
} from './types'

const KINDS: Partial<Record<mupdf.PDFAnnotationType, AnnotKind>> = {
  Highlight: 'highlight',
  Underline: 'underline',
  StrikeOut: 'strikeout',
  Squiggly: 'squiggly',
  Text: 'note',
  FreeText: 'freetext',
  Ink: 'ink',
  Square: 'rect',
  Circle: 'ellipse',
  Line: 'line',
  Polygon: 'polygon',
  PolyLine: 'polygon',
  Stamp: 'stamp'
}

/** Subtypes MuPDF knows. MuPDF's own getType() reports anything else (or a missing /Subtype) as "Text". */
const KNOWN_TYPES = new Set<string>(mupdf.PDFAnnotation.ANNOT_TYPES)

/** Types that are not annotations to the user: popups belong to their parent, links and fields have layers of their own. */
const SKIPPED = new Set<string>(['Popup', 'Link', 'Widget'])

/**
 * Flags of an annotation that is not to be shown on screen: Hidden (bit 2)
 * and NoView (bit 6). MuPDF does not draw it either, so it is not listed,
 * picked or changed.
 */
const NOT_SHOWN = mupdf.PDFAnnotation.IS_HIDDEN | mupdf.PDFAnnotation.IS_NO_VIEW

const FIELD_KINDS: Record<string, FieldKind> = {
  text: 'text',
  checkbox: 'checkbox',
  radiobutton: 'radio',
  combobox: 'combo',
  listbox: 'list'
}

/**
 * Coordinates beyond this (in points) are not real geometry: MuPDF reports
 * about ±2.1e9 for an entry without a usable /Rect, /InkList and the like.
 * Such an entry cannot be drawn, picked or moved, so it is left out.
 */
const MAX_COORD = 1e7

function box(r: mupdf.Rect): Box {
  return [r[0], r[1], r[2], r[3]]
}

function sane(b: Box | null): boolean {
  return b === null || b.every((v) => Number.isFinite(v) && Math.abs(v) <= MAX_COORD)
}

/** A WebAssembly trap: MuPDF's memory cannot be trusted any more, so it is never swallowed (see handler.ts). */
export function isFatal(e: unknown): boolean {
  return e instanceof Error && e.name === 'RuntimeError'
}

/**
 * Reads `items` one by one, skipping the ones `read` throws for or returns
 * null for, and releases every item afterwards, whatever happened.
 */
function readEach<T extends { destroy(): void }, R>(items: T[], read: (item: T, i: number) => R | null): R[] {
  const out: R[] = []
  try {
    items.forEach((item, i) => {
      try {
        const value = read(item, i)
        if (value !== null) out.push(value)
      } catch (e) {
        if (isFatal(e)) throw e
      }
    })
  } finally {
    for (const item of items) {
      try {
        item.destroy()
      } catch {
        // Already gone, or the engine failed; nothing more to release.
      }
    }
  }
  return out
}

/** Gray, RGB and CMYK as RGB; no colour (an empty array) as null. */
function toRgb(color: mupdf.AnnotColor): Rgb | null {
  switch (color.length) {
    case 1:
      return [color[0], color[0], color[0]]
    case 3:
      return [color[0], color[1], color[2]]
    case 4: {
      const [c, m, y, k] = color
      return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)]
    }
    default:
      return null
  }
}

interface Identity {
  id: string
  /** Written inline in the page's /Annots array: there is no number to find it by later. */
  direct: boolean
  /** The raw /Subtype name, '' when missing or not a name. */
  subtype: string
}

/** The object number as text, or "d<page>:<index>" for a direct object. */
function identify(annot: mupdf.PDFAnnotation, page: number, index: number): Identity {
  const obj = annot.getObject()
  try {
    const direct = !obj.isIndirect()
    const id = direct ? `d${page}:${index}` : String(obj.asIndirect())
    const sub = obj.get('Subtype')
    try {
      return { id, direct, subtype: sub.isName() ? sub.asName() : '' }
    } finally {
      sub.destroy()
    }
  } finally {
    obj.destroy()
  }
}

/** MuPDF reads a missing or unreadable /M as a time at (or just before) the epoch. */
function modifiedOf(annot: mupdf.PDFAnnotation): number | null {
  const ms = annot.getModificationDate().getTime()
  return Number.isFinite(ms) && ms > 0 ? ms : null
}

/** What the app makes of an annotation: its kind, and whether it may be changed. */
function classify(annot: mupdf.PDFAnnotation, { direct, subtype }: Identity): { kind: AnnotKind; locked: boolean } {
  // An unknown or missing /Subtype is shown as it is but never changed:
  // MuPDF would treat it as a Text note.
  const known = KNOWN_TYPES.has(subtype)
  const kind = (known && KINDS[subtype as mupdf.PDFAnnotationType]) || 'other'
  const flags = mupdf.PDFAnnotation.IS_LOCKED | mupdf.PDFAnnotation.IS_READ_ONLY
  return { kind, locked: direct || !known || (annot.getFlags() & flags) !== 0 }
}

function readAnnot(annot: mupdf.PDFAnnotation, page: number, index: number): AnnotInfo | null {
  const identity = identify(annot, page, index)
  const { id, subtype } = identity
  if (SKIPPED.has(subtype) || (annot.getFlags() & NOT_SHOWN) !== 0) return null
  const { kind, locked } = classify(annot, identity)
  const bounds = box(annot.getBounds())
  const rect = annot.hasRect() ? box(annot.getRect()) : null
  if (!sane(bounds) || !sane(rect)) return null
  const info: AnnotInfo = {
    id,
    page,
    kind,
    subtype,
    bounds,
    rect,
    // Free text draws its text in the colour of its default appearance.
    color: toRgb(kind === 'freetext' ? annot.getDefaultAppearance().color : annot.getColor()),
    opacity: annot.getOpacity(),
    borderWidth: annot.hasBorder() ? annot.getBorderWidth() : 0,
    contents: annot.getContents(),
    author: annot.hasAuthor() ? annot.getAuthor() : '',
    modified: modifiedOf(annot),
    locked
  }
  if (annot.hasQuadPoints()) info.quads = annot.getQuadPoints().map((q) => [...q] as Quad)
  if (annot.hasInkList()) info.ink = annot.getInkList().map((stroke) => stroke.map(([x, y]): Point => [x, y]))
  if (kind === 'line') {
    const [a, b] = annot.getLine()
    info.line = [
      [a[0], a[1]],
      [b[0], b[1]]
    ]
    info.lineEnd = annot.getLineEndingStyles().end === 'None' ? 'none' : 'arrow'
  }
  if (kind === 'freetext') info.fontSize = annot.getDefaultAppearance().size
  return info
}

/**
 * The annotations of `page` (whose index is `index`) in the page's order,
 * without popups, links and form widgets. An annotation that cannot be read,
 * or whose geometry is nonsensical (see `MAX_COORD`), is left out.
 *
 * Every annotation object the page hands out is released here, so the
 * page's annotation list cannot be used afterwards: never call this on a page
 * you then change; load the page again instead.
 */
export function readAnnots(page: mupdf.PDFPage, index: number): AnnotInfo[] {
  return readEach(page.getAnnotations(), (annot, i) => readAnnot(annot, index, i))
}

/** Kinds whose quads mark text on the page. */
export const TEXT_MARKUP = new Set<AnnotKind>(['highlight', 'underline', 'strikeout', 'squiggly'])

/** True when (x, y) is inside the quad (corners in MuPDF's order: ul, ur, ll, lr) or on its edge. */
function inQuad(q: Quad, x: number, y: number): boolean {
  // Around the edge: ul, ur, lr, ll.
  const corners: Point[] = [
    [q[0], q[1]],
    [q[2], q[3]],
    [q[6], q[7]],
    [q[4], q[5]]
  ]
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = corners[i]
    const [bx, by] = corners[(i + 1) % 4]
    const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    if (cross === 0) continue
    if (sign === 0) sign = Math.sign(cross)
    else if (Math.sign(cross) !== sign) return false
  }
  return sign !== 0
}

/**
 * The text of the characters (in reading order) whose centre is inside one
 * of `quads`. Where the text goes on to another line, or where characters
 * between two marked ones are left out (two quads on one line with a gap,
 * say), a space joins the parts. Runs of white space become one space; the
 * ends are trimmed.
 */
export function textUnderQuads(chars: readonly PageChar[], quads: readonly Quad[]): string {
  let text = ''
  let gap = false
  let any = false
  for (const ch of chars) {
    const x = (ch.x0 + ch.x1) / 2
    const y = (ch.y0 + ch.y1) / 2
    if (quads.some((q) => inQuad(q, x, y))) {
      if (any && gap) text += ' '
      text += ch.c
      any = true
      gap = false
    } else {
      gap = true
    }
    if (ch.lineBreakAfter) gap = true
  }
  return text.replace(/\s+/g, ' ').trim()
}

/** An annotation as the notes export reads it: what `readAnnots` gives, plus how it hangs together. */
export interface NoteEntry {
  info: AnnotInfo
  /** Its object number; null for a direct object. */
  num: number | null
  /** The object number of the annotation it replies to (/IRT), or null. */
  irt: number | null
  /** A review state (/State) set by another program: a status change, not a note. */
  state: boolean
}

/**
 * Like `readAnnots` (same order, same annotations left out, every wrapper
 * released), with what the notes export needs besides.
 */
export function readNoteEntries(page: mupdf.PDFPage, index: number): NoteEntry[] {
  return readEach(page.getAnnotations(), (annot, i): NoteEntry | null => {
    const info = readAnnot(annot, index, i)
    if (!info) return null
    const obj = annot.getObject()
    try {
      const state = obj.get('State')
      try {
        return {
          info,
          num: obj.isIndirect() ? obj.asIndirect() : null,
          irt: refNumber(obj, 'IRT'),
          state: !state.isNull()
        }
      } finally {
        state.destroy()
      }
    } finally {
      obj.destroy()
    }
  })
}

/**
 * The form field widgets of `page` (whose index is `index`) in the page's
 * order. A widget stored as a direct object cannot be found again to fill
 * in, so it is reported read-only. Unreadable widgets and widgets with
 * nonsensical geometry are left out.
 *
 * Releases the widget objects like `readAnnots` does with annotations.
 */
export function readWidgets(page: mupdf.PDFPage, index: number): WidgetInfo[] {
  return readEach(page.getWidgets(), (widget, i): WidgetInfo | null => {
    const { id, direct } = identify(widget, index, i)
    const bounds = box(widget.getBounds())
    if (!sane(bounds)) return null
    const kind = FIELD_KINDS[widget.getFieldType()] ?? 'other'
    const info: WidgetInfo = {
      id,
      page: index,
      name: widget.getName(),
      kind,
      bounds,
      value: widget.getValue(),
      options: widget.getOptions(),
      readOnly: direct || widget.isReadOnly(),
      multiline: widget.isMultiline(),
      maxLen: widget.getMaxLen(),
      checked: (kind === 'checkbox' || kind === 'radio') && !['', 'Off'].includes(appearanceState(widget))
    }
    if (kind === 'combo' || kind === 'list') {
      const exports = widget.getOptions(true)
      info.exportValues = exports.length === info.options.length ? exports : info.options
      info.multiSelect = isMultiSelect(widget)
      if (info.multiSelect) {
        info.selected = chosenValues(widget)
        info.value = info.selected[0] ?? ''
      }
    }
    return info
  })
}

// --- Editing ------------------------------------------------------------------
//
// The helpers below change annotations and widgets for PdfCore.apply, which
// runs them inside a journal operation. They follow the same ownership rule:
// every wrapper they pull is released before they return.
//
// Annotations from other programs (Adobe, say) carry appearance streams of
// their own. MuPDF draws a new appearance for every annotation one of its
// setters touched (setModificationDate included), so whatever must keep the
// existing appearance (moving, resizing a stamp, a new comment) writes the
// raw PDF entries instead and calls no setter.

/** An annotation found by id, with what the app makes of it. */
export interface Target {
  annot: mupdf.PDFAnnotation
  kind: AnnotKind
  locked: boolean
}

/** Releases every item; one that is gone already, or a failed engine, is ignored. */
function releaseAll(items: { destroy(): void }[]): void {
  for (const item of items) {
    try {
      item.destroy()
    } catch {
      // Nothing more to release.
    }
  }
}

/**
 * Finds the annotation `id` on `page` (whose index is `index`) and hands it to
 * `use`. Popups, links and widgets are not annotations to the user, and
 * hidden ones are not shown to the user (see `NOT_SHOWN`), so they are not
 * found. Throws EditError('not-found'). Releases every annotation
 * wrapper of the page afterwards, the one handed to `use` included.
 */
export function withAnnot<R>(page: mupdf.PDFPage, index: number, id: AnnotId, use: (target: Target) => R): R {
  // A copy: deleteAnnotation takes the deleted one out of the page's own list.
  const annots = [...page.getAnnotations()]
  try {
    for (let i = 0; i < annots.length; i++) {
      const identity = identify(annots[i], index, i)
      if (identity.id !== id) continue
      if (SKIPPED.has(identity.subtype) || (annots[i].getFlags() & NOT_SHOWN) !== 0) break
      return use({ annot: annots[i], ...classify(annots[i], identity) })
    }
    throw new EditError('not-found')
  } finally {
    releaseAll(annots)
  }
}

/**
 * Finds the widget `id` on `page` like `withAnnot` finds annotations;
 * `readOnly` as `readWidgets` reports it. Throws EditError('not-found').
 */
export function withWidget<R>(
  page: mupdf.PDFPage,
  index: number,
  id: WidgetId,
  use: (widget: mupdf.PDFWidget, readOnly: boolean) => R
): R {
  const widgets = [...page.getWidgets()]
  try {
    for (let i = 0; i < widgets.length; i++) {
      const { id: found, direct } = identify(widgets[i], index, i)
      if (found === id) return use(widgets[i], direct || widgets[i].isReadOnly())
    }
    throw new EditError('not-found')
  } finally {
    releaseAll(widgets)
  }
}

/** The full field names of the widgets of `page`. */
export function widgetNames(page: mupdf.PDFPage): string[] {
  return readEach(page.getWidgets(), (widget) => widget.getName())
}

const CREATE_TYPES: Record<AnnotSpec['kind'], mupdf.PDFAnnotationType> = {
  highlight: 'Highlight',
  underline: 'Underline',
  strikeout: 'StrikeOut',
  note: 'Text',
  freetext: 'FreeText',
  ink: 'Ink',
  rect: 'Square',
  ellipse: 'Circle',
  line: 'Line',
  arrow: 'Line',
  stamp: 'Stamp'
}

/** Font of new free text: Helvetica, for which MuPDF embeds a font that has the Turkish letters. */
const FREETEXT_FONT = 'Helv'

/** Creates an annotation on `page` and returns its id. */
export function createAnnot(
  doc: mupdf.PDFDocument,
  page: mupdf.PDFPage,
  spec: AnnotSpec,
  author: string,
  at: number
): AnnotId {
  const annot = page.createAnnotation(CREATE_TYPES[spec.kind])
  try {
    switch (spec.kind) {
      case 'highlight':
      case 'underline':
      case 'strikeout':
        annot.setQuadPoints(spec.quads)
        annot.setColor(spec.color)
        break
      case 'note': {
        const [x, y] = spec.at
        annot.setRect([x, y, x + 20, y + 20])
        annot.setIcon('Comment')
        annot.setPopup([x + 24, y, x + 224, y + 120])
        annot.setColor(spec.color)
        annot.setContents(spec.contents)
        break
      }
      case 'freetext':
        annot.setRect(spec.rect)
        annot.setContents(spec.contents)
        markChinese(doc, annot, spec.contents, spec)
        annot.setDefaultAppearance(FREETEXT_FONT, spec.fontSize, spec.color)
        break
      case 'ink':
        putInk(doc, page, annot, spec.strokes)
        // A setter after the raw write, so update() draws the strokes.
        annot.setColor(spec.color)
        annot.setBorderWidth(spec.width)
        break
      case 'rect':
      case 'ellipse':
        annot.setRect(spec.rect)
        annot.setColor(spec.color)
        annot.setBorderWidth(spec.width)
        break
      case 'line':
      case 'arrow':
        annot.setLine(spec.from, spec.to)
        annot.setLineEndingStyles('None', spec.kind === 'arrow' ? 'OpenArrow' : 'None')
        annot.setColor(spec.color)
        annot.setBorderWidth(spec.width)
        break
      case 'stamp': {
        annot.setRect(spec.rect)
        const image = new mupdf.Image(spec.image)
        try {
          annot.setStampImage(image)
        } finally {
          image.destroy()
        }
        // Before it is drawn: MuPDF draws "DRAFT" for a stamp whose image an undo took away.
        mendAppearance(doc, annot)
        break
      }
    }
    annot.setAuthor(author)
    annot.setCreationDate(new Date(at))
    annot.setModificationDate(new Date(at))
    draw(doc, annot)
    if (spec.kind === 'stamp') uprightStamp(doc, page, annot)
    const obj = annot.getObject()
    try {
      return String(obj.asIndirect())
    } finally {
      obj.destroy()
    }
  } finally {
    annot.destroy()
  }
}

/**
 * Writes the strokes (page space) as a raw /InkList. setInkList journals
 * every single point while the journal is on: a 4000-point stroke took
 * about 600 ms that way, this takes a few.
 */
function putInk(doc: mupdf.PDFDocument, page: mupdf.PDFPage, annot: mupdf.PDFAnnotation, strokes: Point[][]): void {
  const [a, b, c, d, e, f] = mupdf.Matrix.invert(page.getTransform())
  const ink = doc.newArray()
  try {
    for (const stroke of strokes) {
      const raw = newNumbers(
        doc,
        stroke.flatMap(([x, y]) => [a * x + c * y + e, b * x + d * y + f])
      )
      ink.push(raw)
      raw.destroy()
    }
    const obj = annot.getObject()
    try {
      obj.put('InkList', ink)
    } finally {
      obj.destroy()
    }
  } finally {
    ink.destroy()
  }
}

/** A PDF date string (PDF 32000-1, 7.9.4) in UTC, whole seconds. */
export function pdfDate(ms: number): string {
  const d = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return (
    `D:${String(d.getUTCFullYear()).padStart(4, '0')}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}` +
    `${two(d.getUTCHours())}${two(d.getUTCMinutes())}${two(d.getUTCSeconds())}Z`
  )
}

/**
 * Turns a new stamp's appearance so its image stands upright for the reader
 * on a page with /Rotate: MuPDF draws the image upright in the page's raw
 * space, which the page's rotation then turns. The appearance's /Matrix
 * undoes that turn (its box is still mapped onto the stamp's /Rect, which
 * is in raw space). Nothing later draws a stamp's appearance again (moves,
 * resizes and comments write raw entries), so the turn stays.
 */
function uprightStamp(doc: mupdf.PDFDocument, page: mupdf.PDFPage, annot: mupdf.PDFAnnotation): void {
  // Form space (y up) to raw space: a flip to page space (y down), then back to raw space.
  const [a, b, c, d] = mupdf.Matrix.concat([1, 0, 0, -1, 0, 0], mupdf.Matrix.invert(page.getTransform()))
  // The page turns by a multiple of 90 degrees: every entry is -1, 0 or 1 (a /UserUnit scale aside).
  const turn = [a, b, c, d].map((v) => Math.sign(Math.round(v * 1000)))
  if (turn[0] === 1 && turn[1] === 0 && turn[2] === 0 && turn[3] === 1) return
  const obj = annot.getObject()
  const ap = obj.get('AP', 'N')
  try {
    if (ap.isStream()) putNumbers(doc, ap, 'Matrix', [...turn, 0, 0])
  } finally {
    ap.destroy()
    obj.destroy()
  }
}

/** Writes `value` as a PDF text string under `key`, without a setter (see above). */
function putString(doc: mupdf.PDFDocument, dict: mupdf.PDFObject, key: string, value: string): void {
  const str = doc.newString(value)
  try {
    dict.put(key, str)
  } finally {
    str.destroy()
  }
}

/** Writes a PDF array of `values` under `key`. */
function putNumbers(doc: mupdf.PDFDocument, dict: mupdf.PDFObject, key: string, values: number[]): void {
  const array = newNumbers(doc, values)
  try {
    dict.put(key, array)
  } finally {
    array.destroy()
  }
}

function newNumbers(doc: mupdf.PDFDocument, values: number[]): mupdf.PDFObject {
  const array = doc.newArray()
  for (const v of values) {
    const n = doc.newReal(v)
    array.push(n)
    n.destroy()
  }
  return array
}

/** The numbers of a PDF array, or null when it is not an array of numbers only. */
function readNumbers(array: mupdf.PDFObject): number[] | null {
  if (!array.isArray()) return null
  const out: number[] = []
  for (let i = 0; i < array.length; i++) {
    const item = array.get(i)
    try {
      if (!item.isNumber()) return null
      out.push(item.asNumber())
    } finally {
      item.destroy()
    }
  }
  return out
}

const shiftPairs = (values: number[], dx: number, dy: number): number[] =>
  values.map((v, i) => v + (i % 2 === 0 ? dx : dy))

/** Shifts the x, y pairs of the flat number array `key` of `dict`; anything else there is left alone. */
function shiftFlat(doc: mupdf.PDFDocument, dict: mupdf.PDFObject, key: string, dx: number, dy: number): void {
  const array = dict.get(key)
  try {
    const values = readNumbers(array)
    if (values) putNumbers(doc, dict, key, shiftPairs(values, dx, dy))
  } finally {
    array.destroy()
  }
}

/**
 * Shifts every x, y pair of an array of number arrays (/InkList, /Path); a
 * malformed one is left alone.
 */
function shiftNested(doc: mupdf.PDFDocument, dict: mupdf.PDFObject, key: string, dx: number, dy: number): void {
  const outer = dict.get(key)
  const parts: number[][] = []
  try {
    if (!outer.isArray()) return
    for (let i = 0; i < outer.length; i++) {
      const part = outer.get(i)
      try {
        const values = readNumbers(part)
        if (!values) return
        parts.push(shiftPairs(values, dx, dy))
      } finally {
        part.destroy()
      }
    }
  } finally {
    outer.destroy()
  }
  const shifted = doc.newArray()
  try {
    for (const values of parts) {
      const part = newNumbers(doc, values)
      shifted.push(part)
      part.destroy()
    }
    dict.put(key, shifted)
  } finally {
    shifted.destroy()
  }
}

/** The page-space vector (dx, dy) in the page's raw PDF space. */
function rawVector(page: mupdf.PDFPage, dx: number, dy: number): Point {
  const [a, b, c, d] = mupdf.Matrix.invert(page.getTransform())
  return [a * dx + c * dy, b * dx + d * dy]
}

/**
 * Moves an annotation by (dx, dy) in page space by shifting its raw
 * coordinates (/Rect, /QuadPoints, /InkList, /Path, /L, /Vertices, /CL and
 * the /Rect of its popup). The appearance stream stays as it is. It always
 * writes (/M at least), so the journal never sees it as a no-op.
 */
export function moveAnnot(
  doc: mupdf.PDFDocument,
  page: mupdf.PDFPage,
  annot: mupdf.PDFAnnotation,
  dx: number,
  dy: number,
  at: number
): void {
  const [rx, ry] = rawVector(page, dx, dy)
  const obj = annot.getObject()
  try {
    for (const key of ['Rect', 'QuadPoints', 'L', 'Vertices', 'CL']) shiftFlat(doc, obj, key, rx, ry)
    for (const key of ['InkList', 'Path']) shiftNested(doc, obj, key, rx, ry)
    const popup = obj.get('Popup')
    try {
      if (popup.isDictionary()) shiftFlat(doc, popup, 'Rect', rx, ry)
    } finally {
      popup.destroy()
    }
    putString(doc, obj, 'M', pdfDate(at))
  } finally {
    obj.destroy()
  }
}

/** The object number a reference under `key` of `dict` points to, or null. */
function refNumber(dict: mupdf.PDFObject, key: string): number | null {
  const value = dict.get(key)
  try {
    return value.isIndirect() ? value.asIndirect() : null
  } finally {
    value.destroy()
  }
}

/** What deleting annotations with their replies took away. */
export interface Deleted {
  /** The annotations deleted (popups aside), by page; a direct reply has num 0. */
  annots: AnnotRef[]
  /** Every page something was taken from, ascending. */
  pages: number[]
}

/**
 * Deletes the annotations `roots` (object numbers) and everything that
 * belongs to them, wherever it is: the replies to them (/IRT), the replies
 * to those and so on, whatever their lock, and the popups of all of them,
 * also a popup that names its parent only by /Parent. Nothing is left that
 * points at a deleted annotation. `index` tells where the replies and popups
 * are. Pages in `skip` are left as they are (they are about to go). `loaded` is a
 * page that is loaded already (it is used instead of loading it again, and
 * its annotation wrappers are left to its owner); every other page is loaded
 * here, in ascending order, and released.
 */
export function deleteChains(
  doc: mupdf.PDFDocument,
  index: ReplyIndex,
  roots: AnnotRef[],
  skip: ReadonlySet<number>,
  loaded?: { index: number; page: mupdf.PDFPage }
): Deleted {
  const gone = new Set<number>()
  const annots: AnnotRef[] = []
  const pages = new Set<number>()
  const queue: AnnotRef[] = []
  for (const root of roots) {
    if (gone.has(root.num)) continue
    gone.add(root.num)
    queue.push(root)
  }
  // Breadth first, in a fixed order: a replay deletes the same things the same way.
  for (let i = 0; i < queue.length; i++) {
    const ref = queue[i]
    if (!skip.has(ref.page)) {
      annots.push(ref)
      pages.add(ref.page)
    }
    for (const popup of index.popupsOf(ref.num)) if (!skip.has(popup.page)) pages.add(popup.page)
    for (const reply of index.repliesOf(ref.num)) {
      if (reply.num === 0) {
        // A direct reply cannot have replies of its own; it is found by its /IRT.
        if (!skip.has(reply.page)) {
          annots.push(reply)
          pages.add(reply.page)
        }
      } else if (!gone.has(reply.num)) {
        gone.add(reply.num)
        queue.push(reply)
      }
    }
  }
  const sorted = [...pages].sort((a, b) => a - b)
  for (const page of sorted) {
    if (loaded && loaded.index === page) {
      deleteOnPage(loaded.page, gone, false)
      continue
    }
    const fresh = doc.loadPage(page)
    try {
      deleteOnPage(fresh, gone, true)
    } finally {
      fresh.destroy()
    }
  }
  return { annots, pages: sorted }
}

/** Whether a reference (`refNumber`, null when there is none) names an object in `gone`. */
const refersTo = (gone: ReadonlySet<number>, num: number | null): boolean => num !== null && gone.has(num)

/**
 * Deletes from `page` every annotation that is in `gone` or replies (/IRT)
 * to one, and every popup whose /Parent is in `gone`. `release` frees the
 * page's annotation wrappers afterwards (false when their owner does).
 */
function deleteOnPage(page: mupdf.PDFPage, gone: ReadonlySet<number>, release: boolean): void {
  // A copy: deleteAnnotation takes the deleted one out of the page's own list.
  const annots = [...page.getAnnotations()]
  try {
    for (const annot of annots) {
      const obj = annot.getObject()
      let doomed: boolean
      try {
        doomed = (obj.isIndirect() && gone.has(obj.asIndirect())) || refersTo(gone, refNumber(obj, 'IRT'))
      } finally {
        obj.destroy()
      }
      if (doomed) page.deleteAnnotation(annot)
    }
  } finally {
    if (release) releaseAll(annots)
  }
  removeLeftovers(page, gone)
}

/**
 * Takes what `deleteOnPage` must not leave out of the page's raw /Annots:
 * popups whose /Parent is in `gone`, and entries MuPDF did not list as
 * annotations that are in `gone` or reply to one.
 */
function removeLeftovers(page: mupdf.PDFPage, gone: ReadonlySet<number>): void {
  const pageObj = page.getObject()
  const list = pageObj.get('Annots')
  try {
    if (!list.isArray()) return
    for (let i = list.length - 1; i >= 0; i--) {
      const entry = list.get(i)
      try {
        if (!entry.isDictionary()) continue
        const sub = entry.get('Subtype')
        const popup = sub.isName() && sub.asName() === 'Popup'
        sub.destroy()
        const doomed =
          (entry.isIndirect() && gone.has(entry.asIndirect())) ||
          refersTo(gone, refNumber(entry, 'IRT')) ||
          (popup && refersTo(gone, refNumber(entry, 'Parent')))
        if (doomed) list.delete(i)
      } finally {
        entry.destroy()
      }
    }
  } finally {
    list.destroy()
    pageObj.destroy()
  }
}

/**
 * Deletes the annotation of `target` (on `page`, whose index is `pageIndex`)
 * with everything that belongs to it (see `deleteChains`), on its page and
 * on others. Runs inside `withAnnot`, which releases the page's annotation
 * wrappers.
 */
export function deleteWithReplies(
  doc: mupdf.PDFDocument,
  page: mupdf.PDFPage,
  pageIndex: number,
  target: Target,
  index: ReplyIndex
): Deleted {
  const own = target.annot.getObject()
  const root = own.asIndirect()
  own.destroy()
  return deleteChains(doc, index, [{ page: pageIndex, num: root }], new Set(), { index: pageIndex, page })
}

const RESIZABLE = new Set<AnnotKind>(['rect', 'ellipse', 'freetext', 'stamp'])

/** Throws EditError('invalid') unless `kind` can be resized. */
export function checkResize(kind: AnnotKind): void {
  if (!RESIZABLE.has(kind)) throw new EditError('invalid')
}

/**
 * Gives a rectangle, ellipse or free text a new box (drawn again), or a stamp
 * a new raw /Rect: its appearance stays and is scaled into the new box.
 */
export function resizeAnnot(doc: mupdf.PDFDocument, page: mupdf.PDFPage, target: Target, rect: Box, at: number): void {
  const { annot, kind } = target
  checkResize(kind)
  if (kind !== 'stamp') {
    annot.setRect(rect)
    if (kind === 'freetext') markChinese(doc, annot, annot.getContents())
    annot.setModificationDate(new Date(at))
    draw(doc, annot)
    return
  }
  const raw = mupdf.Rect.transform(rect, mupdf.Matrix.invert(page.getTransform()))
  const obj = annot.getObject()
  try {
    putNumbers(doc, obj, 'Rect', [raw[0], raw[1], raw[2], raw[3]])
    putString(doc, obj, 'M', pdfDate(at))
  } finally {
    obj.destroy()
  }
}

/** Throws EditError('invalid') when `patch` asks for something the annotation does not have. */
export function checkPatch(target: Target, patch: AnnotPatch): void {
  const { annot, kind } = target
  const fits =
    // A stamp's look is its image; a new colour would draw a generic one instead.
    (patch.color === undefined || kind !== 'stamp') &&
    (patch.width === undefined || annot.hasBorder()) &&
    (patch.fontSize === undefined || kind === 'freetext') &&
    (patch.line === undefined || annot.hasLine())
  if (!fits) throw new EditError('invalid')
}

/**
 * Applies `patch`. Only a change to how the annotation looks draws it again;
 * a new comment alone (on anything but free text, which shows it) is written
 * raw, so an appearance from another program stays.
 */
export function patchAnnot(doc: mupdf.PDFDocument, target: Target, patch: AnnotPatch, at: number): void {
  checkPatch(target, patch)
  const { annot, kind } = target
  const redraw =
    patch.color !== undefined ||
    patch.width !== undefined ||
    patch.fontSize !== undefined ||
    patch.line !== undefined ||
    (patch.contents !== undefined && kind === 'freetext')
  if (!redraw) {
    const obj = annot.getObject()
    try {
      if (patch.contents !== undefined) {
        putString(doc, obj, 'Contents', patch.contents)
        // Rich text would still show the old comment in other programs.
        obj.delete('RC')
      }
      putString(doc, obj, 'M', pdfDate(at))
    } finally {
      obj.destroy()
    }
    return
  }
  if (kind === 'freetext' && (patch.color !== undefined || patch.fontSize !== undefined)) {
    // Free text draws its text in the colour of its default appearance.
    const da = annot.getDefaultAppearance()
    annot.setDefaultAppearance(da.font, patch.fontSize ?? da.size, patch.color ?? da.color)
  } else if (patch.color !== undefined) {
    annot.setColor(patch.color)
  }
  if (patch.width !== undefined) annot.setBorderWidth(patch.width)
  if (patch.line !== undefined) annot.setLine(patch.line[0], patch.line[1])
  if (patch.contents !== undefined) {
    annot.setContents(patch.contents)
    if (kind === 'freetext') markChinese(doc, annot, patch.contents, patch)
    const obj = annot.getObject()
    try {
      obj.delete('RC')
    } finally {
      obj.destroy()
    }
  } else if (kind === 'freetext') markChinese(doc, annot, annot.getContents())
  annot.setModificationDate(new Date(at))
  draw(doc, annot)
}

/**
 * Has MuPDF draw the appearance of `annot` (an annotation or a widget) when
 * it is out of date. The one place an edit draws: what the appearance needs
 * and an undo took away is put back (kept.ts), and a Windows font embedded
 * whole is cut down to a subset (systemFonts.ts), for which `text` is the
 * text drawn. Widgets that draw the same text are given together: they
 * share the subset. `others` are drawn after `annot`.
 */
function draw(doc: mupdf.PDFDocument, annot: mupdf.PDFAnnotation, text = annot.getContents(), others?: EachCopy): void {
  const subsets: SubsetFonts = new Map()
  const one = (each: mupdf.PDFAnnotation): void => {
    each.update()
    mendAppearance(doc, each)
    const obj = each.getObject()
    try {
      subsetAppearanceFonts(doc, obj, text, subsets)
    } finally {
      obj.destroy()
    }
  }
  try {
    one(annot)
    others?.(one)
  } finally {
    for (const font of subsets.values()) {
      neverShared(doc, font)
      font.destroy()
    }
  }
}

/** The language free text and field values in Chinese are marked with. */
const CHINESE = 'zh-Hans'

/** Whether `annot` has the mark `markChinese` makes. */
function isMarkedChinese(annot: mupdf.PDFAnnotation): boolean {
  const obj = annot.getObject()
  const own = obj.get('Lang')
  try {
    return own.isString() && own.asString() === CHINESE
  } finally {
    own.destroy()
    obj.destroy()
  }
}

/**
 * Marks free text or a field `annot` as Chinese (/Lang zh-Hans) when
 * `text` is to be drawn as Chinese (see `chineseText`; `edit.lang` is what
 * the edit says) and the document is not Chinese already (MuPDF goes by its
 * /Lang then), so that MuPDF draws it with an Adobe-GB1 font (Microsoft
 * YaHei, embedded as a subset, when registered; see systemFonts.ts) rather
 * than Japan1, which lacks many simplified characters. A mark of this kind
 * is taken off again when the text no longer is Chinese. An annotation
 * with a language of its own, and other text, are left as they were. With
 * no edit of the text (`edit` left out: it is only drawn again, in a new
 * size, say) a mark stays.
 */
function markChinese(doc: mupdf.PDFDocument, annot: mupdf.PDFAnnotation, text: string, edit?: { lang?: TextLang }): void {
  const obj = annot.getObject()
  const own = obj.get('Lang')
  try {
    const mine = own.isString() && own.asString() === CHINESE
    if (!own.isNull() && !mine) return
    const docLang = documentLanguage(doc)
    const chinese = chineseText(text.normalize('NFC'), edit?.lang, docLang) && !/^zh\b/i.test(docLang)
    if (chinese && !mine) annot.setLanguage(CHINESE)
    else if (!chinese && mine && edit) obj.delete('Lang')
  } finally {
    own.destroy()
    obj.destroy()
  }
}

/**
 * Whether drawing `text` in the annotation or widget `obj` (null: a new
 * one) may take an Adobe-GB1 font, as `markChinese` and MuPDF decide: by
 * what `chineseText` says or by a Chinese /Lang of its own.
 */
export function drawnAsChinese(doc: mupdf.PDFDocument, obj: mupdf.PDFObject | null, text: string, lang?: TextLang): boolean {
  if (!hasHan(text)) return false
  if (chineseText(text.normalize('NFC'), lang, documentLanguage(doc))) return true
  const own = obj?.get('Lang')
  try {
    return own?.isString() === true && /^zh\b/i.test(own.asString())
  } finally {
    own?.destroy()
  }
}

/**
 * The texts the annotation or widget `obj` draws when it is drawn again
 * with the text it has: free text its /Contents, a list box all its labels,
 * a combo box the label of `value` (all of them when it is left out).
 */
export function textsOf(obj: mupdf.PDFObject, value?: string): string[] {
  const held: mupdf.PDFObject[] = []
  const hold = (o: mupdf.PDFObject): mupdf.PDFObject => {
    held.push(o)
    return o
  }
  try {
    if (!obj.isDictionary()) return []
    const subtype = hold(obj.get('Subtype'))
    if (subtype.isName() && subtype.asName() === 'FreeText') {
      const contents = hold(obj.get('Contents'))
      return contents.isString() ? [contents.asString()] : []
    }
    const options = hold(obj.getInheritable('Opt'))
    if (!options.isArray()) return []
    const flags = hold(obj.getInheritable('Ff'))
    const combo = flags.isNumber() && (flags.asNumber() & mupdf.PDFWidget.CH_FIELD_IS_COMBO) !== 0
    const labels: string[] = []
    for (let i = 0; i < options.length; i++) {
      const option = hold(options.get(i))
      // [export value, label], or the label alone.
      const [first, label] = option.isArray() ? [hold(option.get(0)), hold(option.get(1))] : [option, option]
      if (!label.isString()) continue
      if (combo && value !== undefined && !(first.isString() && first.asString() === value) && label.asString() !== value) continue
      labels.push(label.asString())
    }
    return labels
  } finally {
    for (const o of held) o.destroy()
  }
}

/** The document's /Root /Lang; '' when it has none. */
function documentLanguage(doc: mupdf.PDFDocument): string {
  const trailer = doc.getTrailer()
  const lang = trailer.get('Root', 'Lang')
  try {
    return lang.isString() ? lang.asString() : ''
  } finally {
    lang.destroy()
    trailer.destroy()
  }
}

/**
 * Throws EditError('invalid') when `value` does not fit the field: the wrong
 * kind, a text longer than the field allows, or a choice that is not one of
 * the options of a list or a combo box the user cannot type into. MuPDF would
 * take any choice.
 */
export function checkField(widget: mupdf.PDFWidget, value: FieldValue): void {
  const type = widget.getFieldType()
  let fits: boolean
  if (value.kind === 'text') {
    const max = widget.getMaxLen()
    fits = type === 'text' && (max <= 0 || value.text.length <= max)
  } else if (value.kind === 'toggle') {
    fits = type === 'checkbox' || type === 'radiobutton'
  } else {
    const editable = type === 'combobox' && (widget.getFieldFlags() & mupdf.PDFWidget.CH_FIELD_IS_EDIT) !== 0
    const known = (v: string): boolean => widget.getOptions().includes(v) || widget.getOptions(true).includes(v)
    fits =
      (type === 'combobox' || type === 'listbox') &&
      (value.values
        ? isMultiSelect(widget) && value.values.every(known) && (value.values.length === 0 ? value.value === '' : value.values.includes(value.value))
        : editable || known(value.value))
  }
  if (!fits) throw new EditError('invalid')
}

/** The name of the widget's appearance state (/AS), '' without one. */
function appearanceState(widget: mupdf.PDFWidget): string {
  const obj = widget.getObject()
  try {
    const state = obj.get('AS')
    try {
      return state.isName() ? state.asName() : ''
    } finally {
      state.destroy()
    }
  } finally {
    obj.destroy()
  }
}

/**
 * True when filling in `value` would change nothing: the same text or
 * choice, or a radio button that is on already and may not be turned off.
 * MuPDF drops such a journal operation, so it must never be begun.
 */
export function fieldUnchanged(widget: mupdf.PDFWidget, value: FieldValue): boolean {
  switch (value.kind) {
    case 'text':
      return widget.getValue() === value.text
    case 'choice': {
      if (value.values && isMultiSelect(widget)) {
        const now = new Set(chosenValues(widget))
        const wanted = new Set(value.values.map((v) => exportOf(widget, v)))
        return now.size === wanted.size && [...wanted].every((v) => now.has(v))
      }
      return widget.getValue() === exportOf(widget, value.value)
    }
    case 'toggle':
      return (
        widget.getFieldType() === 'radiobutton' &&
        (widget.getFieldFlags() & mupdf.PDFWidget.BTN_FIELD_IS_NO_TOGGLE_TO_OFF) !== 0 &&
        !['', 'Off'].includes(appearanceState(widget))
      )
  }
}

/** Calls `use` with every other widget of the field being filled in, on every page. */
export type EachCopy = (use: (copy: mupdf.PDFWidget) => void) => void

/**
 * Fills in a field and draws `widget` and the field's other widgets
 * (`eachCopy`) again, all of them the same way; one that has the value
 * already is left alone. A choice writes the export value (a label given is
 * turned into its own) and sets /I to the chosen options, or drops it for a
 * value typed into an editable combo box. A multi-select list takes all its
 * `values` at once.
 */
export function fillField(doc: mupdf.PDFDocument, widget: mupdf.PDFWidget, value: FieldValue, eachCopy: EachCopy): void {
  checkField(widget, value)
  if (fieldUnchanged(widget, value)) return
  // Before the value is set: a page draws the widgets with a new value, or a new mark, as it is loaded.
  // The copies first: their pages are loaded, and one of them may be this widget's.
  const markAll = (text: string, lang?: TextLang): void => {
    // Without a Han character, and with no mark to take off, there is nothing to do on what may be a hundred pages.
    if (hasHan(text) || isMarkedChinese(widget)) eachCopy((copy) => markChinese(doc, copy, text, { lang }))
    markChinese(doc, widget, text, { lang })
  }
  const drawAll = (text: string): void => draw(doc, widget, text, eachCopy)
  if (value.kind === 'choice') {
    fillChoice(widget, value, markAll, drawAll)
    return
  }
  if (value.kind === 'text') markAll(value.text, value.lang)
  const done = value.kind === 'text' ? widget.setTextValue(value.text) : widget.toggle()
  if (done !== 1) throw new EditError('invalid')
  drawAll(value.kind === 'text' ? value.text : '')
}

/**
 * The object number of the field `widget` belongs to, which its other
 * widgets share; null when the widget is the whole field itself.
 */
export function sharedField(widget: mupdf.PDFWidget): number | null {
  const own = widget.getObject()
  try {
    return withField(widget, (field) =>
      field.isIndirect() && !(own.isIndirect() && own.asIndirect() === field.asIndirect()) ? field.asIndirect() : null
    )
  } finally {
    own.destroy()
  }
}

function isMultiSelect(widget: mupdf.PDFWidget): boolean {
  return widget.getFieldType() === 'listbox' && (widget.getFieldFlags() & mupdf.PDFWidget.CH_FIELD_IS_MULTI_SELECT) !== 0
}

/** The export value of the option `value` names (by export value or, failing that, label); `value` itself when none does. */
function exportOf(widget: mupdf.PDFWidget, value: string): string {
  const exports = widget.getOptions(true)
  if (exports.includes(value)) return value
  const at = widget.getOptions().indexOf(value)
  return at >= 0 && at < exports.length ? exports[at] : value
}

/** How far `withField` climbs /Parent; real forms nest a few levels at most. */
const MAX_FIELD_DEPTH = 32

/** The field dictionary of `widget`: the widget, or the nearest parent with a /T. */
function withField<R>(widget: mupdf.PDFWidget, use: (field: mupdf.PDFObject) => R): R {
  const held: mupdf.PDFObject[] = []
  try {
    let node = widget.getObject()
    held.push(node)
    for (let depth = 0; depth < MAX_FIELD_DEPTH; depth++) {
      const title = node.get('T')
      const parent = node.get('Parent')
      held.push(title, parent)
      if (!title.isNull() || !parent.isDictionary()) break
      node = parent
    }
    return use(node)
  } finally {
    for (const obj of held) obj.destroy()
  }
}

/** The chosen export values of a choice field, from its /V (a string or an array of them). */
function chosenValues(widget: mupdf.PDFWidget): string[] {
  return withField(widget, (field) => {
    const v = field.get('V')
    try {
      if (v.isString()) return [v.asString()]
      const out: string[] = []
      if (v.isArray()) {
        for (let i = 0; i < v.length; i++) {
          const item = v.get(i)
          if (item.isString()) out.push(item.asString())
          item.destroy()
        }
      }
      return out
    } finally {
      v.destroy()
    }
  })
}

/**
 * Writes a choice, /V as export value(s) and /I as the indices of the
 * chosen options, and draws it. `markAll` is called before the value is set
 * and `drawAll` after, both with the text drawn; a list box shows all its
 * labels. A single choice is drawn with its label: MuPDF draws /V as it is,
 * so /V is set to the label first, every widget of the field drawn, and
 * then /V put to the export value without drawing again (print, flattening
 * and other viewers show the appearance).
 */
function fillChoice(
  widget: mupdf.PDFWidget,
  value: Extract<FieldValue, { kind: 'choice' }>,
  markAll: (text: string) => void,
  drawAll: (text: string) => void
): void {
  const exports = widget.getOptions(true)
  const labels = widget.getOptions()
  const listed = widget.getFieldType() === 'listbox' ? labels.join('\n') : null
  const multi = value.values !== undefined && isMultiSelect(widget)
  const chosen = (value.values && multi ? value.values : [value.value]).map((v) => exportOf(widget, v))
  const unique = [...new Set(chosen)]
  if (unique.length === 1 && !multi) {
    const at = exports.indexOf(unique[0])
    const label = at >= 0 && at < labels.length ? labels[at] : unique[0]
    markAll(listed ?? label)
    if (widget.setChoiceValue(label) !== 1) throw new EditError('invalid')
    drawAll(listed ?? label)
    if (label !== unique[0]) withField(widget, (field) => field.put('V', `(${unique[0]})`).destroy())
  }
  if (multi) markAll(listed ?? '')
  withField(widget, (field) => {
    if (multi) {
      if (unique.length === 0) field.delete('V')
      else if (unique.length === 1) field.put('V', `(${unique[0]})`).destroy()
      else field.put('V', unique.map((v) => `(${v})`)).destroy()
    }
    const indices = unique.map((v) => exports.indexOf(v)).filter((i) => i >= 0).sort((a, b) => a - b)
    if (indices.length === unique.length && indices.length > 0) field.put('I', indices).destroy()
    else field.delete('I')
  })
  if (multi) drawAll(listed ?? '')
}

/** Throws EditError('invalid') unless MuPDF can read the stamp image. */
export function checkImage(bytes: Uint8Array): void {
  let image: mupdf.Image
  try {
    image = new mupdf.Image(bytes)
  } catch (e) {
    if (isFatal(e)) throw e
    throw new EditError('invalid')
  }
  try {
    if (image.getWidth() <= 0 || image.getHeight() <= 0) throw new EditError('invalid')
  } finally {
    image.destroy()
  }
}
