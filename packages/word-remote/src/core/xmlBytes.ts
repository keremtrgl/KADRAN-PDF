import type { XmlKind } from './remoteXml'

/**
 * How a part's bytes are read: xmlText and xmlReading without Node, for a
 * Web Worker. They give what Kadran PDF's node:buffer ones in
 * src/main/convert/remoteXml.ts give for the same bytes (proved by
 * tests/unit/wordReadingParity.test.ts), save that those throw for an empty
 * part read as UTF-16, which xmlKind never gives.
 */

/** TextDecoder, as both Node and a worker have it; typed here, since this package has no DOM or Node types. */
interface Utf8Decoder {
  decode(bytes?: Uint8Array, options?: { stream: boolean }): string
}
type Utf8DecoderClass = new (label: 'utf-8', options: { fatal: true }) => Utf8Decoder

/** Code units turned into text a piece at a time, so that no call has too many arguments. */
const CHUNK = 0x2000

/** How much of a part isUtf8 reads at a time: a 64 MiB part is never made into one string of 128 MiB. */
const SLICE = 1024 * 1024

function fromUnits(units: Uint8Array): string {
  let text = ''
  for (let at = 0; at < units.length; at += CHUNK) {
    text += String.fromCharCode(...units.subarray(at, at + CHUNK))
  }
  return text
}

/**
 * The text of a part of kind `kind`. 'plain' is Latin-1, a letter for each
 * byte (not windows-1252, which differs in 0x80–0x9F). UTF-16 is read by
 * hand, as Node reads it: a BOM is kept as U+FEFF, an odd last byte is left
 * out and a lone surrogate stays as it is (TextDecoder would drop the one and
 * replace the others).
 */
export function xmlText(bytes: Uint8Array, kind: XmlKind): string {
  if (kind === 'plain') return fromUnits(bytes)
  const [low, high] = kind === 'utf16le' ? [0, 1] : [1, 0]
  // A chunk of code units at a time, never all of them at once.
  const count = bytes.length >> 1
  const units = new Uint16Array(Math.min(CHUNK, count))
  let text = ''
  for (let at = 0; at < count; at += CHUNK) {
    const length = Math.min(CHUNK, count - at)
    for (let i = 0; i < length; i++) units[i] = bytes[2 * (at + i) + low] | (bytes[2 * (at + i) + high] << 8)
    text += String.fromCharCode(...units.subarray(0, length))
  }
  return text
}

/**
 * True when `bytes` are all UTF-8. Read a slice at a time, the text of each
 * thrown away: a letter split by a slice's edge is kept by the decoder for
 * the next. False without TextDecoder (looked for on each call): what cannot
 * be checked is doubtful.
 */
function isUtf8(bytes: Uint8Array): boolean {
  const Decoder = (globalThis as unknown as { TextDecoder?: Utf8DecoderClass }).TextDecoder
  try {
    const decoder = new (Decoder as Utf8DecoderClass)('utf-8', { fatal: true })
    for (let at = 0; at < bytes.length; at += SLICE) decoder.decode(bytes.subarray(at, at + SLICE), { stream: true })
    decoder.decode()
    return true
  } catch {
    return false
  }
}

function isAscii(bytes: Uint8Array): boolean {
  for (let i = 0; i < bytes.length; i++) if (bytes[i] > 0x7f) return false
  return true
}

/**
 * How sure it is that a part is read as it is written: 'doubtful' when it
 * says it is in another encoding than it is, or is not all in it; 'certain'
 * when every letter is, 'known' when only what is ASCII is. `encodings`: what
 * it declares (XmlLinks.encodings).
 */
export function xmlReading(bytes: Uint8Array, kind: XmlKind, encodings: string[]): 'certain' | 'known' | 'doubtful' {
  if (encodings.length > 1) return 'doubtful'
  const declared = encodings[0] ?? ''
  if (kind === 'plain') {
    const marked = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
    if (declared === '' || /^utf-?8$/.test(declared)) return isUtf8(bytes) ? 'certain' : 'doubtful'
    if (marked) return 'doubtful'
    if (declared.endsWith('ascii')) return isAscii(bytes) ? 'certain' : 'doubtful'
    return 'known'
  }
  if (bytes.length % 2 !== 0 || declared.endsWith(kind === 'utf16le' ? 'be' : 'le')) return 'doubtful'
  const first = (bytes[0] << 8) | bytes[1]
  return first === (kind === 'utf16le' ? 0xfffe : 0xfeff) ? 'certain' : 'known'
}
