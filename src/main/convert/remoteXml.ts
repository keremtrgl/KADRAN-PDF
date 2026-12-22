import { isAscii, isUtf8 } from 'node:buffer'
import type { XmlKind } from '@kadran/word-remote/core/remoteXml'

/**
 * The scan of one XML part of a Word package moved to the shared package
 * @kadran/word-remote (packages/word-remote/src/core/remoteXml.ts, and the
 * hyperlink rule over a package's parts to remotePackage.ts there), so that
 * Kadran UDF can use it too. This shim re-exports it for remoteContent.ts,
 * and keeps here what reads a part's bytes with node:buffer.
 */
export * from '@kadran/word-remote/core/remoteXml'
export * from '@kadran/word-remote/core/remotePackage'

/** The text of a part of kind `kind`. */
export function xmlText(bytes: Buffer, kind: XmlKind): string {
  if (kind === 'plain') return bytes.toString('latin1')
  if (kind === 'utf16le') return bytes.toString('utf16le')
  // A copy, swapped.
  return Buffer.from(bytes.subarray(0, bytes.length - (bytes.length % 2))).swap16().toString('utf16le')
}

/**
 * How sure it is that a part is read as it is written: 'doubtful' when it
 * says it is in another encoding than it is, or is not all in it; 'certain'
 * when every letter is, 'known' when only what is ASCII is. `encodings`: what
 * it declares.
 */
export function xmlReading(bytes: Buffer, kind: XmlKind, encodings: string[]): 'certain' | 'known' | 'doubtful' {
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
  const first = bytes.readUInt16BE(0)
  return first === (kind === 'utf16le' ? 0xfffe : 0xfeff) ? 'certain' : 'known'
}
