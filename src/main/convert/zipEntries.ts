import { constants, crc32, inflateRaw, inflateRawSync } from 'node:zlib'

/**
 * Reads a Word package (.docx, .odt: a ZIP) as strictly as remoteContent.ts
 * needs: what two readers could take in two ways is refused, so nothing Word
 * sees is hidden from the app. Refused: a directory that is not where and as
 * long as it says; ZIP64; more than one disk; an encrypted entry; any
 * compression but deflate; two entries of one name, or a name that can be
 * written in another way; an entry whose own header does not agree with the
 * directory (name, method, sizes, checksum); anything between the entries;
 * an entry without a size that has data; a part in pieces; too many entries.
 */

/** The most entries a package may have. */
const MAX_ENTRIES = 10_000

/** How much of an entry's data is looked at to see what it is. */
const HEAD_BYTES = 4096
/** Deflate makes at most 1032 bytes of one. */
const HEAD_MAX_OUTPUT = HEAD_BYTES * 1032 + 1024

const END_SIGNATURE = Buffer.from([0x50, 0x4b, 0x05, 0x06])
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

export interface ZipEntry {
  /** In small letters, and decoded. */
  name: string
  /** The length of its content, as both headers say. */
  size: number
  /** The beginning of its content; null when it does not inflate. */
  head(): Buffer | null
  /** Its content; null when it does not inflate, or not to what both headers say. */
  read(): Promise<Buffer | null>
}

/**
 * Where the directory ends: at the one end record, which reaches the very
 * end of the file; -1 without it. One inside an embedded package does not
 * reach the end. One after it (in its comment) could be the one some readers
 * take.
 */
function findEnd(zip: Buffer): number {
  let found = -1
  const from = Math.max(0, zip.length - END_BYTES - MAX_COMMENT)
  for (let at = zip.indexOf(END_SIGNATURE, from); at !== -1; at = zip.indexOf(END_SIGNATURE, at + 1)) {
    if (found !== -1) return -1
    if (at + END_BYTES <= zip.length && at + END_BYTES + zip.readUInt16LE(at + 20) === zip.length) found = at
  }
  return found
}

/**
 * The name, or null for one that readers may take for another: with empty or
 * dotted segments, or encoded where it need not be. A space and what is not
 * ASCII may be percent-encoded, as OPC has it: the name is the decoded one.
 */
function nameOf(bytes: Buffer): string | null {
  const raw = bytes.toString('utf8')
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
function renames(extra: Buffer): boolean {
  let at = 0
  while (at + 4 <= extra.length) {
    const id = extra.readUInt16LE(at)
    if (id === OTHER_NAME) return true
    at += 4 + extra.readUInt16LE(at + 2)
  }
  return false
}

/** Inflates all of `data`, off this thread: null when it is not `size` bytes, or something is left after it. */
function inflateAll(data: Buffer, size: number): Promise<Buffer | null> {
  return new Promise((resolve) => {
    inflateRaw(data, { maxOutputLength: Math.max(1, size), info: true }, (error, result) => {
      if (error) return resolve(null)
      const { buffer, engine } = result as unknown as { buffer: Buffer; engine: { bytesWritten: number } }
      resolve(buffer.length === size && engine.bytesWritten === data.length ? buffer : null)
    })
  })
}

function entryOf(name: string, size: number, method: number, checksum: number, data: Buffer): ZipEntry {
  return {
    name,
    size,
    head() {
      if (method === 0) return data.subarray(0, HEAD_BYTES)
      try {
        // Being cut off is no error then.
        const options = { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: HEAD_MAX_OUTPUT }
        return inflateRawSync(data.subarray(0, HEAD_BYTES), options)
      } catch {
        return null
      }
    },
    async read() {
      const content = method === 0 ? data : await inflateAll(data, size)
      return content !== null && crc32(content) === checksum ? content : null
    }
  }
}

/** An entry without content: nothing packed, or the two bytes deflate makes of nothing. */
const isEmpty = (data: Buffer, method: number): boolean =>
  data.length === 0 || (method === 8 && data.length === 2 && data[0] === 3 && data[1] === 0)

/** The entries of a package, or null when it is refused (above). Nothing is inflated yet. */
export function zipEntries(bytes: Uint8Array): ZipEntry[] | null {
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const end = findEnd(zip)
  if (end === -1) return null
  if (end >= ZIP64_LOCATOR_BYTES && zip.readUInt32LE(end - ZIP64_LOCATOR_BYTES) === ZIP64_LOCATOR) return null
  const count = zip.readUInt16LE(end + 10)
  const start = zip.readUInt32LE(end + 16)
  if (zip.readUInt16LE(end + 4) !== 0 || zip.readUInt16LE(end + 6) !== 0 || zip.readUInt16LE(end + 8) !== count) return null
  if (count === 0 || count > MAX_ENTRIES || start + zip.readUInt32LE(end + 12) !== end) return null

  const entries: ZipEntry[] = []
  const names = new Set<string>()
  const places: { from: number; to: number; after: boolean }[] = []
  let at = start
  for (let i = 0; i < count; i++) {
    if (at + CENTRAL_BYTES > end || zip.readUInt32LE(at) !== CENTRAL) return null
    const flags = zip.readUInt16LE(at + 8)
    const method = zip.readUInt16LE(at + 10)
    const checksum = zip.readUInt32LE(at + 16)
    const packed = zip.readUInt32LE(at + 20)
    const size = zip.readUInt32LE(at + 24)
    const nameLength = zip.readUInt16LE(at + 28)
    const extraLength = zip.readUInt16LE(at + 30)
    const local = zip.readUInt32LE(at + 42)
    const nameEnd = at + CENTRAL_BYTES + nameLength
    const next = nameEnd + extraLength + zip.readUInt16LE(at + 32)
    const after = (flags & SIZES_AFTER) !== 0
    if (next > end || zip.readUInt16LE(at + 34) !== 0 || (flags & REFUSED_FLAGS) !== 0) return null
    if ((method !== 0 && method !== 8) || (method === 0 && packed !== size)) return null
    // Where a stored entry ends, only a size before it can say.
    if (method === 0 && after && size !== 0) return null
    const rawName = zip.subarray(at + CENTRAL_BYTES, nameEnd)
    const name = nameOf(rawName)
    if (name === null || names.has(name) || renames(zip.subarray(nameEnd, nameEnd + extraLength))) return null
    names.add(name)

    // The entry's own header, which some readers go by.
    if (local + LOCAL_BYTES > start || zip.readUInt32LE(local) !== LOCAL) return null
    const localFlags = zip.readUInt16LE(local + 6)
    const localNameEnd = local + LOCAL_BYTES + zip.readUInt16LE(local + 26)
    const from = localNameEnd + zip.readUInt16LE(local + 28)
    if (from + packed > start || !zip.subarray(local + LOCAL_BYTES, localNameEnd).equals(rawName)) return null
    if (zip.readUInt16LE(local + 8) !== method || (localFlags & REFUSED_FLAGS) !== 0 || (localFlags & SIZES_AFTER) !== (flags & SIZES_AFTER)) return null
    const agrees = (own: number, said: number): boolean => own === said || (after && own === 0)
    if (!agrees(zip.readUInt32LE(local + 14), checksum) || !agrees(zip.readUInt32LE(local + 18), packed)) return null
    if (!agrees(zip.readUInt32LE(local + 22), size) || renames(zip.subarray(localNameEnd, from))) return null

    const data = zip.subarray(from, from + packed)
    if (size === 0 && !isEmpty(data, method)) return null
    places.push({ from: local, to: from + packed, after })
    entries.push(entryOf(name, size, method, checksum, data))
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
