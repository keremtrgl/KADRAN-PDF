// Conversions that read the open document as it is shown: its unsaved notes
// and form values included. Nothing here changes the document. Free of DOM
// and Node imports like the rest of the engine core.
import * as mupdf from 'mupdf'
import { jpegOrientation, sniffImage, type Orientation } from '@kadran/base/core/imageHeader'
import { MAX_IMAGE_PIXELS } from '../core/limits'
import { isFatal } from './annots'
import { fitsExport, MAX_EXPORT_BYTES } from './ops'
import type { ImageSpec, ImagesLayout, ImagesToPdfResult, PageImageResult, PageSize } from './types'

// As in core.ts: MuPDF's warnings (about a damaged image, say) are not wanted on the console.
mupdf.setLog(() => {})

const TOO_LARGE: PageImageResult = Object.freeze({ ok: false, reason: 'too-large' })

/**
 * Draws `page` (whose size, /Rotate applied, is `size`) as a PNG or JPEG
 * file at `spec.dpi`, with its annotations and form widgets, on white. A
 * page that needs more than MAX_EXPORT_PIXELS is refused before anything is
 * drawn, so it cannot run the WASM memory out; an encoded file larger than
 * MAX_EXPORT_BYTES is refused too. The bytes are a copy out of WASM memory.
 */
export function renderPageImage(page: mupdf.PDFPage, size: PageSize, spec: ImageSpec): PageImageResult {
  if (!fitsExport(size, spec.dpi)) return TOO_LARGE
  const scale = spec.dpi / 72
  // No alpha: MuPDF cannot write a JPEG from a pixmap that has one.
  const pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true, 'View', 'CropBox')
  let bytes: Uint8Array
  let width: number
  let height: number
  try {
    pixmap.setResolution(spec.dpi, spec.dpi)
    width = pixmap.getWidth()
    height = pixmap.getHeight()
    bytes = spec.format === 'png' ? pixmap.asPNG() : pixmap.asJPEG(spec.quality, false)
  } finally {
    pixmap.destroy()
  }
  if (bytes.length > MAX_EXPORT_BYTES) return TOO_LARGE
  return { ok: true, bytes, width, height }
}

/**
 * The text of `page` as it is shown: read from its display list with the
 * annotations and form widgets drawn in, so a FreeText note and the values
 * of the form fields are in it (`page.toStructuredText` leaves them out).
 * MuPDF's reading order and line breaks; every block ends with "\n\n".
 */
export function pageText(page: mupdf.PDFPage): string {
  const list = page.toDisplayList(true)
  try {
    const text = list.toStructuredText('')
    try {
      return text.asText()
    } finally {
      text.destroy()
    }
  } finally {
    list.destroy()
  }
}

/** Portrait page sizes in points. */
const PAPER = { a4: { width: 595.28, height: 841.89 }, letter: { width: 612, height: 792 } } as const
const MARGIN = { none: 0, small: 36 } as const
/** The longest side a page of an image's own size may have (PDF's 200 inches). */
const MAX_PAGE_SIDE = 14_400
/** The resolution MuPDF reports for an image that states none. */
const DEFAULT_DPI = 96

/**
 * Where an image goes for each EXIF orientation: the matrix that maps the
 * unit square of the stored image onto the unit square of the turned one
 * (PDF image space, y up). 5..8 swap width and height.
 */
const ORIENT: Record<Orientation, readonly [number, number, number, number, number, number]> = {
  1: [1, 0, 0, 1, 0, 0],
  2: [-1, 0, 0, 1, 1, 0],
  3: [-1, 0, 0, -1, 1, 1],
  4: [1, 0, 0, -1, 0, 1],
  5: [0, -1, -1, 0, 1, 1],
  6: [0, -1, 1, 0, 0, 1],
  7: [0, 1, 1, 0, 0, 0],
  8: [0, 1, -1, 0, 1, 0]
}

/** A number for a content stream: no exponent, at most four decimals. */
function num(x: number): string {
  const s = x.toFixed(4).replace(/\.?0+$/, '')
  return s === '-0' ? '0' : s
}

/** Below this a stated resolution is taken for none: 1 DPI would make a photo a page of many metres. */
const MIN_DPI = 36

const plausible = (dpi: number): boolean => Number.isFinite(dpi) && dpi >= MIN_DPI

/**
 * The image's horizontal and vertical resolution: as stated when plausible;
 * one plausible side stands for both, and DEFAULT_DPI when neither is.
 */
function resolutions(image: mupdf.Image): [number, number] {
  const x = image.getXResolution()
  const y = image.getYResolution()
  if (plausible(x) && plausible(y)) return [x, y]
  if (plausible(x)) return [x, x]
  if (plausible(y)) return [y, y]
  return [DEFAULT_DPI, DEFAULT_DPI]
}

interface Placed {
  page: { width: number; height: number }
  /** The image's box on the page: `x`, `y` from the bottom left, `width` × `height`, orientation applied. */
  box: { x: number; y: number; width: number; height: number }
}

/** The page for `image` (turned by `orientation`) under `layout`, and where on it the image goes. */
function place(image: mupdf.Image, orientation: Orientation, layout: ImagesLayout): Placed {
  // Its size in points as stored, then turned.
  const [xDpi, yDpi] = resolutions(image)
  let width = (image.getWidth() * 72) / xDpi
  let height = (image.getHeight() * 72) / yDpi
  if (orientation >= 5) [width, height] = [height, width]

  if (layout.page === 'image') {
    const shrink = Math.min(1, MAX_PAGE_SIDE / Math.max(width, height))
    const page = { width: width * shrink, height: height * shrink }
    return { page, box: { x: 0, y: 0, ...page } }
  }
  const paper = PAPER[layout.page]
  const page = width > height ? { width: paper.height, height: paper.width } : { ...paper }
  const margin = MARGIN[layout.margin]
  const areaWidth = page.width - 2 * margin
  const areaHeight = page.height - 2 * margin
  const scale = Math.min(areaWidth / width, areaHeight / height)
  const box = { width: width * scale, height: height * scale, x: 0, y: 0 }
  box.x = margin + (areaWidth - box.width) / 2
  box.y = margin + (areaHeight - box.height) / 2
  return { page, box }
}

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
 * A new PDF with one page per image, in order, laid out by `layout`, each
 * image turned by its EXIF orientation (MuPDF does not apply it). A JPEG goes
 * in as it is (/DCTDecode); a PNG with alpha gets a soft mask. Every image is
 * opened before anything is built: the first one that is no PNG or JPEG, or
 * that MuPDF cannot open (or later cannot add), is refused by its index and
 * no PDF is made. The images do not change.
 */
export function imagesToPdf(images: Uint8Array[], layout: ImagesLayout): ImagesToPdfResult {
  const opened: mupdf.Image[] = []
  const corrupt = (index: number): ImagesToPdfResult => ({ ok: false, reason: 'corrupt', index })
  try {
    for (let i = 0; i < images.length; i++) {
      if (sniffImage(images[i]) === null) return corrupt(i)
      let image: mupdf.Image
      try {
        image = new mupdf.Image(images[i])
      } catch (e) {
        if (isFatal(e)) throw e
        return corrupt(i)
      }
      opened.push(image)
      if (!(image.getWidth() > 0 && image.getHeight() > 0)) return corrupt(i)
      // Only the header is read so far: a tiny file claiming a huge size is
      // refused before addImage decodes it (WASM memory is never given back).
      if (image.getWidth() * image.getHeight() > MAX_IMAGE_PIXELS) return corrupt(i)
    }

    const doc = new mupdf.PDFDocument()
    try {
      for (let i = 0; i < opened.length; i++) {
        const orientation = sniffImage(images[i]) === 'jpeg' ? jpegOrientation(images[i]) : 1
        const { page, box } = place(opened[i], orientation, layout)
        let ref: mupdf.PDFObject
        try {
          ref = doc.addImage(opened[i])
        } catch (e) {
          if (isFatal(e)) throw e
          return corrupt(i)
        }
        const [a, b, c, d, e, f] = ORIENT[orientation]
        const cm = [a * box.width, b * box.height, c * box.width, d * box.height, e * box.width + box.x, f * box.height + box.y]
        const resources = doc.addObject({ XObject: { Im0: ref } })
        const contents = `q ${cm.map(num).join(' ')} cm /Im0 Do Q`
        doc.insertPage(-1, doc.addPage([0, 0, page.width, page.height], 0, resources, contents))
      }
      return { ok: true, bytes: saveBytes(doc, 'garbage,compress') }
    } finally {
      doc.destroy()
    }
  } finally {
    for (const image of opened) image.destroy()
  }
}
