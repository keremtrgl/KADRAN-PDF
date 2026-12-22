/**
 * Kadran PDF's zipEntries (src/main/convert/zipEntries.ts) without Node, for
 * a Web Worker: the same rules and limits, proved by
 * tests/unit/zipEntriesParity.test.ts. A Word package (.docx, .odt: a ZIP)
 * is read as strictly as the remote-content scan needs: what two readers
 * could take in two ways is refused. Refused: a directory that is not where
 * and as long as it says; ZIP64; more than one disk; an encrypted entry; any
 * compression but deflate; two entries of one name, or a name that can be
 * written in another way; an entry whose own header does not agree with the
 * directory (name, method, sizes, checksum); anything between the entries;
 * an entry without a size that has data; a part in pieces; too many entries.
 *
 * Where Kadran PDF has node:zlib, this has DecompressionStream for an
 * entry's content and a small inflater of its own for an entry's head (as
 * inflateRawSync gives it with Z_SYNC_FLUSH: what the first bytes make, even
 * when they end in the middle of the data). So head() too gives a Promise.
 */

/** The most entries a package may have. */
const MAX_ENTRIES = 10_000

/** How much of an entry's data is looked at to see what it is. */
const HEAD_BYTES = 4096
/** The most deflated data of `packed` bytes can make: deflate makes at most 1032 bytes of one. */
const mostOf = (packed: number): number => packed * 1032 + 1024
const HEAD_MAX_OUTPUT = mostOf(HEAD_BYTES)

const END_SIGNATURE = [0x50, 0x4b, 0x05, 0x06]
const END_BYTES = 22
const MAX_COMMENT = 0xffff
const ZIP64_LOCATOR = 0x07064b50
const ZIP64_LOCATOR_BYTES = 20
const CENTRAL = 0x02014b50
const CENTRAL_BYTES = 46
const LOCAL = 0x04034b50
const LOCAL_BYTES = 30
/** Bits 0 and 6 (encrypted), 5 (a patch), 13 (a masked header). */
const REFUSED_FLAGS = 0x2061
/** Bit 3: the sizes and the checksum come after the data, in 12 bytes or 16 with a signature. */
const SIZES_AFTER = 0x08
const DESCRIPTOR_BYTES: readonly number[] = [12, 16]
/** The extra field that gives an entry another name. */
const OTHER_NAME = 0x7075

/**
 * The most read() makes room for before it inflates: as much as the largest
 * part the remote-content scan reads (REMOTE_LIMITS.maxPartBytes). A part
 * that makes more grows past it. (No import: Node runs this file by itself
 * in tests, and it imports nothing.)
 */
const KEPT_AT_ONCE = 64 * 1024 * 1024

/** How much deflated data is handed to DecompressionStream at a time. */
const FEED = 64 * 1024

export interface RemoteZipEntry {
  /** In small letters, and decoded. */
  name: string
  /** The length of its content, as both headers say. */
  size: number
  /** The beginning of its content; null when it does not inflate. */
  head(): Promise<Uint8Array | null>
  /** Its content; null when it does not inflate, or not to what both headers say. */
  read(): Promise<Uint8Array | null>
}

// TextDecoder and DecompressionStream, as both Node and a worker have them;
// typed here, since this package has no DOM or Node types.
interface TextDecoderLike {
  decode(bytes: Uint8Array): string
}
type TextDecoderClass = new (label: 'utf-8', options: { ignoreBOM: true }) => TextDecoderLike
interface ByteReader {
  read(): Promise<{ done: boolean; value?: Uint8Array }>
  cancel(): Promise<void>
}
interface ByteWriter {
  write(chunk: Uint8Array): Promise<void>
  close(): Promise<void>
}
interface InflateStream {
  readable: { getReader(): ByteReader }
  writable: { getWriter(): ByteWriter }
}
type InflateStreamClass = new (format: 'deflate-raw') => InflateStream

const host = globalThis as unknown as { TextDecoder?: TextDecoderClass; DecompressionStream?: InflateStreamClass }

const u16 = (bytes: Uint8Array, at: number): number => bytes[at] | (bytes[at + 1] << 8)
const u32 = (bytes: Uint8Array, at: number): number => (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

/** Where `pattern` is in `bytes` from `from` on; -1 when it is not. */
function indexOf(bytes: Uint8Array, pattern: readonly number[], from: number): number {
  for (let at = from; at + pattern.length <= bytes.length; at++) {
    let found = true
    for (let i = 0; i < pattern.length && found; i++) found = bytes[at + i] === pattern[i]
    if (found) return at
  }
  return -1
}

/**
 * Where the directory ends: at the one end record, which reaches the very
 * end of the file; -1 without it. One inside an embedded package does not
 * reach the end. One after it (in its comment) could be the one some readers
 * take.
 */
function findEnd(zip: Uint8Array): number {
  let found = -1
  const from = Math.max(0, zip.length - END_BYTES - MAX_COMMENT)
  for (let at = indexOf(zip, END_SIGNATURE, from); at !== -1; at = indexOf(zip, END_SIGNATURE, at + 1)) {
    if (found !== -1) return -1
    if (at + END_BYTES <= zip.length && at + END_BYTES + u16(zip, at + 20) === zip.length) found = at
  }
  return found
}

/**
 * The name, or null for one that readers may take for another: with empty or
 * dotted segments, or encoded where it need not be. A space and what is not
 * ASCII may be percent-encoded, as OPC has it: the name is the decoded one.
 * Its bytes are read as Node's Buffer reads UTF-8: a BOM is kept, and what is
 * not UTF-8 is U+FFFD.
 */
function nameOf(bytes: Uint8Array): string | null {
  const Decoder = host.TextDecoder
  if (Decoder === undefined) return null
  const raw = new Decoder('utf-8', { ignoreBOM: true }).decode(bytes)
  if (/%(?!20|[89a-f][0-9a-f])/i.test(raw)) return null
  let name: string
  try {
    name = decodeURIComponent(raw).toLowerCase()
  } catch {
    return null
  }
  // A folder's ends with a slash.
  const segments = (name.endsWith('/') ? name.slice(0, -1) : name).split('/')
  const plain = segments.every((segment) => segment !== '' && !/[\\\x00-\x1f]|^ |^\.{1,2}$|[. ]$/.test(segment))
  return plain && !name.endsWith('.piece') ? name : null
}

/** True when an extra field gives the entry another name, or cannot be followed. */
function renames(extra: Uint8Array): boolean {
  let at = 0
  while (at + 4 <= extra.length) {
    const id = u16(extra, at)
    if (id === OTHER_NAME) return true
    at += 4 + u16(extra, at + 2)
  }
  return false
}

const CRC_TABLE = ((): Uint32Array => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** How an inflate ended: how much it made, and that when it was kept; 'bad' for an error; 'late' when the time was up first. */
type Inflated = { length: number; content: Uint8Array | null } | 'bad' | 'late'

/**
 * Inflates `data` with DecompressionStream. 'bad' when it does not, when it
 * is cut off, or when it makes more than `limit` bytes: it stops at the first
 * byte past them. With `keep` the content is put together as it comes, in
 * one array of as much as it may make (up to the largest part the scan
 * reads; past that it grows); without it each chunk is only counted and let
 * go. The clock is looked at after each chunk: 'late' once
 * the time is up. Data after the end of the deflated stream is not seen here
 * (Node's DecompressionStream lets it be): see endsAtItsEnd.
 */
async function inflateRaw(data: Uint8Array, limit: number, keep: boolean, timeIsUp: () => boolean): Promise<Inflated> {
  const Stream = host.DecompressionStream
  if (Stream === undefined) return 'bad'
  const stream = new Stream('deflate-raw')
  const writer = stream.writable.getWriter()
  const reader = stream.readable.getReader()
  const feeding = (async (): Promise<void> => {
    for (let at = 0; at < data.length; at += FEED) await writer.write(data.subarray(at, at + FEED))
    await writer.close()
  })()
  feeding.catch(() => undefined)
  let out = keep ? new Uint8Array(Math.min(limit, mostOf(data.length), KEPT_AT_ONCE)) : null
  let length = 0
  const stop = (why: 'bad' | 'late'): 'bad' | 'late' => {
    reader.cancel().catch(() => undefined)
    return why
  }
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value === undefined) continue
      if (length + value.length > limit) return stop('bad')
      if (out !== null) {
        if (length + value.length > out.length) {
          const grown = new Uint8Array(Math.min(limit, Math.max(out.length * 2, length + value.length)))
          grown.set(out.subarray(0, length))
          out = grown
        }
        out.set(value, length)
      }
      length += value.length
      if (timeIsUp()) return stop('late')
    }
  } catch {
    return 'bad'
  }
  return { length, content: out === null ? null : out.subarray(0, length) }
}

/**
 * True when the deflated stream in `data`, which inflates in full, ends with
 * its last byte: then the data without that byte is cut off and does not
 * inflate. (The last byte of a deflated stream always holds some of it.) What
 * that makes is only counted: no second copy of the content is kept. 'late'
 * when the time is up first.
 */
async function endsAtItsEnd(data: Uint8Array, size: number, timeIsUp: () => boolean): Promise<boolean | 'late'> {
  const cut = await inflateRaw(data.subarray(0, data.length - 1), size, false, timeIsUp)
  return cut === 'late' ? 'late' : cut === 'bad'
}

/** Inflates all of `data`: null when it is not `size` bytes, something is left after it, or the time is up first. */
async function inflateAll(data: Uint8Array, size: number, timeIsUp: () => boolean): Promise<Uint8Array | null> {
  const inflated = await inflateRaw(data, Math.max(1, size), true, timeIsUp)
  if (typeof inflated === 'string' || inflated.content === null || inflated.length !== size) return null
  return (await endsAtItsEnd(data, size, timeIsUp)) === true ? inflated.content : null
}

// The head's inflater: zlib's inflate as Node's inflateRawSync runs it with
// Z_SYNC_FLUSH, over the first HEAD_BYTES of an entry. It gives what every
// whole symbol makes, and stops without an error where the bytes end; it
// refuses (null) where zlib does, and by the same bits.

/** Thrown where the bytes end: what is made so far is the head. */
const CUT = Symbol('cut')
/** Thrown where zlib finds an error: there is no head. */
const BAD = Symbol('bad')

/** A canonical Huffman code: how many codes of each length, and the symbols in their order. */
interface Huffman {
  counts: Uint16Array
  symbols: Uint16Array
  /** The longest length; 0 for a code of none. */
  max: number
  /** False when some bits are no code's (too few codes of some length). */
  complete: boolean
}

/** The code of `count` lengths from `from`; 'over' when there are too many codes of some length. */
function huffman(lengths: ArrayLike<number>, from: number, count: number): Huffman | 'over' {
  const counts = new Uint16Array(16)
  for (let i = 0; i < count; i++) counts[lengths[from + i]]++
  let max = 15
  while (max >= 1 && counts[max] === 0) max--
  const offsets = new Uint16Array(16)
  for (let len = 1; len < 15; len++) offsets[len + 1] = offsets[len] + counts[len]
  const symbols = new Uint16Array(count)
  for (let i = 0; i < count; i++) if (lengths[from + i] !== 0) symbols[offsets[lengths[from + i]]++] = i
  if (max === 0) return { counts, symbols, max, complete: false }
  let left = 1
  for (let len = 1; len <= 15; len++) {
    left = (left << 1) - counts[len]
    if (left < 0) return 'over'
  }
  return { counts, symbols, max, complete: left === 0 }
}

const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
const DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577]
const DISTANCE_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13]
/** The order in which a dynamic block gives the lengths of the code of code lengths. */
const LENGTHS_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

const FIXED_LITERALS = huffman(
  Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)),
  0,
  288
) as Huffman
const FIXED_DISTANCES = huffman(new Array<number>(32).fill(5), 0, 32) as Huffman

class HeadInflater {
  private bit = 0
  private out: Uint8Array
  private length = 0
  // Plain fields, not parameter properties: Node strips this file's types only so.
  private readonly data: Uint8Array
  private readonly limit: number

  constructor(data: Uint8Array, limit: number) {
    this.data = data
    this.limit = limit
    this.out = new Uint8Array(Math.min(limit, Math.max(1024, data.length * 4)))
  }

  /** The head; null where zlib would throw. */
  run(): Uint8Array | null {
    try {
      let last = 0
      while (last === 0) {
        last = this.bits(1)
        const type = this.bits(2)
        if (type === 0) this.stored()
        else if (type === 1) this.codes(FIXED_LITERALS, FIXED_DISTANCES)
        else if (type === 2) this.dynamic()
        else throw BAD
      }
    } catch (stop) {
      if (stop === BAD) return null
      if (stop !== CUT) throw stop
    }
    return this.out.slice(0, this.length)
  }

  /** `count` bits, the first the lowest; CUT when the data has fewer. */
  private bits(count: number): number {
    if (this.bit + count > this.data.length * 8) throw CUT
    let value = 0
    for (let i = 0; i < count; i++) {
      const at = this.bit + i
      value |= ((this.data[at >> 3] >> (at & 7)) & 1) << i
    }
    this.bit += count
    return value
  }

  private emit(byte: number): void {
    if (this.length === this.out.length) {
      // Node's maxOutputLength: more is an error.
      if (this.length >= this.limit) throw BAD
      const grown = new Uint8Array(Math.min(this.limit, this.out.length * 2))
      grown.set(this.out)
      this.out = grown
    }
    this.out[this.length++] = byte
  }

  /** A symbol of `code`, read a bit at a time: BAD once no code of the longest length can match, CUT before that. */
  private symbol(code: Huffman): number {
    if (code.max === 0) {
      // zlib's table of one invalid entry of one bit.
      this.bits(1)
      throw BAD
    }
    let value = 0
    let first = 0
    let index = 0
    for (let len = 1; len <= code.max; len++) {
      value |= this.bits(1)
      const count = code.counts[len]
      if (value - first < count) return code.symbols[index + value - first]
      index += count
      first = (first + count) << 1
      value <<= 1
    }
    throw BAD
  }

  private stored(): void {
    this.bit = (this.bit + 7) & ~7
    const length = this.bits(16)
    const check = this.bits(16)
    if (length !== (check ^ 0xffff)) throw BAD
    // As much as there is: zlib copies what it has.
    let at = this.bit >> 3
    const end = at + length
    while (at < end) {
      if (at >= this.data.length) throw CUT
      this.emit(this.data[at++])
      this.bit += 8
    }
  }

  private dynamic(): void {
    const literals = this.bits(5) + 257
    const distances = this.bits(5) + 1
    const lengthCodes = this.bits(4) + 4
    if (literals > 286 || distances > 30) throw BAD
    const codeLengths = new Uint8Array(19)
    for (let i = 0; i < lengthCodes; i++) codeLengths[LENGTHS_ORDER[i]] = this.bits(3)
    const lengthsCode = huffman(codeLengths, 0, 19)
    // zlib takes a code of no lengths (below), but no other incomplete one.
    if (lengthsCode === 'over' || (lengthsCode.max !== 0 && !lengthsCode.complete)) throw BAD
    const lengths = new Uint8Array(literals + distances)
    let have = 0
    while (have < literals + distances) {
      // A code of no lengths: zlib reads each as a 0 of one bit.
      let symbol: number
      if (lengthsCode.max === 0) {
        this.bits(1)
        symbol = 0
      } else {
        symbol = this.symbol(lengthsCode)
      }
      if (symbol < 16) {
        lengths[have++] = symbol
        continue
      }
      let length = 0
      let copy: number
      if (symbol === 16) {
        copy = 3 + this.bits(2)
        if (have === 0) throw BAD
        length = lengths[have - 1]
      } else if (symbol === 17) {
        copy = 3 + this.bits(3)
      } else {
        copy = 11 + this.bits(7)
      }
      if (have + copy > literals + distances) throw BAD
      while (copy-- > 0) lengths[have++] = length
    }
    if (lengths[256] === 0) throw BAD
    const literalCode = huffman(lengths, 0, literals)
    // An incomplete code only of one code of one bit, as zlib has it.
    if (literalCode === 'over' || (!literalCode.complete && literalCode.max !== 1)) throw BAD
    const distanceCode = huffman(lengths, literals, distances)
    // A code of no distances is taken, for a block of literals only.
    if (distanceCode === 'over' || (!distanceCode.complete && distanceCode.max > 1)) throw BAD
    this.codes(literalCode, distanceCode)
  }

  private codes(literals: Huffman, distances: Huffman): void {
    for (;;) {
      const symbol = this.symbol(literals)
      if (symbol < 256) {
        this.emit(symbol)
        continue
      }
      if (symbol === 256) return
      // 286 and 287, in the fixed code.
      if (symbol > 285) throw BAD
      const length = LENGTH_BASE[symbol - 257] + this.bits(LENGTH_EXTRA[symbol - 257])
      const code = this.symbol(distances)
      // 30 and 31, in the fixed code.
      if (code > 29) throw BAD
      const distance = DISTANCE_BASE[code] + this.bits(DISTANCE_EXTRA[code])
      if (distance > this.length) throw BAD
      for (let i = 0; i < length; i++) this.emit(this.out[this.length - distance])
    }
  }
}

/** What the first HEAD_BYTES of deflated `data` make, as inflateRawSync makes it with Z_SYNC_FLUSH; null for an error. */
function inflateHead(data: Uint8Array): Uint8Array | null {
  return new HeadInflater(data.subarray(0, HEAD_BYTES), HEAD_MAX_OUTPUT).run()
}

function entryOf(name: string, size: number, method: number, checksum: number, data: Uint8Array, timeIsUp: () => boolean): RemoteZipEntry {
  return {
    name,
    size,
    async head() {
      return method === 0 ? data.subarray(0, HEAD_BYTES) : inflateHead(data)
    },
    async read() {
      const content = method === 0 ? data : await inflateAll(data, size, timeIsUp)
      return content !== null && crc32(content) === checksum ? content : null
    }
  }
}

/** An entry without content: nothing packed, or the two bytes deflate makes of nothing. */
const isEmpty = (data: Uint8Array, method: number): boolean =>
  data.length === 0 || (method === 8 && data.length === 2 && data[0] === 3 && data[1] === 0)

/**
 * The entries of a package, or null when it is refused (above). Nothing is
 * inflated yet. `timeIsUp` (remoteDeadline's, say) is looked at between the
 * chunks an entry's read() inflates: once it is true, read() gives null, as
 * for what does not inflate. Without it there is no deadline.
 */
export function zipEntries(bytes: Uint8Array, timeIsUp: () => boolean = () => false): RemoteZipEntry[] | null {
  const zip = bytes
  const end = findEnd(zip)
  if (end === -1) return null
  if (end >= ZIP64_LOCATOR_BYTES && u32(zip, end - ZIP64_LOCATOR_BYTES) === ZIP64_LOCATOR) return null
  const count = u16(zip, end + 10)
  const start = u32(zip, end + 16)
  if (u16(zip, end + 4) !== 0 || u16(zip, end + 6) !== 0 || u16(zip, end + 8) !== count) return null
  if (count === 0 || count > MAX_ENTRIES || start + u32(zip, end + 12) !== end) return null

  const entries: RemoteZipEntry[] = []
  const names = new Set<string>()
  const places: { from: number; to: number; after: boolean }[] = []
  let at = start
  for (let i = 0; i < count; i++) {
    if (at + CENTRAL_BYTES > end || u32(zip, at) !== CENTRAL) return null
    const flags = u16(zip, at + 8)
    const method = u16(zip, at + 10)
    const checksum = u32(zip, at + 16)
    const packed = u32(zip, at + 20)
    const size = u32(zip, at + 24)
    const nameLength = u16(zip, at + 28)
    const extraLength = u16(zip, at + 30)
    const local = u32(zip, at + 42)
    const nameEnd = at + CENTRAL_BYTES + nameLength
    const next = nameEnd + extraLength + u16(zip, at + 32)
    const after = (flags & SIZES_AFTER) !== 0
    if (next > end || u16(zip, at + 34) !== 0 || (flags & REFUSED_FLAGS) !== 0) return null
    if ((method !== 0 && method !== 8) || (method === 0 && packed !== size)) return null
    // Where a stored entry ends, only a size before it can say.
    if (method === 0 && after && size !== 0) return null
    const rawName = zip.subarray(at + CENTRAL_BYTES, nameEnd)
    const name = nameOf(rawName)
    if (name === null || names.has(name) || renames(zip.subarray(nameEnd, nameEnd + extraLength))) return null
    names.add(name)

    // The entry's own header, which some readers go by.
    if (local + LOCAL_BYTES > start || u32(zip, local) !== LOCAL) return null
    const localFlags = u16(zip, local + 6)
    const localNameEnd = local + LOCAL_BYTES + u16(zip, local + 26)
    const from = localNameEnd + u16(zip, local + 28)
    if (from + packed > start || !sameBytes(zip.subarray(local + LOCAL_BYTES, localNameEnd), rawName)) return null
    if (u16(zip, local + 8) !== method || (localFlags & REFUSED_FLAGS) !== 0 || (localFlags & SIZES_AFTER) !== (flags & SIZES_AFTER)) return null
    const agrees = (own: number, said: number): boolean => own === said || (after && own === 0)
    if (!agrees(u32(zip, local + 14), checksum) || !agrees(u32(zip, local + 18), packed)) return null
    if (!agrees(u32(zip, local + 22), size) || renames(zip.subarray(localNameEnd, from))) return null

    const data = zip.subarray(from, from + packed)
    if (size === 0 && !isEmpty(data, method)) return null
    places.push({ from: local, to: from + packed, after })
    entries.push(entryOf(name, size, method, checksum, data, timeIsUp))
    at = next
  }
  if (at !== end) return null

  // One entry right after the other, from the first byte to the directory.
  places.sort((a, b) => a.from - b.from)
  let expected = 0
  let descriptor = false
  for (const { from, to, after } of [...places, { from: start, to: start, after: false }]) {
    const gap = from - expected
    if (descriptor ? !DESCRIPTOR_BYTES.includes(gap) : gap !== 0) return null
    expected = to
    descriptor = after
  }
  return entries
}
