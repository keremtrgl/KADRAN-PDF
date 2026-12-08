// Pure helpers for signatures and image stamps: they work on pixels in the
// shape of an ImageData (RGBA, row by row) and on boxes in page space.
// Decoding and encoding (canvas, createImageBitmap) are in SignatureDialog.
import type { Box, PageSize, Point } from '../engine/types'

/** An image's pixels as an ImageData holds them: RGBA, 4 bytes per pixel, row by row. */
export interface Pixels {
  width: number
  height: number
  data: Uint8ClampedArray
}

/** Pixels whose red, green and blue are all above this count as white paper. */
export const WHITE_THRESHOLD = 235

/** Makes every pixel whose three channels are all above `threshold` fully see-through (in place). */
export function whiteToAlpha(img: Pixels, threshold = WHITE_THRESHOLD): void {
  const { data } = img
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i] > threshold && data[i + 1] > threshold && data[i + 2] > threshold) data[i + 3] = 0
  }
}

/**
 * The box [x0, y0, x1, y1) of the pixels that are not fully see-through, in
 * pixels (x1 and y1 one past the last); null when there are none.
 */
export function cropToContent(img: Pixels): Box | null {
  const { width, height, data } = img
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < height; y++) {
    const row = y * width * 4
    for (let x = 0; x < width; x++) {
      if (data[row + x * 4 + 3] === 0) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      y1 = y
    }
  }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1]
}

/**
 * A stamp's box, centred on `center` (page space): as wide as the image at
 * 96 dpi (0.75 points a pixel) but at most `maxWidthPt`, in the image's
 * proportions.
 */
export function fitStampRect(center: Point, pxWidth: number, pxHeight: number, maxWidthPt: number): Box {
  const width = Math.min(pxWidth * 0.75, maxWidthPt)
  const height = (width * pxHeight) / pxWidth
  const [cx, cy] = center
  return [cx - width / 2, cy - height / 2, cx + width / 2, cy + height / 2]
}

/** A box moved onto the page; one larger than the page is first shrunk in its proportions, about its centre. */
export function placeOnPage([x0, y0, x1, y1]: Box, page: PageSize): Box {
  const k = Math.min(1, page.width / (x1 - x0), page.height / (y1 - y0))
  const w = (x1 - x0) * k
  const h = (y1 - y0) * k
  const left = Math.max(0, Math.min(page.width - w, (x0 + x1) / 2 - w / 2))
  const top = Math.max(0, Math.min(page.height - h, (y0 + y1) / 2 - h / 2))
  return [left, top, left + w, top + h]
}

/** A size scaled down (never up) so its longer side is at most `max`, in whole pixels of at least 1. */
export function fitInside(width: number, height: number, max: number): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}
