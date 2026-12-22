// What an image file is and how large it claims to be, read from its first
// bytes alone (nothing is decoded). The main process checks image files with
// it before they reach the page; the page reads a saved signature's size.

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** What an image file is, by its first bytes: PNG, JPEG, or neither. */
export function sniffImage(bytes: Uint8Array): 'png' | 'jpeg' | null {
  if (bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return 'png'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  return null
}

const u16 = (b: Uint8Array, at: number): number => (b[at] << 8) | b[at + 1]
const u32 = (b: Uint8Array, at: number): number => ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3]

/** JPEG markers of a frame header (SOF0–SOF15 but DHT, JPG and DAC), which hold the image's size. */
const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

/** The pixel size an image's header claims (PNG IHDR, JPEG frame header); null when it has none. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const kind = sniffImage(bytes)
  if (kind === 'png') {
    // The first chunk must be IHDR: length 13, then the type, then width and height.
    if (bytes.length < 24 || u32(bytes, 8) !== 13 || String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return null
    return { width: u32(bytes, 16), height: u32(bytes, 20) }
  }
  if (kind !== 'jpeg') return null
  let at = 2
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null
    const marker = bytes[at + 1]
    // Fill bytes before a marker.
    if (marker === 0xff) {
      at++
      continue
    }
    // Markers without a length.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2
      continue
    }
    // The scan began (or the image ended) before any frame header.
    if (marker === 0xda || marker === 0xd9) return null
    const length = u16(bytes, at + 2)
    if (length < 2) return null
    if (SOF.has(marker)) {
      if (at + 9 > bytes.length) return null
      return { width: u16(bytes, at + 7), height: u16(bytes, at + 5) }
    }
    at += 2 + length
  }
  return null
}

/** The ways a JPEG can ask to be turned, as EXIF tag 0x0112 numbers them; 1 is as stored. */
export type Orientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

/**
 * The EXIF orientation of a JPEG (tag 0x0112 of IFD0 in its APP1 "Exif"
 * segment, either byte order). 1 when there is none, when the file is not a
 * JPEG, or when anything on the way is cut short or out of range; never throws.
 */
export function jpegOrientation(bytes: Uint8Array): Orientation {
  if (sniffImage(bytes) !== 'jpeg') return 1
  let at = 2
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return 1
    const marker = bytes[at + 1]
    if (marker === 0xff) {
      at++
      continue
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2
      continue
    }
    // The metadata segments come before the scan.
    if (marker === 0xda || marker === 0xd9) return 1
    const length = u16(bytes, at + 2)
    if (length < 2) return 1
    if (marker === 0xe1) {
      const found = exifOrientation(bytes.subarray(at + 4, Math.min(bytes.length, at + 2 + length)))
      if (found !== null) return found
    }
    at += 2 + length
  }
  return 1
}

/** The orientation in an APP1 payload that is EXIF; null when it is not EXIF (an XMP segment, say). */
function exifOrientation(app1: Uint8Array): Orientation | null {
  const EXIF = [0x45, 0x78, 0x69, 0x66, 0, 0]
  if (app1.length < EXIF.length || !EXIF.every((b, i) => app1[i] === b)) return null
  const tiff = app1.subarray(EXIF.length)
  if (tiff.length < 8) return 1
  const little = tiff[0] === 0x49 && tiff[1] === 0x49
  if (!little && !(tiff[0] === 0x4d && tiff[1] === 0x4d)) return 1
  const short = (at: number): number => (little ? tiff[at] | (tiff[at + 1] << 8) : u16(tiff, at))
  const long = (at: number): number =>
    little ? (tiff[at] | (tiff[at + 1] << 8) | (tiff[at + 2] << 16)) + ((tiff[at + 3] << 24) >>> 0) : u32(tiff, at)
  if (short(2) !== 42) return 1
  const ifd = long(4)
  if (ifd + 2 > tiff.length) return 1
  const count = short(ifd)
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12
    if (entry + 12 > tiff.length) return 1
    if (short(entry) !== 0x0112) continue
    // A SHORT whose value sits in the first two bytes of the value field.
    if (short(entry + 2) !== 3) return 1
    const value = short(entry + 8)
    return value >= 1 && value <= 8 ? (value as Orientation) : 1
  }
  return 1
}
