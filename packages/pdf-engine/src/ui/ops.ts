// Shape checks for edit commands. The worker runs every `edit` and `replay`
// request through these before touching the document: what arrives over the
// message channel (or from a recovery log on disk) is not trusted. Free of
// MuPDF, DOM and Node imports, so the UI can use it too.
//
// `canonicalOp` and `canonicalAction` rebuild the value from the checked
// fields only, so unknown fields (of any size) never reach the engine or its
// history. Arrays are walked with indexed loops: `every` skips the holes of a
// sparse array.
import { isOverlayFontId } from '../core/limits'
import { isRecord } from '@kadran/base/core/util'
import type {
  AnnotId,
  AnnotOp,
  AnnotPatch,
  AnnotSpec,
  Box,
  CompressLevel,
  EditFailure,
  EditOp,
  ExportDpi,
  FieldValue,
  HistoryAction,
  ImageSpec,
  ImagesLayout,
  MergePart,
  Overlay,
  OverlayPosition,
  PageOp,
  PageSize,
  Point,
  ProtectSpec,
  Quad,
  Rgb,
  SaveFailure,
  TextLang
} from './types'

/**
 * Why an edit was refused; the client gets it as `{ name: 'EditError',
 * message: reason, index?, logged? }`. `index` is set by `replay`: the
 * action that failed. An edit that failed after it had begun is kept in the
 * history anyway (see HistoryAction's `failed`): then `logged` is true and
 * `index` is its place in the history.
 */
export class EditError extends Error {
  constructor(
    readonly reason: EditFailure,
    readonly index?: number,
    readonly logged?: true
  ) {
    super(reason)
    this.name = 'EditError'
  }
}

/**
 * Making or adopting the saved bytes failed; the client gets it as
 * `{ name: 'SaveError', message: reason }`, apart from an EditError.
 * `index`: for `replay-failed`, the action that failed.
 */
export class SaveError extends Error {
  constructor(
    readonly reason: SaveFailure,
    readonly index?: number
  ) {
    super(reason)
    this.name = 'SaveError'
  }
}

/** The longest comment or text an annotation may hold. */
export const MAX_TEXT = 10_000
const MAX_AUTHOR = 1_000
const MAX_INK_POINTS = 20_000
const MAX_QUADS = 20_000
const MAX_IMAGE_BYTES = 20 * 1024 * 1024
/** At most this many ops in a batch, and targets in a delete. */
export const MAX_BATCH = 500
const MAX_ID = 32
/** Any coordinate beyond this (in points) is not real geometry (see annots.ts). */
const MAX_COORD = 1e7
/** The end of the year 9999 (UTC), the last date a PDF date string can hold. */
const MAX_TIME = Date.UTC(9999, 11, 31, 23, 59, 59)

/** At most this many pages in a page op. */
const MAX_PAGES = 10_000
/** No `at` or `to` of a page op goes past this. */
const MAX_PAGE_INDEX = 100_000
/** The longest overlay text (each part of a header or footer). */
const MAX_OVERLAY_TEXT = 200
const MAX_DATE = 40

type SimpleOp = AnnotOp | PageOp

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const inRange = (x: unknown, lo: number, hi: number): x is number => isNum(x) && x >= lo && x <= hi
const isCoord = (x: unknown): x is number => inRange(x, -MAX_COORD, MAX_COORD)
/** How many values a multi-select list choice may carry. */
const MAX_CHOICES = 10_000
const isText = (x: unknown, max = MAX_TEXT): x is string => typeof x === 'string' && x.length <= max
const isPage = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0
const isId = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= MAX_ID
/** ms since epoch, up to the end of the year 9999. */
const isTime = (x: unknown): x is number => inRange(x, 0, MAX_TIME)
const isWidth = (x: unknown): x is number => inRange(x, 0.25, 50)
const isFontSize = (x: unknown): x is number => inRange(x, 6, 72)

/** A copy of an array of exactly `length` coordinates, or null. */
function coords(x: unknown, length: number): number[] | null {
  if (!Array.isArray(x) || x.length !== length) return null
  const out: number[] = []
  for (let i = 0; i < length; i++) {
    const v: unknown = x[i]
    if (!isCoord(v)) return null
    out.push(v)
  }
  return out
}

const point = (x: unknown): Point | null => coords(x, 2) as Point | null
const quad = (x: unknown): Quad | null => coords(x, 8) as Quad | null

function box(x: unknown): Box | null {
  const b = coords(x, 4)
  return b && b[2] > b[0] && b[3] > b[1] ? (b as Box) : null
}

function color(x: unknown): Rgb | null {
  if (!Array.isArray(x) || x.length !== 3) return null
  const out: number[] = []
  for (let i = 0; i < 3; i++) {
    const v: unknown = x[i]
    if (!inRange(v, 0, 1)) return null
    out.push(v)
  }
  return out as Rgb
}

/** Copies a non-empty array of up to `max` items made by `item`, or null. */
function list<T>(x: unknown, max: number, item: (v: unknown) => T | null): T[] | null {
  if (!Array.isArray(x) || x.length === 0 || x.length > max) return null
  const out: T[] = []
  for (let i = 0; i < x.length; i++) {
    const v = item(x[i])
    if (v === null) return null
    out.push(v)
  }
  return out
}

function strokes(x: unknown): Point[][] | null {
  let total = 0
  return list(x, MAX_INK_POINTS, (stroke) => {
    if (!Array.isArray(stroke)) return null
    total += stroke.length
    return total > MAX_INK_POINTS ? null : list(stroke, MAX_INK_POINTS, point)
  })
}

function spec(x: unknown): AnnotSpec | null {
  if (!isRecord(x)) return null
  switch (x.kind) {
    case 'highlight':
    case 'underline':
    case 'strikeout': {
      const quads = list(x.quads, MAX_QUADS, quad)
      const c = color(x.color)
      return quads && c ? { kind: x.kind, quads, color: c } : null
    }
    case 'note': {
      const at = point(x.at)
      const c = color(x.color)
      return at && c && isText(x.contents) ? { kind: 'note', at, color: c, contents: x.contents } : null
    }
    case 'freetext': {
      const rect = box(x.rect)
      const c = color(x.color)
      if (!(rect && c && isText(x.contents) && isFontSize(x.fontSize))) return null
      if (x.lang === undefined) return { kind: 'freetext', rect, contents: x.contents, fontSize: x.fontSize, color: c }
      return isTextLang(x.lang) ? { kind: 'freetext', rect, contents: x.contents, fontSize: x.fontSize, color: c, lang: x.lang } : null
    }
    case 'ink': {
      const s = strokes(x.strokes)
      const c = color(x.color)
      return s && c && isWidth(x.width) ? { kind: 'ink', strokes: s, color: c, width: x.width } : null
    }
    case 'rect':
    case 'ellipse': {
      const rect = box(x.rect)
      const c = color(x.color)
      return rect && c && isWidth(x.width) ? { kind: x.kind, rect, color: c, width: x.width } : null
    }
    case 'line':
    case 'arrow': {
      const from = point(x.from)
      const to = point(x.to)
      const c = color(x.color)
      return from && to && c && isWidth(x.width) ? { kind: x.kind, from, to, color: c, width: x.width } : null
    }
    case 'stamp': {
      const rect = box(x.rect)
      const ok = x.image instanceof Uint8Array && x.image.length > 0 && x.image.length <= MAX_IMAGE_BYTES
      return rect && ok ? { kind: 'stamp', rect, image: x.image as Uint8Array } : null
    }
    default:
      return null
  }
}

const isTextLang = (x: unknown): x is TextLang => x === 'zh-Hans'

function patch(x: unknown): AnnotPatch | null {
  if (!isRecord(x)) return null
  const out: AnnotPatch = {}
  if (x.color !== undefined) {
    const c = color(x.color)
    if (!c) return null
    out.color = c
  }
  if (x.width !== undefined) {
    if (!isWidth(x.width)) return null
    out.width = x.width
  }
  if (x.contents !== undefined) {
    if (!isText(x.contents)) return null
    out.contents = x.contents
  }
  if (x.lang !== undefined) {
    if (!isTextLang(x.lang) || out.contents === undefined) return null
    out.lang = x.lang
  }
  if (x.fontSize !== undefined) {
    if (!isFontSize(x.fontSize)) return null
    out.fontSize = x.fontSize
  }
  if (x.line !== undefined) {
    const line = Array.isArray(x.line) && x.line.length === 2 ? list(x.line, 2, point) : null
    if (!line) return null
    out.line = [line[0], line[1]]
  }
  return Object.keys(out).length > 0 ? out : null
}

function fieldValue(x: unknown): FieldValue | null {
  if (!isRecord(x)) return null
  switch (x.kind) {
    case 'text':
      if (!isText(x.text)) return null
      if (x.lang === undefined) return { kind: 'text', text: x.text }
      return isTextLang(x.lang) ? { kind: 'text', text: x.text, lang: x.lang } : null
    case 'toggle':
      return { kind: 'toggle' }
    case 'choice': {
      if (!isText(x.value)) return null
      if (x.values === undefined) return { kind: 'choice', value: x.value }
      const values = Array.isArray(x.values) && x.values.length <= MAX_CHOICES && x.values.every((v) => isText(v)) ? (x.values as string[]) : null
      return values ? { kind: 'choice', value: x.value, values: [...values] } : null
    }
    default:
      return null
  }
}

function target(x: unknown): { page: number; id: AnnotId } | null {
  return isRecord(x) && isPage(x.page) && isId(x.id) ? { page: x.page, id: x.id } : null
}

function annotOp(x: unknown): AnnotOp | null {
  if (!isRecord(x)) return null
  switch (x.type) {
    case 'create': {
      const s = spec(x.spec)
      return s && isPage(x.page) && isText(x.author, MAX_AUTHOR) && isTime(x.at)
        ? { type: 'create', page: x.page, spec: s, author: x.author, at: x.at }
        : null
    }
    case 'update': {
      const p = patch(x.patch)
      return p && isPage(x.page) && isId(x.id) && isTime(x.at) ? { type: 'update', page: x.page, id: x.id, patch: p, at: x.at } : null
    }
    case 'move':
      return isPage(x.page) && isId(x.id) && isCoord(x.dx) && isCoord(x.dy) && isTime(x.at)
        ? { type: 'move', page: x.page, id: x.id, dx: x.dx, dy: x.dy, at: x.at }
        : null
    case 'resize': {
      const rect = box(x.rect)
      return rect && isPage(x.page) && isId(x.id) && isTime(x.at) ? { type: 'resize', page: x.page, id: x.id, rect, at: x.at } : null
    }
    case 'delete': {
      const targets = list(x.targets, MAX_BATCH, target)
      return targets ? { type: 'delete', targets } : null
    }
    case 'field': {
      const value = fieldValue(x.value)
      return value && isPage(x.page) && isId(x.id) ? { type: 'field', page: x.page, id: x.id, value } : null
    }
    default:
      return null
  }
}

/** 1..10 000 page numbers, strictly ascending (so no repeats). */
function pageList(x: unknown): number[] | null {
  const pages = list(x, MAX_PAGES, (v) => (isPage(v) ? v : null))
  if (!pages) return null
  for (let i = 1; i < pages.length; i++) if (pages[i] <= pages[i - 1]) return null
  return pages
}

const isPageIndex = (x: unknown): x is number => Number.isSafeInteger(x) && inRange(x, 0, MAX_PAGE_INDEX)
const isStart = (x: unknown): x is number => Number.isSafeInteger(x) && inRange(x, 1, 99_999)
/** A `SourceId`: 64 lowercase hex digits. */
export const isSourceId = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)
/**
 * Whether built-in Helvetica (the overlay font for Latin text) can draw
 * `text`: U+0020..U+017F (Latin, Turkish included) but DEL and the C1
 * controls (U+007F..U+009F, no glyph), plus – — ‘ ’ “ ” • … € ™. No length
 * check, no normalization.
 */
export function isHelveticaText(text: string): boolean {
  return /^[\u0020-\u007e\u00a0-\u017f\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac\u2122]*$/.test(text)
}

const HAN = /[\u3400-\u4dbf\u4e00-\u9fff]/

/** Whether `text` has a Han character: without one nothing is drawn as Chinese (`chineseText`). */
export const hasHan = (text: string): boolean => HAN.test(text)
const HAN_ALL = /[\u3400-\u4dbf\u4e00-\u9fff]/g
const KANA = /[\u3040-\u30ff\u31f0-\u31ff\uff66-\uff9f]/
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\uffa0-\uffdc]/

/**
 * The characters of Shift_JIS as the Web reads it (JIS X 0208 with the NEC
 * and IBM extensions): the kanji MuPDF's Japanese font (Adobe-Japan1) has
 * for sure. Made on first use (about 10 ms). Null where the runtime has
 * no Shift_JIS decoder (a build with small ICU): every character then
 * counts as one the Japanese font has, so Han text is drawn as in 1.0.0
 * unless the edit or the document says Chinese.
 */
let jisCharacters: Set<string> | null | undefined
function jis(): Set<string> | null {
  if (jisCharacters !== undefined) return jisCharacters
  let decoder: TextDecoder
  try {
    decoder = new TextDecoder('shift_jis')
  } catch {
    jisCharacters = null
    return null
  }
  const set = new Set<string>()
  const pair = new Uint8Array(2)
  for (let lead = 0x81; lead <= 0xfc; lead++) {
    if (lead >= 0xa0 && lead < 0xe0) continue
    for (let trail = 0x40; trail <= 0xfc; trail++) {
      if (trail === 0x7f) continue
      pair[0] = lead
      pair[1] = trail
      const c = decoder.decode(pair)
      if (c.length === 1 && c !== '\ufffd') set.add(c)
    }
  }
  jisCharacters = set
  return set
}

/** Whether `text` has a Han character MuPDF's Japanese font may lack (one outside Shift_JIS: 这, 简, 测 and the like). */
export function lacksJapaneseGlyphs(text: string): boolean {
  const known = jis()
  if (!known) return false
  for (const [c] of text.matchAll(HAN_ALL)) if (!known.has(c)) return true
  return false
}

/**
 * Whether free text or a field value `text` (NFC) is drawn as Chinese
 * (Adobe-GB1, Microsoft YaHei) in a document whose language is `docLang`
 * ('' when it has none), the edit saying `lang`. Han text without Hangul
 * is Chinese when it has characters Japanese fonts lack; else, without
 * kana and in a document that is not Japanese or Korean, when the edit
 * says so (a Chinese interface) or the document is Chinese. Everything
 * else is drawn as MuPDF draws it, as in 1.0.0: kanji-only text such as a
 * name stays Japanese.
 */
export function chineseText(text: string, lang: TextLang | undefined, docLang: string): boolean {
  if (!HAN.test(text) || HANGUL.test(text)) return false
  if (lacksJapaneseGlyphs(text)) return true
  if (KANA.test(text) || /^(ja|ko)\b/i.test(docLang)) return false
  return lang === 'zh-Hans' || /^zh\b/i.test(docLang)
}

/**
 * What overlay text may hold, after NFC: what Helvetica draws, Latin
 * Extended-B and Additional (Vietnamese), Azerbaijani ə, Greek, Cyrillic,
 * General Punctuation (but the zero-width and direction marks, the line and
 * paragraph separators and the invisible format characters U+2060..U+206F),
 * CJK Symbols and Punctuation, Hiragana, Katakana, Hangul Compatibility
 * Jamo, CJK Unified Ideographs, Hangul Syllables, Halfwidth and Fullwidth
 * Forms. Not combining marks: those NFC cannot fold into a letter are
 * refused, like right-to-left and other scripts that need shaping, and emoji;
 * so are the combining marks inside those blocks (Cyrillic U+0483..U+0489,
 * the ideographic tone marks U+302A..U+302F, the kana voicing marks
 * U+3099..U+309A) once NFC has folded what it can.
 */
const OVERLAY_TEXT =
  /^[\u0020-\u007e\u00a0-\u024f\u0259\u0370-\u03ff\u0400-\u0482\u048a-\u04ff\u1e00-\u1eff\u2000-\u200a\u2010-\u2027\u202f-\u205f\u20ac\u2122\u3000-\u3029\u3030-\u3098\u309b-\u30ff\u3130-\u318f\u4e00-\u9fff\uac00-\ud7a3\uff00-\uffef]*$/

/**
 * Whether `text` may be stamped as overlay text (see OVERLAY_TEXT): checked
 * in its NFC form, which is what is drawn. No length check.
 */
export function isOverlayText(text: string): boolean {
  return OVERLAY_TEXT.test(text.normalize('NFC'))
}

/**
 * The texts of `overlay` whose characters are drawn as they are: a
 * watermark's text, a header or footer's parts and, when a part uses
 * `{date}`, its date. Page numbers have none (only digits and " / ").
 */
export function overlayTexts(overlay: Overlay): string[] {
  switch (overlay.kind) {
    case 'watermark':
      return [overlay.text]
    case 'page-numbers':
      return []
    case 'header-footer': {
      const parts = [overlay.left, overlay.center, overlay.right]
      return parts.some((part) => part.includes('{date}')) ? [...parts, overlay.date] : parts
    }
  }
}

/** Overlay text up to `max` characters that passes `isOverlayText`, in its NFC form; null otherwise. */
function overlayText(x: unknown, max = MAX_OVERLAY_TEXT): string | null {
  if (typeof x !== 'string' || x.length > max) return null
  const text = x.normalize('NFC')
  return text.length <= max && OVERLAY_TEXT.test(text) ? text : null
}
const isOverlaySize = (x: unknown): x is number => inRange(x, 6, 36)

const POSITIONS: ReadonlySet<unknown> = new Set<OverlayPosition>([
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right'
])

function pageSize(x: unknown): PageSize | null {
  return isRecord(x) && inRange(x.width, 36, 14_400) && inRange(x.height, 36, 14_400) ? { width: x.width, height: x.height } : null
}

function overlay(x: unknown): Overlay | null {
  if (!isRecord(x)) return null
  const c = color(x.color)
  if (!c) return null
  switch (x.kind) {
    case 'watermark': {
      const text = overlayText(x.text)
      return text && inRange(x.size, 8, 200) && inRange(x.opacity, 0.05, 1) && inRange(x.angle, -180, 180)
        ? { kind: 'watermark', text, size: x.size, opacity: x.opacity, angle: x.angle, color: c }
        : null
    }
    case 'page-numbers':
      return (x.format === 'n' || x.format === 'n-of-total') && POSITIONS.has(x.position) && isStart(x.start) && isOverlaySize(x.size)
        ? { kind: 'page-numbers', format: x.format, position: x.position as OverlayPosition, start: x.start, size: x.size, color: c }
        : null
    case 'header-footer': {
      const left = overlayText(x.left)
      const center = overlayText(x.center)
      const right = overlayText(x.right)
      const date = overlayText(x.date, MAX_DATE)
      return left !== null &&
        center !== null &&
        right !== null &&
        date !== null &&
        (left + center + right).length > 0 &&
        (x.place === 'header' || x.place === 'footer') &&
        isOverlaySize(x.size) &&
        isStart(x.start)
        ? { kind: 'header-footer', place: x.place, left, center, right, size: x.size, color: c, start: x.start, date }
        : null
    }
    default:
      return null
  }
}

function pageOp(x: unknown): PageOp | null {
  if (!isRecord(x)) return null
  switch (x.type) {
    case 'rotate-pages': {
      const pages = pageList(x.pages)
      return pages && (x.by === 90 || x.by === 180 || x.by === 270) ? { type: 'rotate-pages', pages, by: x.by } : null
    }
    case 'delete-pages': {
      const pages = pageList(x.pages)
      return pages ? { type: 'delete-pages', pages } : null
    }
    case 'move-pages': {
      const pages = pageList(x.pages)
      return pages && isPageIndex(x.to) ? { type: 'move-pages', pages, to: x.to } : null
    }
    case 'insert-blank': {
      const size = pageSize(x.size)
      return size && isPageIndex(x.at) ? { type: 'insert-blank', at: x.at, size } : null
    }
    case 'insert-pdf': {
      const pages = pageList(x.pages)
      return pages && isPageIndex(x.at) && isSourceId(x.source) ? { type: 'insert-pdf', at: x.at, source: x.source, pages } : null
    }
    case 'overlay': {
      const pages = pageList(x.pages)
      const o = overlay(x.overlay)
      if (!pages || !o) return null
      // A font only for text Helvetica cannot draw, and then always one:
      // Latin text keeps being stamped exactly as before.
      const helvetica = overlayTexts(o).every(isHelveticaText)
      if (x.font === undefined) return helvetica ? { type: 'overlay', pages, overlay: o } : null
      return !helvetica && isOverlayFontId(x.font) ? { type: 'overlay', pages, overlay: o, font: x.font } : null
    }
    default:
      return null
  }
}

const simpleOp = (x: unknown): SimpleOp | null => annotOp(x) ?? pageOp(x)

/**
 * A deep shape check that rebuilds the op from the checked fields only:
 * finite numbers, colours 0..1, `width` 0.25..50, `fontSize` 6..72, texts up
 * to 10 000 characters (authors 1 000), up to 20 000 ink points, images up
 * to 20 MB, batches of 1..500 annotation ops (no batches, no page ops).
 * Page ops: 1..10 000 page numbers, strictly ascending; `at`/`to` 0..100 000;
 * page sizes 36..14 400; overlay texts up to 200 characters that pass
 * `isOverlayText` (kept in their NFC form), with a `font` exactly when
 * Helvetica cannot draw them. Null when anything is off. Whether the target
 * (or the page) exists is for the engine to say.
 */
export function canonicalOp(x: unknown): EditOp | null {
  if (!isRecord(x) || x.type !== 'batch') return simpleOp(x)
  const ops = list(x.ops, MAX_BATCH, annotOp)
  return ops ? { type: 'batch', ops } : null
}

export function isEditOp(x: unknown): x is EditOp {
  return canonicalOp(x) !== null
}

/** Like `canonicalOp`, for one entry of a recorded history. */
export function canonicalAction(x: unknown): HistoryAction | null {
  if (!isRecord(x)) return null
  if (x.kind === 'undo' || x.kind === 'redo') return { kind: x.kind }
  if (x.kind !== 'op') return null
  const op = canonicalOp(x.op)
  if (!op) return null
  if (x.failed === true) {
    return Array.isArray(x.created) && x.created.length === 0 ? { kind: 'op', op, created: [], failed: true } : null
  }
  if (x.failed !== undefined) return null
  const created = Array.isArray(x.created) && x.created.length === 0 ? [] : list(x.created, MAX_BATCH, (v) => (isId(v) ? v : null))
  return created ? { kind: 'op', op, created } : null
}

export function isHistoryAction(x: unknown): x is HistoryAction {
  return canonicalAction(x) !== null
}

/** The largest file the app reads or writes: MAX_FILE_BYTES of src/main/files.ts. */
export const MAX_FILE_BYTES = 512 * 1024 ** 2

/** The pages of a new file tool: like a page op's, 1..10 000 page numbers, strictly ascending; null otherwise. */
export const canonicalPages = (x: unknown): number[] | null => pageList(x)

/** No more pages than this in all the groups of a split together. */
const MAX_SPLIT_PAGES = 100_000

/** 1..10 000 groups for a split, each like `canonicalPages`, 100 000 pages at most in all; null otherwise. */
export function canonicalGroups(x: unknown): number[][] | null {
  let total = 0
  return list(x, MAX_PAGES, (group) => {
    const pages = pageList(group)
    if (!pages) return null
    total += pages.length
    return total > MAX_SPLIT_PAGES ? null : pages
  })
}

export const isCompressLevel = (x: unknown): x is CompressLevel => x === 'low' || x === 'medium' || x === 'high'

const MAX_PASSWORD = 64

/**
 * A password for a new file: 1..64 characters (code points), no comma (MuPDF
 * splits its save options at commas [KS-7]) and no control character (the
 * options go to C as one string, which a NUL would cut short).
 */
const isPassword = (x: unknown): x is string =>
  typeof x === 'string' && x.length > 0 && [...x].length <= MAX_PASSWORD && !/[,\u0000-\u001f\u007f]/.test(x)

/** A copy of a `ProtectSpec` with exactly its fields, or null: see `ProtectSpec` and `isPassword`. */
export function canonicalProtect(x: unknown): ProtectSpec | null {
  if (!isRecord(x) || !isPassword(x.user) || !isPassword(x.owner) || x.user === x.owner || !isRecord(x.allow)) return null
  const { print, copy, annotate, form, pages } = x.allow
  const flags = [print, copy, annotate, form, pages]
  if (!flags.every((flag) => typeof flag === 'boolean')) return null
  return {
    user: x.user,
    owner: x.owner,
    allow: { print: print as boolean, copy: copy as boolean, annotate: annotate as boolean, form: form as boolean, pages: pages as boolean }
  }
}

/** How many parts a merge takes. */
const MIN_MERGE = 2
const MAX_MERGE = 50
/** The longest merge part title (a file name). */
const MAX_TITLE = 1_000

/** A document id as the tabs make them (a UUID), with room to spare. */
const isDocId = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 200

/**
 * A copy of 2..50 merge parts, each with a title of up to 1 000 characters
 * and either a document id or non-empty bytes (the very array, not a copy),
 * the bytes MAX_FILE_BYTES at most in all; null otherwise.
 */
export function canonicalMergeParts(x: unknown): MergePart[] | null {
  if (!Array.isArray(x) || x.length < MIN_MERGE) return null
  let total = 0
  return list(x, MAX_MERGE, (part): MergePart | null => {
    if (!isRecord(part) || !isText(part.title, MAX_TITLE)) return null
    if (part.bytes instanceof Uint8Array && part.docId === undefined) {
      total += part.bytes.length
      return part.bytes.length > 0 && total <= MAX_FILE_BYTES ? { title: part.title, bytes: part.bytes } : null
    }
    return isDocId(part.docId) && part.bytes === undefined ? { title: part.title, docId: part.docId } : null
  })
}

/** The largest file an export writes; the one value main checks too. */
export { MAX_EXPORT_BYTES } from '../core/limits'

/** The resolutions a page can be turned into an image at, ascending. */
export const EXPORT_DPIS: readonly ExportDpi[] = [72, 150, 300, 600]

/**
 * The most pixels one page image may have (≈ 225 MB as an RGB pixmap, well
 * within MuPDF's 2 GiB of WASM memory with the encoded copy); A3 at 600 DPI
 * (69.6 MP) fits.
 */
export const MAX_EXPORT_PIXELS = 75_000_000

/** The pixel size MuPDF draws a page of `size` (points, /Rotate applied) at `dpi`. */
export function exportPixelSize(size: PageSize, dpi: number): { width: number; height: number } {
  const pixels = (points: number): number => Math.ceil((points * dpi) / 72 - 1e-3)
  return { width: pixels(size.width), height: pixels(size.height) }
}

/** Whether a page of `size` drawn at `dpi` stays within MAX_EXPORT_PIXELS. */
export function fitsExport(size: PageSize, dpi: number): boolean {
  const { width, height } = exportPixelSize(size, dpi)
  const pixels = width * height
  return Number.isFinite(pixels) && pixels <= MAX_EXPORT_PIXELS
}

const MIN_QUALITY = 60
const MAX_QUALITY = 95

/** A checked copy of an `ImageSpec`: png or jpg, a DPI of EXPORT_DPIS, a whole quality of 60..95; null otherwise. */
export function canonicalImageSpec(x: unknown): ImageSpec | null {
  if (!isRecord(x)) return null
  const { format, dpi, quality } = x
  if (format !== 'png' && format !== 'jpg') return null
  if (!EXPORT_DPIS.includes(dpi as ExportDpi)) return null
  if (!Number.isInteger(quality) || (quality as number) < MIN_QUALITY || (quality as number) > MAX_QUALITY) return null
  return { format, dpi: dpi as ExportDpi, quality: quality as number }
}

/** The most images one PDF is built from. */
export const MAX_IMAGES = 100

/**
 * The most bytes the images of one PDF may have in all. This limits the
 * input and the output (WASM memory holds the files, the objects made of
 * them and the new PDF: about three times this); what an image takes once
 * decoded is limited by MAX_IMAGE_PIXELS (core/limits.ts) per image.
 */
export const MAX_IMAGES_BYTES = 256 * 1024 ** 2

/** A checked copy of an `ImagesLayout`; null otherwise. */
export function canonicalImagesLayout(x: unknown): ImagesLayout | null {
  if (!isRecord(x)) return null
  const { page, margin } = x
  if (page !== 'image' && page !== 'a4' && page !== 'letter') return null
  if (margin !== 'none' && margin !== 'small') return null
  return { page, margin }
}

/**
 * The images to build a PDF from: 1..MAX_IMAGES non-empty byte arrays (the
 * very arrays, not copies), MAX_IMAGES_BYTES at most in all; null otherwise.
 */
export function canonicalImages(x: unknown): Uint8Array[] | null {
  let total = 0
  return list(x, MAX_IMAGES, (bytes) => {
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) return null
    total += bytes.length
    return total <= MAX_IMAGES_BYTES ? bytes : null
  })
}

/**
 * `op` with its free text and text field values of Han characters marked
 * Chinese ('zh-Hans', see TextLang) when the interface language
 * `uiLang` is Chinese; `op` itself otherwise. The mark goes into the edit,
 * so that a replay (a save, auto-recovery) draws it the same in any
 * interface language.
 */
export function withTextLanguage(op: EditOp, uiLang: string): EditOp {
  if (!/^zh\b/i.test(uiLang)) return op
  const mark = (text: string): boolean => HAN.test(text)
  switch (op.type) {
    case 'batch': {
      const ops = op.ops.map((o) => withTextLanguage(o, uiLang)) as typeof op.ops
      return ops.some((o, i) => o !== op.ops[i]) ? { ...op, ops } : op
    }
    case 'create':
      return op.spec.kind === 'freetext' && mark(op.spec.contents) ? { ...op, spec: { ...op.spec, lang: 'zh-Hans' } } : op
    case 'update':
      return op.patch.contents !== undefined && mark(op.patch.contents) ? { ...op, patch: { ...op.patch, lang: 'zh-Hans' } } : op
    case 'field':
      return op.value.kind === 'text' && mark(op.value.text) ? { ...op, value: { ...op.value, lang: 'zh-Hans' } } : op
    default:
      return op
  }
}
