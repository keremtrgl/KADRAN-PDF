import { FETCHING_FIELDS, MAX_IDS, scanXml, xmlKind, xmlReading, xmlText, type XmlLinks } from './remoteXml'
import { zipEntries } from './zipEntries'

/**
 * Whether a Word file refers to something outside itself that Word or
 * LibreOffice may ask for by itself as it opens, updates or exports the file:
 * a remote template, a linked picture, a field that fetches, and the like.
 * Measured with the real Word: a remote template and a linked picture are
 * asked for even with its link and field updates off, and an address on a
 * share or a server may be sent the user's Windows sign-in. So the user is
 * asked first (wordToPdf.ts).
 *
 * The file's content decides, not its name. What cannot be read in exactly
 * one way, or not in time, counts as referring outside: asked about, never
 * passed over. A needless question is safe, a missed address is not; still,
 * plain hyperlinks (followed on a click only), embedded pictures and a
 * template on a lettered drive are passed. A .docx or .odt is read part by
 * part; .rtf and .doc are looked through, by crude rules, best effort.
 *
 * No address is kept, shown or logged.
 */

/** The most one part may inflate to when it is XML, and all of them. */
const MAX_PART_BYTES = 64 * 1024 ** 2
const MAX_TOTAL_BYTES = 256 * 1024 ** 2

/** How long the scan goes on before the main process does other work, in ms. */
const SLICE_MS = 12
/** How long it may take in all, in ms: after that the file is asked about. */
const DEADLINE_MS = 10_000

/** How the look at one file is ended before it is done. */
export interface LookLimits {
  /** True when the answer is not wanted any more. */
  stopped?(): boolean
  deadlineMs?: number
}

/** Gives way to the main process's other work now and then, and knows when to stop. */
class Pacer {
  private until = Date.now() + SLICE_MS
  private readonly deadline: number

  constructor(private readonly limits: LookLimits) {
    this.deadline = Date.now() + (limits.deadlineMs ?? DEADLINE_MS)
  }

  /** True when the look is to end. */
  async tick(): Promise<boolean> {
    if (Date.now() >= this.until) {
      await new Promise<void>((done) => setImmediate(done))
      this.until = Date.now() + SLICE_MS
    }
    return this.limits.stopped?.() === true || Date.now() >= this.deadline
  }

  /** Runs a scan to its end, which is true when it has to be ended. */
  async run(scan: Generator<void, boolean>): Promise<boolean> {
    for (;;) {
      const step = scan.next()
      if (step.done) return step.value
      if (await this.tick()) return true
    }
  }
}

/** The part a relationships part is of (`a/_rels/b.rels` is that of `a/b`); null when it is none by its name. */
function ownerOf(name: string): string | null {
  const slash = name.lastIndexOf('/')
  const folder = name.slice(0, slash + 1)
  const file = name.slice(slash + 1)
  if (!/(?:^|\/)_rels\/$/.test(folder.slice(-7)) || !file.endsWith('.rels')) return null
  return folder.slice(0, -'_rels/'.length) + file.slice(0, -'.rels'.length)
}

async function packageRefersOutside(bytes: Uint8Array, pacer: Pacer): Promise<boolean> {
  const entries = zipEntries(bytes)
  if (entries === null) return true
  const parts = new Map<string, XmlLinks & { certain: boolean }>()
  let total = 0
  let ids = 0
  for (const entry of entries) {
    if (await pacer.tick()) return true
    if (entry.size === 0) continue
    // Only what is XML is inflated in full, whatever its name; a picture is not.
    const head = entry.head()
    if (head === null) return true
    const kind = xmlKind(head)
    if (kind === 'unreadable') return true
    if (kind === 'other') continue
    total += entry.size
    if (entry.size > MAX_PART_BYTES || total > MAX_TOTAL_BYTES) return true
    const content = await entry.read()
    if (content === null) return true
    const links: XmlLinks = { hyperlinks: [], used: new Set(), encodings: [] }
    if (await pacer.run(scanXml(xmlText(content, kind), kind !== 'plain', links))) return true
    ids += links.hyperlinks.length + links.used.size
    if (ids > MAX_IDS) return true
    const reading = xmlReading(content, kind, links.encodings)
    if (reading === 'doubtful') return true
    parts.set(entry.name, { ...links, certain: reading === 'certain' })
  }
  // A hyperlink is followed on a click only, when nothing else uses its
  // relationship. One that nothing uses is not followed at all: Pandoc, and
  // what takes a link out of a document, leave such. Only what is certainly
  // read as it is written tells which ids are used.
  for (const [name, { hyperlinks, certain }] of parts) {
    if (hyperlinks.length === 0) continue
    const owner = ownerOf(name)
    const of = owner === null ? undefined : parts.get(owner)
    if (!certain || !of?.certain || hyperlinks.some((id) => of.used.has(id))) return true
  }
  return false
}

/** Control words that link or load, or may hide what does, by being there. */
const RTF_LOADING: ReadonlySet<string> = new Set([
  ...['bin', 'objautlink', 'objlink', 'objupdate', 'objsub', 'objpub', 'objocx', 'objhtml', 'objdata'],
  ...['linkstyles', 'subdocument', 'filetbl', 'frameset', 'nextfile', 'mailmerge']
])

/** Names of a shape's properties that may be a picture's file. */
const RTF_PICTURE_NAME = /blipname|^pib.*name/i

/** Control words that only format, which may stand before a field's name. */
const RTF_FORMATTING: ReadonlySet<string> = new Set([
  ...['rtlch', 'ltrch', 'loch', 'hich', 'dbch', 'fcs', 'f', 'af', 'fs', 'afs', 'cf', 'cb', 'chcbpat', 'cs', 'lang', 'langfe'],
  ...['langnp', 'langfenp', 'alang', 'b', 'ab', 'i', 'ai', 'ul', 'ulnone', 'strike', 'caps', 'scaps', 'outl', 'shad', 'plain'],
  ...['kerning', 'expnd', 'expndtw', 'noproof', 'cgrid', 'insrsid', 'charrsid', 'delrsid', 'rsid', 'pararsid', 'webhidden'],
  ...['chbrdr', 'brdrnone', 'brdrframe', 'brdrs', 'brdrw', 'brdrcf', 'chshdng', 'chcfpat', 'highlight']
])

/** Fields that read nothing from elsewhere. None is the beginning of one that does. */
const RTF_FIELDS: ReadonlySet<string> = new Set([
  ...['HYPERLINK', 'PAGE', 'NUMPAGES', 'PAGEREF', 'REF', 'NOTEREF', 'STYLEREF', 'SECTION', 'SECTIONPAGES', 'SEQ', 'TOC', 'TC'],
  ...['XE', 'INDEX', 'SYMBOL', 'DATE', 'TIME', 'CREATEDATE', 'SAVEDATE', 'PRINTDATE', 'EDITTIME', 'AUTHOR', 'TITLE', 'SUBJECT'],
  ...['KEYWORDS', 'COMMENTS', 'FILENAME', 'FILESIZE', 'NUMWORDS', 'NUMCHARS', 'LASTSAVEDBY', 'REVNUM', 'USERNAME', 'DOCPROPERTY'],
  ...['FORMTEXT', 'FORMCHECKBOX', 'FORMDROPDOWN', 'MERGEFIELD', 'SHAPE', 'EQ', 'LISTNUM', 'AUTONUM']
])

/** Fields beside which Word keeps data of its own. */
const RTF_FIELDS_WITH_DATA: ReadonlySet<string> = new Set(['HYPERLINK', 'PAGEREF', 'REF', 'NOTEREF', 'TOC'])

const RTF_WORD = /\\([a-zA-Z]{1,32})(-?\d{1,10})? ?/y
/** How far after a field's beginning its name must come. */
const MAX_BEFORE_NAME = 2048

/** The name of the field whose instruction begins at `at`, when nothing but formatting comes before it; null otherwise. */
function rtfFieldName(rtf: string, at: number): string | null {
  const end = Math.min(rtf.length, at + MAX_BEFORE_NAME)
  while (at < end) {
    const c = rtf[at]
    if (c === '{' || c === ' ' || c === '\r' || c === '\n') {
      at++
    } else if (c === '\\') {
      RTF_WORD.lastIndex = at
      const match = RTF_WORD.exec(rtf)
      if (!match || !RTF_FORMATTING.has(match[1])) return null
      at = RTF_WORD.lastIndex
    } else {
      return /^[A-Za-z]{1,32}/.exec(rtf.slice(at, at + 32))?.[0].toUpperCase() ?? null
    }
  }
  return null
}

/**
 * True when the template named at `at` is a plain path on a lettered drive:
 * letters (those that are not ASCII as \'hh) and doubled backslashes up to
 * the end of the group. The note on mapped drives in remoteXml.ts holds here.
 */
function isRtfDriveTemplate(rtf: string, at: number): boolean {
  const end = rtf.indexOf('}', at)
  const path = end === -1 || end - at > 1024 ? '' : rtf.slice(at, end)
  return /^[ \r\n]{0,4}[A-Za-z]:\\\\(?:[^\\{}]|\\\\|\\'[89a-fA-F][0-9a-fA-F])*$/.test(path)
}

/**
 * Looks through an .rtf, yielding now and then. Best effort, and crude: a
 * field must begin with a name that is known to fetch nothing, plainly
 * written; a template must be a plain path on a lettered drive; the words
 * that link or load, and raw binary, are asked about wherever they stand; so
 * is a file that does not end where its one group does. Of a shape's picture
 * only its property's name is looked at, and no other destination is read.
 */
function* scanRtf(bytes: Uint8Array): Generator<void, boolean> {
  const rtf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('latin1')
  const SPECIAL = /[\\{}]/g
  let depth = 0
  let field: string | null = null
  let steps = 0
  let at = 0
  for (;;) {
    if (++steps % 5000 === 0) yield
    SPECIAL.lastIndex = at
    const next = SPECIAL.exec(rtf)
    if (!next) return true
    at = next.index
    if (next[0] === '{') {
      depth++
      at++
    } else if (next[0] === '}') {
      at++
      if (--depth === 0) break
    } else {
      RTF_WORD.lastIndex = at
      const match = RTF_WORD.exec(rtf)
      if (!match) {
        // \'hh, \*, \\ and the like; and none at the very end.
        at += 2
        continue
      }
      at = RTF_WORD.lastIndex
      // A word longer than Word reads.
      if (/[a-zA-Z]/.test(rtf.charAt(at)) && match[2] === undefined && match[1].length === 32) return true
      const word = match[1].toLowerCase()
      if (RTF_LOADING.has(word)) return true
      if (word === 'template' && !isRtfDriveTemplate(rtf, at)) return true
      if (word === 'fldinst') {
        field = rtfFieldName(rtf, at)
        if (field === null || !RTF_FIELDS.has(field)) return true
      }
      if (word === 'datafield' && (field === null || !RTF_FIELDS_WITH_DATA.has(field))) return true
      if (word === 'sn') {
        const name = rtf.slice(at, at + 64)
        const plain = /^[A-Za-z0-9]{1,60}(?=\})/.exec(name)
        if (!plain || RTF_PICTURE_NAME.test(plain[0])) return true
      }
    }
  }
  return !/^[\s\0]*$/.test(rtf.slice(at, at + 4096)) || rtf.length > at + 4096
}

/**
 * A scheme that asks an address, as ANSI, and any with a slash after it, as
 * UTF-16 (one letter is a drive). `file:` and a blank before a letter is text
 * ("Profile: x"): there is no host in it without a slash.
 */
const DOC_SCHEME = /(?:https?|ftps?|smb|davs?|mhtml):|file:(?![ \t\r][a-z0-9\xc0-\xff])|[a-z]\0[a-z0-9+.-]\0:\0[\\/]\0/gi

/** The namespaces of the theme Word writes into a .doc, whole: nothing is asked for at one. */
const NAMESPACE = /^xmlns(?::[a-z0-9]{1,8})?="http:\/\/schemas\.(?:openxmlformats\.org|microsoft\.com)\/[a-z0-9/.-]{1,100}"/i
const NAMESPACE_BEFORE = 'xmlns:'.length + 8 + '="'.length

/** True when the `http:` at `at` is that of such a namespace. */
function isNamespace(doc: Buffer, at: number): boolean {
  const before = doc.toString('latin1', Math.max(0, at - NAMESPACE_BEFORE), at)
  const from = before.lastIndexOf('xmlns')
  return from !== -1 && NAMESPACE.test(before.slice(from) + doc.toString('latin1', at, at + 160))
}

const DOC_PIECE = 256 * 1024
/** The most blanks between a field's mark and its name; more count as hiding one. */
const MAX_BLANKS = 64 * 1024
/** Longer than anything DOC_SCHEME matches. */
const DOC_OVERLAP = 64

const isSlash = (byte: number | undefined): boolean => byte === 0x5c || byte === 0x2f
const isAsciiText = (byte: number | undefined): boolean => byte !== undefined && byte >= 0x20 && byte < 0x7f
const isLatinLetter = (byte: number | undefined): boolean => byte !== undefined && byte >= 0xc0

/** How much text around two slashes, as ANSI, makes them an address's: of plain text, and with letters that are not ASCII. */
const ANSI_AFTER = 5
const ANSI_WINDOW = 16
const ANSI_LETTERS = 2

/**
 * True for two slashes at `at` (of either kind) before a host, as ANSI. Two
 * such bytes are in any picture, so there must be text around them: a path
 * of plain characters after them, or a stretch of text that has them.
 */
function isAnsiHost(doc: Buffer, at: number): boolean {
  if (!isSlash(doc[at]) || !isSlash(doc[at + 1]) || doc[at + 2] === undefined || doc[at + 2] <= 0x20) return false
  let plain = 0
  let path = false
  while (plain < 64 && isAsciiText(doc[at + 2 + plain])) {
    if (plain > 0 && isSlash(doc[at + 2 + plain])) path = true
    plain++
  }
  if (path && plain >= ANSI_AFTER) return true
  const isText = (i: number): boolean => i >= 0 && (isAsciiText(doc[i]) || isLatinLetter(doc[i]))
  let from = at
  while (at - from < ANSI_WINDOW && isText(from - 1)) from--
  let to = at + 2
  while (to - at < ANSI_WINDOW && isText(to)) to++
  for (let begin = from; begin + ANSI_WINDOW <= to; begin++) {
    let letters = 0
    for (let i = begin; i < begin + ANSI_WINDOW; i++) if (isLatinLetter(doc[i])) letters++
    if (letters <= ANSI_LETTERS) return true
  }
  return false
}

/** The same as UTF-16, where the zeros are context enough: any host counts. */
function isWideHost(doc: Buffer, at: number): boolean {
  if (!isSlash(doc[at]) || doc[at + 1] !== 0 || !isSlash(doc[at + 2]) || doc[at + 3] !== 0 || at + 5 >= doc.length) return false
  return doc[at + 5] !== 0 || doc[at + 4] > 0x20
}

/** True for a field mark at `at` before a field that fetches, in characters of `width` bytes, whatever blanks come first. */
function isFetchingMark(doc: Buffer, at: number, width: 1 | 2): boolean {
  const char = (i: number): number => (width === 2 && doc[i + 1] !== 0 ? -1 : (doc[i] ?? -1))
  let i = at + width
  if (width === 2 && doc[at + 1] !== 0) return false
  for (let c = char(i); c === 0x20 || c === 0x22 || c === 0x5c || (c >= 9 && c <= 13); c = char(i)) {
    i += width
    if (i - at > MAX_BLANKS) return true
  }
  let name = ''
  for (let c = char(i); name.length < 20 && /[a-zA-Z]/.test(String.fromCharCode(Math.max(0, c))); c = char(i)) {
    name += String.fromCharCode(c)
    i += width
  }
  if (!FETCHING_FIELDS.includes(name.toUpperCase())) return false
  // The shorter names are in a picture's bytes too: what comes after must fit.
  const next = char(i)
  return next === 0x20 || next === 0x22 || next === 0x5c
}

/**
 * Looks through the bytes of a .doc, yielding now and then. Best effort:
 * hyperlinks are asked about too (a needless question is safe), an address
 * split over two places of the file (its sectors need not be in order) is
 * missed, and so is an ANSI share with next to no text around it.
 */
function* scanDoc(bytes: Uint8Array): Generator<void, boolean> {
  const doc = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let from = 0; from < doc.length; from += DOC_PIECE) {
    yield
    const to = Math.min(doc.length, from + DOC_PIECE)
    for (const { index } of doc.toString('latin1', from, Math.min(doc.length, to + DOC_OVERLAP)).matchAll(DOC_SCHEME)) {
      if (!isNamespace(doc, from + index)) return true
    }
    for (let at = from; at < to; at++) {
      const byte = doc[at]
      if (byte === 0x13) {
        if (isFetchingMark(doc, at, 1) || isFetchingMark(doc, at, 2)) return true
      } else if (byte === 0x5c || byte === 0x2f) {
        if (isWideHost(doc, at) || (isAnsiHost(doc, at) && !isNamespace(doc, at - 'http:'.length))) return true
      }
    }
  }
  return false
}

const startsWith = (bytes: Uint8Array, text: string): boolean => Buffer.from(bytes.subarray(0, text.length)).toString('latin1') === text

/**
 * True when the Word file `bytes` refers to something outside itself that is
 * loaded without a click, or when that cannot be told, or not in time; and
 * once it is stopped.
 */
export async function hasRemoteContent(bytes: Uint8Array, limits: LookLimits = {}): Promise<boolean> {
  const pacer = new Pacer(limits)
  if (startsWith(bytes, 'PK\x03\x04')) return packageRefersOutside(bytes, pacer)
  if (startsWith(bytes, '{\\rtf')) return pacer.run(scanRtf(bytes))
  if (startsWith(bytes, '\xd0\xcf\x11\xe0')) return pacer.run(scanDoc(bytes))
  return true
}
