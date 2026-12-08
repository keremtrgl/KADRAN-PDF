// New files made from PDF bytes: merge, extract, split, compress and
// protect. Every function opens what it is given afresh, plainly (never with
// PdfCore's loadEveryObject, so 'garbage' keeps every stream [KS-3]; compact
// and deduplicate are never used) and returns new bytes of its own; what it
// is given does not change. Like core.ts, free of DOM and Node imports.
// Page indices are 0-based.
import * as mupdf from 'mupdf'
import { isFatal } from './annots'
import { canonicalProtect, EditError } from './ops'
import { dropStrayTree, insertFrom } from './pages'
import type { CompressLevel, OutlineItem, ProtectSpec } from './types'

// As in core.ts: MuPDF's warnings are not wanted on the console.
mupdf.setLog(() => {})

/** Saves `doc` with `options`; the bytes are copied out of WASM memory. */
function saveBytes(doc: mupdf.PDFDocument, options: string): Uint8Array {
  const buffer = doc.saveToBuffer(options)
  try {
    return buffer.asUint8Array().slice()
  } finally {
    buffer.destroy()
  }
}

/**
 * Saves new document `dst` with 'garbage,compress', after `dropStrayTree`:
 * no page, page tree or catalog of a source can hide in the file, whatever
 * reached one.
 */
function saveNew(dst: mupdf.PDFDocument): Uint8Array {
  dropStrayTree(dst)
  return saveBytes(dst, 'garbage,compress')
}

/**
 * Opens `bytes` for `use`, with `password` when they need one, then releases
 * them. `auth` is what `authenticatePassword` returned (0 when no password
 * was needed; bit 4 is the owner password). Bytes that need a password
 * `password` does not give refuse with EditError 'not-permitted'.
 */
function withOpened<T>(bytes: Uint8Array, password: string | undefined, use: (doc: mupdf.PDFDocument, auth: number) => T): T {
  const opened = mupdf.Document.openDocument(bytes, 'application/pdf')
  try {
    let auth = 0
    if (opened.needsPassword()) {
      auth = password === undefined ? 0 : opened.authenticatePassword(password)
      if (auth === 0) throw new EditError('not-permitted')
    }
    const pdf = opened.asPDF()
    if (!pdf) throw new EditError('invalid')
    return use(pdf, auth)
  } finally {
    opened.destroy()
  }
}

/** A PDF to take pages from, read once. */
interface Input {
  /** Its bytes, decrypted when it was encrypted: what `insertFrom` opens. */
  plain: Uint8Array
  pageCount: number
  outline: OutlineItem[]
  /** Opened with the owner password, or its owner restricts nothing (see `DocInfo.permissions`). */
  owner: boolean
}

function readInput(bytes: Uint8Array, password: string | undefined): Input {
  return withOpened(bytes, password, (doc, auth) => {
    const granted = (['print', 'copy', 'annotate', 'form', 'assemble', 'edit'] as const).every((p) => doc.hasPermission(p))
    return {
      plain: doc.getMetaData('encryption') === 'None' ? bytes : saveBytes(doc, 'decrypt'),
      pageCount: doc.countPages(),
      outline: readOutline(doc),
      owner: (auth & 4) !== 0 || granted
    }
  })
}

type MupdfOutline = NonNullable<ReturnType<mupdf.Document['loadOutline']>>

/** The outline of `doc`; an outline MuPDF cannot read (a cycle, say) is none. */
function readOutline(doc: mupdf.PDFDocument): OutlineItem[] {
  const convert = (items: MupdfOutline): OutlineItem[] =>
    items.map((item) => ({
      title: item.title ?? '',
      page: item.page !== undefined && item.page >= 0 ? item.page : null,
      children: item.down ? convert(item.down) : []
    }))
  try {
    return convert(doc.loadOutline() ?? [])
  } catch (e) {
    if (isFatal(e)) throw e
    return []
  }
}

/** How deep `buildOutline` follows children; deeper ones are left out. */
const MAX_OUTLINE_DEPTH = 64

/**
 * Writes the outline `items` into `doc`, a document without one, each item
 * going to page `mapPage(item.page)` of `doc` (top of the page, the zoom
 * kept). An item whose page maps to null, or that has none, comes without a
 * target; one that has no target and no children left either is left out.
 * Built with MuPDF's outline iterator: `insert` leaves it behind the new
 * item, `prev` + `down` go into that item's (empty) children, `up` + `next`
 * come back behind it. Items are written closed.
 */
export function buildOutline(doc: mupdf.PDFDocument, items: OutlineItem[], mapPage: (page: number) => number | null): void {
  const place = (list: OutlineItem[], depth: number): OutlineItem[] => {
    const kept: OutlineItem[] = []
    for (const item of list) {
      const page = item.page === null ? null : mapPage(item.page)
      const children = depth < MAX_OUTLINE_DEPTH ? place(item.children, depth + 1) : []
      if (page !== null || children.length > 0) kept.push({ title: item.title, page, children })
    }
    return kept
  }
  const placed = place(items, 0)
  if (placed.length === 0) return
  const iterator = doc.outlineIterator()
  const write = (list: OutlineItem[]): void => {
    for (const item of list) {
      const uri =
        item.page === null
          ? undefined
          : doc.formatLinkURI({ type: 'XYZ', chapter: 0, page: item.page, x: 0, y: 0, width: 0, height: 0, zoom: 0 })
      iterator.insert({ title: item.title, uri, open: false })
      if (item.children.length === 0) continue
      iterator.prev()
      iterator.down()
      write(item.children)
      iterator.up()
      iterator.next()
    }
  }
  try {
    write(placed)
  } finally {
    iterator.destroy()
  }
}

/** `items` with every target moved on by `by` pages. */
function shifted(items: OutlineItem[], by: number): OutlineItem[] {
  return items.map((item) => ({
    title: item.title,
    page: item.page === null ? null : item.page + by,
    children: shifted(item.children, by)
  }))
}

const range = (count: number): number[] => Array.from({ length: count }, (_, i) => i)

/**
 * A new PDF of the parts one after the other, each opened with its
 * `password` when it needs one, with all its pages, notes, links and
 * fields (a field whose name an earlier part took is renamed `name (2)`,
 * see `insertFrom`). The outline has one item per part, `title` going to its
 * first page, with the part's own outline under it. A part that needs a
 * password it is not given, or whose owner restricts anything and that was
 * not opened with the owner password, is refused (EditError 'not-permitted').
 */
export function mergeFiles(parts: { title: string; bytes: Uint8Array; password?: string }[]): Uint8Array {
  const dst = new mupdf.PDFDocument()
  try {
    const names = new Set<string>()
    const outline: OutlineItem[] = []
    for (const part of parts) {
      const input = readInput(part.bytes, part.password)
      if (!input.owner) throw new EditError('not-permitted')
      const at = dst.countPages()
      insertFrom(dst, input.plain, range(input.pageCount), at, names)
      outline.push({ title: part.title, page: input.pageCount > 0 ? at : null, children: shifted(input.outline, at) })
    }
    buildOutline(dst, outline, (page) => page)
    return saveNew(dst)
  } finally {
    dst.destroy()
  }
}

/**
 * A new PDF of pages `pages` (in this order, no repeats) of `input`, with
 * their notes, links and fields, and the outline items that go to them (see
 * `buildOutline`); encrypted with `protect` when given (`protectFile`).
 * A page that is not one of `input`'s refuses with EditError 'invalid'.
 */
function extractFrom(input: Input, pages: number[], protect: ProtectSpec | null): Uint8Array {
  const bad = pages.some((page) => !Number.isInteger(page) || page < 0 || page >= input.pageCount)
  if (pages.length === 0 || bad || new Set(pages).size !== pages.length) throw new EditError('invalid')
  const places = new Map(pages.map((page, k) => [page, k]))
  const dst = new mupdf.PDFDocument()
  let bytes: Uint8Array
  try {
    insertFrom(dst, input.plain, pages, 0, new Set())
    buildOutline(dst, input.outline, (page) => places.get(page) ?? null)
    bytes = saveNew(dst)
  } finally {
    dst.destroy()
  }
  return protect ? protectFile(bytes, undefined, protect) : bytes
}

/**
 * Pages `pages` of `bytes` (opened with `password` when they need one) as a
 * new PDF, see `extractFrom`. It is not encrypted unless `protect` is given
 * [KS-4]: MuPDF cannot carry the original encryption over to a new document.
 */
export function extractPages(bytes: Uint8Array, password: string | undefined, pages: number[], protect: ProtectSpec | null): Uint8Array {
  return extractFrom(readInput(bytes, password), pages, protect)
}

/** One new PDF for each group of pages, as `extractPages` makes it; the input is read once. */
export function splitFile(bytes: Uint8Array, password: string | undefined, groups: number[][], protect: ProtectSpec | null): Uint8Array[] {
  const input = readInput(bytes, password)
  return groups.map((pages) => extractFrom(input, pages, protect))
}

/** JPEG quality and the longest side, in pixels, of a recompressed image. */
interface ImageSettings {
  quality: number
  maxSide: number
}

const IMAGE_SETTINGS: Record<CompressLevel, ImageSettings | null> = {
  low: null,
  medium: { quality: 75, maxSide: 2400 },
  high: { quality: 55, maxSide: 1200 }
}

/**
 * `bytes` (opened with `password` when they need one) saved again with
 * compressed streams, fonts and object streams; at `medium` and `high` the
 * images are recompressed first (`recompressImages`). An encrypted file
 * stays encrypted with the same passwords and permissions ('garbage' keeps
 * the encryption). The result may be no smaller than `bytes`; the caller
 * compares.
 */
export function compressFile(bytes: Uint8Array, password: string | undefined, level: CompressLevel): Uint8Array {
  return withOpened(bytes, password, (doc) => {
    const settings = IMAGE_SETTINGS[level]
    if (settings) recompressImages(doc, settings)
    return saveBytes(doc, 'garbage,compress,compress-fonts,objstms')
  })
}

/** Whether stream dictionary `dict` is an image XObject. */
function isImage(dict: mupdf.PDFObject): boolean {
  const subtype = dict.get('Subtype')
  try {
    return subtype.isName() && subtype.asName() === 'Image'
  } finally {
    subtype.destroy()
  }
}

/**
 * Recompresses, as JPEG, every image of `doc` that is safe to: one with a
 * soft mask, a mask, /Decode or /SMaskInData, a stencil mask (/ImageMask
 * true), the mask of another image, or with pixels that are not plain grey
 * or RGB without alpha, is left alone; so is one MuPDF cannot decode. An
 * image whose longest side is over `maxSide` is scaled down to it, none is
 * scaled up; the JPEG replaces the image only when it is smaller.
 */
function recompressImages(doc: mupdf.PDFDocument, settings: ImageSettings): void {
  const images: number[] = []
  /** The images other images use as /SMask or /Mask. */
  const masks = new Set<number>()
  const count = doc.countObjects()
  for (let num = 1; num < count; num++) {
    const ref = doc.newIndirect(num)
    try {
      // Only the reference tells a stream: its resolved dictionary never does.
      if (!ref.isStream()) continue
      const dict = ref.resolve()
      try {
        if (!isImage(dict)) continue
        images.push(num)
        for (const key of ['SMask', 'Mask']) {
          const mask = dict.get(key)
          if (mask.isIndirect()) masks.add(mask.asIndirect())
          mask.destroy()
        }
      } finally {
        dict.destroy()
      }
    } catch (e) {
      // An object MuPDF cannot read is left as it is.
      if (isFatal(e)) throw e
    } finally {
      ref.destroy()
    }
  }
  for (const num of images) {
    if (masks.has(num)) continue
    try {
      recompressImage(doc, num, settings)
    } catch (e) {
      // An image MuPDF cannot decode or encode stays as it was.
      if (isFatal(e)) throw e
    }
  }
}

/** Whether `dict` has `key` with a value (a null is none); `/ImageMask` only counts when true. */
function holds(dict: mupdf.PDFObject, key: string): boolean {
  const value = dict.get(key)
  try {
    if (key === 'ImageMask') return value.isBoolean() && value.asBoolean()
    return !value.isNull()
  } finally {
    value.destroy()
  }
}

/** Recompresses image object `num` of `doc` when that is safe and makes it smaller (see `recompressImages`). */
function recompressImage(doc: mupdf.PDFDocument, num: number, { quality, maxSide }: ImageSettings): void {
  const held: { destroy(): void }[] = []
  try {
    const ref = doc.newIndirect(num)
    held.push(ref)
    const dict = ref.resolve()
    held.push(dict)
    if (['ImageMask', 'SMask', 'Mask', 'Decode', 'SMaskInData'].some((key) => holds(dict, key))) return
    const image = doc.loadImage(ref)
    held.push(image)
    const pixmap = image.toPixmap()
    held.push(pixmap)
    const space = pixmap.getColorSpace()
    if (space) held.push(space)
    if (!space || pixmap.getAlpha() !== 0 || !(space.isGray() || space.isRGB())) return
    const components = space.getNumberOfComponents()
    if (components !== 1 && components !== 3) return
    const width = pixmap.getWidth()
    const height = pixmap.getHeight()
    const scale = Math.min(1, maxSide / Math.max(width, height))
    const newWidth = Math.max(1, Math.round(width * scale))
    const newHeight = Math.max(1, Math.round(height * scale))
    let pixels = pixmap
    if (scale < 1) {
      pixels = pixmap.warp(
        [
          [0, 0],
          [width, 0],
          [width, height],
          [0, height]
        ],
        newWidth,
        newHeight
      )
      held.push(pixels)
    }
    const jpeg = pixels.asJPEG(quality, false)
    const raw = ref.readRawStream()
    const rawLength = raw.getLength()
    raw.destroy()
    if (jpeg.length >= rawLength) return
    ref.writeRawStream(jpeg)
    const names = [doc.newName('DCTDecode'), doc.newName(components === 1 ? 'DeviceGray' : 'DeviceRGB')]
    held.push(...names)
    dict.put('Filter', names[0])
    dict.put('ColorSpace', names[1])
    // put() hands back the numbers it wrapped as PDFObjects.
    held.push(dict.put('Width', newWidth), dict.put('Height', newHeight), dict.put('BitsPerComponent', 8))
    for (const key of ['DecodeParms', 'Decode', 'DL']) dict.delete(key)
  } finally {
    for (const obj of held.reverse()) obj.destroy()
  }
}

/** Sets bit `n` (1-based, PDF 32000-1 table 22) of `value`. */
const withBit = (value: number, n: number): number => value | (1 << (n - 1))

/**
 * The /P value for `allow`, as PDF 32000-1 table 22 numbers the bits: print
 * 3 and 12 (high quality), copy 5, annotate 6, form 9, pages 4 (change) and
 * 11 (assemble). Bits 1-2 are clear, 7-8 and 13-32 set; bit 10 is not
 * granted. A signed 32-bit integer, as `permissions=` takes it.
 */
export function permissionBits(allow: ProtectSpec['allow']): number {
  let value = 0
  for (const n of [7, 8]) value = withBit(value, n)
  for (let n = 13; n <= 32; n++) value = withBit(value, n)
  if (allow.print) value = withBit(withBit(value, 3), 12)
  if (allow.copy) value = withBit(value, 5)
  if (allow.annotate) value = withBit(value, 6)
  if (allow.form) value = withBit(value, 9)
  if (allow.pages) value = withBit(withBit(value, 4), 11)
  return value | 0
}

/** Whether saved `bytes` are protected as `spec` says: by its passwords, or by none at all when it is null. */
function protectedAs(bytes: Uint8Array, spec: ProtectSpec | null): boolean {
  try {
    if (spec === null) return withOpened(bytes, undefined, (doc) => doc.getMetaData('encryption') === 'None')
    const opens = (password: string, auth: number): boolean => {
      const doc = mupdf.Document.openDocument(bytes, 'application/pdf')
      try {
        return doc.needsPassword() && doc.authenticatePassword(password) === auth
      } finally {
        doc.destroy()
      }
    }
    return opens(spec.user, 2) && opens(spec.owner, 4)
  } catch (e) {
    if (isFatal(e)) throw e
    return false
  }
}

/**
 * `bytes` (opened with `password` when they need one) saved again: with
 * `spec`, encrypted with AES-256, its passwords and permissions; with null,
 * without any password or encryption ('decrypt,garbage'). The result is
 * checked before it is returned. A `spec` that `canonicalProtect` does not
 * pass refuses with EditError 'invalid'. No error carries a password.
 */
export function protectFile(bytes: Uint8Array, password: string | undefined, spec: ProtectSpec | null): Uint8Array {
  const checked = spec === null ? null : canonicalProtect(spec)
  if (spec !== null && checked === null) throw new EditError('invalid')
  const options = checked
    ? `garbage,encrypt=aes-256,user-password=${checked.user},owner-password=${checked.owner},permissions=${permissionBits(checked.allow)}`
    : 'decrypt,garbage'
  const out = withOpened(bytes, password, (doc) => {
    try {
      return saveBytes(doc, options)
    } catch (e) {
      if (isFatal(e)) throw e
      // MuPDF's message may quote the options, passwords and all.
      throw new Error('The file could not be saved with the new password')
    }
  })
  if (!protectedAs(out, checked)) throw new Error('The saved file is not protected as asked')
  return out
}
