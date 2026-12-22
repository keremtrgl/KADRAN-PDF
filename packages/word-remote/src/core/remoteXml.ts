/**
 * Looks in one XML part of a Word package for what makes Word or LibreOffice
 * ask an address by itself, without a click. OOXML and ODF are both looked
 * for in every part, whatever its name. A part is read as Latin-1 or UTF-16:
 * all that matters here is ASCII. What could be read in more than one way
 * counts as asking an address.
 *
 * Pure TypeScript (no Node, no DOM): usable from a worker and from main.
 * Kadran PDF's src/main/convert/remoteContent.ts reads the whole file (the
 * package, .rtf, .doc); its src/main/convert/remoteXml.ts keeps its own
 * xmlText and xmlReading, which use node:buffer. xmlBytes.ts has the same
 * two without Node, re-exported here. remotePackage.ts compares the parts'
 * hyperlinks.
 */

export { xmlReading, xmlText } from './xmlBytes'

/** Fields that read from elsewhere when they are updated, some as the file opens. */
export const FETCHING_FIELDS: readonly string[] = [
  'INCLUDEPICTURE',
  'INCLUDETEXT',
  'INCLUDE',
  'IMPORT',
  'LINK',
  'DDE',
  'DDEAUTO',
  'RD',
  'DATABASE'
]

/** How much of a field's code is kept: its name is at its start. */
const MAX_CODE = 256

/**
 * Adds to what is kept of a field's code, from its name on. '' means it has
 * no name yet, and a field nested there could make it.
 */
const addToCode = (code: string, text: string): string =>
  code.length >= MAX_CODE ? code : (code + text).replace(/^[\s"\\\x00-\x1f]+/, '')

/** True when a field's code begins with one of FETCHING_FIELDS, in any case, or not with a plain name. */
function isFetchingCode(code: string): boolean {
  if (code === '' || code.startsWith('=')) return false
  const name = /^[A-Za-z0-9_]{1,200}/.exec(code)?.[0] ?? ''
  const next = code.charAt(name.length)
  return name === '' || !(next === '' || /[\s"\\(;,]/.test(next)) || FETCHING_FIELDS.includes(name.toUpperCase())
}

/** An address as readers take it: without the white space around it and the control characters in it. */
const clean = (address: string): string => address.replace(/[\x00-\x1f]/g, '').trim()

/**
 * True for a plain path on a lettered drive (`C:\…`, `file:///C:/…`), which
 * is how Word writes the template of an ordinary document. No network is
 * involved, unless the letter is that of a mapped network drive: that is not
 * told apart here.
 */
const isDrivePath = (address: string): boolean => /^(?:file:\/\/\/)?[a-z]:[\\/]/i.test(clean(address))

const isDataUri = (address: string): boolean => /^data:/i.test(address)

/** The longest value that is looked at; a longer one counts as an address (but embedded data). */
const MAX_VALUE = 8 * 1024

/** True for an address in an `href` or a `src` that leaves the package and is not on a lettered drive. */
function leavesPackage(address: string): boolean {
  let path = clean(address)
  // `..` alone is the document an object is in.
  if (path === '' || path === '..' || path.startsWith('#') || isDataUri(path)) return false
  // LibreOffice's form too: /C:/…
  if (isDrivePath(path) || /^\/[a-z]:\//i.test(path)) return false
  try {
    path = decodeURIComponent(path)
  } catch {
    // Not percent-encoded: as it is.
  }
  return /^\/|[:\\]/.test(path) || path.split('/').includes('..')
}

/** Up at the beginning only, then folders and a name, none of them dots. */
const PATH_UP = /^(?:\.\.\/){1,16}(?:(?!\.{1,2}(?:\/|$))[^/\\:%?#\x00-\x1f]+(?:\/|$))+$/

/** A short, plain path up from the folder the file was saved in, as LibreOffice writes a local template's. */
const isPathUp = (address: string): boolean => address.length <= 260 && PATH_UP.test(address)

/** Elements whose address is followed on a click only: hyperlinks, VML shapes with one, image map areas, forms. */
const CLICKED: ReadonlySet<string> = new Set([
  ...['a', 'hyperlink', 'form', 'area-rectangle', 'area-circle', 'area-polygon'],
  ...['shape', 'rect', 'roundrect', 'oval', 'line', 'polyline', 'arc', 'curve', 'group']
])

/** Attributes that hold an address of their own (not a relationship's id). */
const ADDRESSES: ReadonlySet<string> = new Set(['href', 'src', 'althref', 'image-data'])

/** The most relationship ids that are kept of a file; with more it is asked about. */
export const MAX_IDS = 100_000

/** Elements that use a hyperlink relationship as one, and the attributes that hold a relationship's id. */
const HYPERLINK_USERS: ReadonlySet<string> = new Set(['hyperlink', 'hlinkclick', 'hlinkhover', 'hlinkmouseover'])
const ID_NAMES: ReadonlySet<string> = new Set(['id', 'embed', 'link', 'href', 'pict', 'relid'])

/**
 * Relationships to a part of the package itself that makes Word load more:
 * HTML and other files it imports, ActiveX controls and web add-ins, which
 * may have addresses of their own.
 */
const LOADING_PARTS: ReadonlySet<string> = new Set(['afchunk', 'control', 'webextension', 'webextensiontaskpanes'])

/** The longest a relationship's type, id or mode, and a namespace, may be. */
const MAX_NAME = 512

/** A scheme, or a host after two slashes of either kind. */
const ABSOLUTE = /^(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const REFERENCE = /&(?:#x([0-9a-f]{1,8})|#([0-9]{1,8})|(amp|lt|gt|quot|apos));/gi
/** A reference that is not read here: a DTD's entity, a number of many digits. */
const OTHER_REFERENCE = /&(?!(?:#x[0-9a-f]{1,8}|#[0-9]{1,8}|amp|lt|gt|quot|apos);)/i

/** The text without its references; null with one that is not read here. */
function unescape(value: string): string | null {
  if (!value.includes('&')) return value
  if (OTHER_REFERENCE.test(value)) return null
  return value.replace(REFERENCE, (whole, hex?: string, decimal?: string, name?: string) => {
    if (name !== undefined) return ENTITIES[name.toLowerCase()]
    const code = hex !== undefined ? parseInt(hex, 16) : Number(decimal)
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole
  })
}

const isSpaceOrTag = (byte: number): boolean => byte === 0x3c || byte === 0x20 || byte === 9 || byte === 10 || byte === 13

export type XmlKind = 'plain' | 'utf16le' | 'utf16be'

/**
 * How a part that begins with `head` is read: 'other' when it is not XML,
 * 'unreadable' when its encoding is none that is read here (UTF-32, EBCDIC).
 */
export function xmlKind(head: Uint8Array): XmlKind | 'other' | 'unreadable' {
  const [a, b, c, d] = head
  if ((a === 0xff && b === 0xfe && c === 0 && d === 0) || (a === 0 && b === 0 && c === 0xfe && d === 0xff)) return 'unreadable'
  if ((a === 0x3c && b === 0 && c === 0 && d === 0) || (a === 0 && b === 0 && c === 0 && d === 0x3c)) return 'unreadable'
  if (a === 0x4c && b === 0x6f && c === 0xa7 && d === 0x94) return 'unreadable'
  if ((a === 0xff && b === 0xfe) || (b === 0 && isSpaceOrTag(a))) return 'utf16le'
  if ((a === 0xfe && b === 0xff) || (a === 0 && b !== undefined && isSpaceOrTag(b))) return 'utf16be'
  let at = a === 0xef && b === 0xbb && c === 0xbf ? 3 : 0
  while (at < head.length && head[at] !== 0x3c && isSpaceOrTag(head[at])) at++
  // Nothing but white space so far: it may be XML.
  return at === head.length || head[at] === 0x3c ? 'plain' : 'other'
}

/** The encodings in which what is looked for reads as ASCII, and those of UTF-16. */
const PLAIN_ENCODING = /^(?:utf-?8|us-ascii|ascii|iso-?8859-\d{1,2}|windows-125\d)$/i
const UTF16_ENCODING = /^(?:utf-?16(?:le|be)?|ucs-2|unicode)$/i

// XML's own white space: in Latin-1, \s would take a byte of a UTF-8 letter for a space.
const TAG_NAME = /[^ \t\r\n/>"'<=]+/y
const ATTRIBUTE = /[ \t\r\n]*([^ \t\r\n/>"'<=]+)[ \t\r\n]*=[ \t\r\n]*(?:"([^"]*)"|'([^']*)')/y
const TAG_END = /[ \t\r\n]*(\/?)>/y

/**
 * The DTDs that are known, and none is loaded for: the public one drawing
 * programs name in every SVG, and OpenOffice.org's of a manifest.
 */
const KNOWN_DTD =
  /<!DOCTYPE[ \t\r\n]{1,8}(?:svg[ \t\r\n]{1,8}PUBLIC[ \t\r\n]{1,8}"-\/\/W3C\/\/DTD SVG [0-9. A-Za-z]{1,20}\/\/EN"[ \t\r\n]{1,8}"http:\/\/www\.w3\.org\/[\w./-]{1,100}"|manifest:manifest[ \t\r\n]{1,8}PUBLIC[ \t\r\n]{1,8}"-\/\/OpenOffice\.org\/\/DTD Manifest 1\.0\/\/EN"[ \t\r\n]{1,8}"Manifest\.dtd")[ \t\r\n]{0,8}>/y

/** The most attributes of one element, and fields one inside another. */
const MAX_ATTRIBUTES = 500
const MAX_FIELD_DEPTH = 1000

/** How much is looked at between two yields, in characters; a tag and an attribute count as some more. */
const STEP = 64 * 1024
const TAG_WORK = 100

const localName = (name: string): string => name.slice(name.lastIndexOf(':') + 1).toLowerCase()
const prefixOf = (name: string): string => name.slice(0, Math.max(0, name.lastIndexOf(':'))).toLowerCase()

/** What one part has to do with hyperlink relationships, compared over the package (remotePackage.ts). */
export interface XmlLinks {
  /** A relationships part: the ids of its hyperlinks, as comparableId gives them. */
  hyperlinks: string[]
  /** Any other: the relationship ids that something other than a hyperlink uses. */
  used: Set<string>
  /** The encodings the part declares, in small letters. */
  encodings: string[]
}

/**
 * An id as it is compared: what readers may take for the same one is the same
 * (letters in another case, blanks or invisible characters in it).
 */
const comparableId = (id: string): string => id.replace(/[^A-Za-z0-9_.-]/g, '').toLowerCase()

/** An id that is read in one way, blanks around it aside. */
const PLAIN_ID = /^[ \t\r\n]*[A-Za-z0-9_.-]+[ \t\r\n]*$/

interface Attribute {
  prefix: string
  name: string
  value: string
}

/** The value of the attribute `name`, whatever its prefix; '' without it, null when it cannot be read. */
function valueOf(attributes: Attribute[], name: string): string | null {
  const value = attributes.find((attribute) => attribute.name === name)?.value ?? ''
  return value.length > MAX_VALUE ? null : unescape(value)
}

/** True when a name is there twice (in another case or namespace): other readers may take the other. */
const isAmbiguous = (attributes: Attribute[]): boolean =>
  new Set(attributes.map((attribute) => attribute.name)).size !== attributes.length

/** True for a relationship that Word follows by itself to somewhere outside the file. */
function isLoadedRelationship(attributes: Attribute[], links: XmlLinks): boolean {
  if (isAmbiguous(attributes)) return true
  const target = valueOf(attributes, 'target')
  const fullType = valueOf(attributes, 'type')
  const mode = valueOf(attributes, 'targetmode')?.trim().toLowerCase()
  const id = valueOf(attributes, 'id')
  if (target === null || fullType === null || mode === undefined || id === null) return true
  if (fullType.length > MAX_NAME || id.length > MAX_NAME || mode.length > MAX_NAME) return true
  // The last segment: the same for the transitional and the strict namespace.
  const type = fullType.slice(fullType.lastIndexOf('/') + 1).trim().toLowerCase()
  if (type === 'hyperlink') {
    if (!PLAIN_ID.test(id)) return true
    links.hyperlinks.push(comparableId(id))
    return links.hyperlinks.length > MAX_IDS
  }
  if (mode !== '' && mode !== 'internal') return !isDrivePath(target)
  return LOADING_PARTS.has(type) || (ABSOLUTE.test(clean(target)) && !isDrivePath(target))
}

/** True for an attribute of `element` that holds an address outside the package, followed without a click. */
function isLoadedAddress(element: string, { name, value }: Attribute): boolean {
  if (name === 'href' && CLICKED.has(element)) return false
  if (value.length > MAX_VALUE) return !isDataUri(value.slice(0, 16)) && !value.startsWith('#')
  const address = unescape(value)
  return address === null || (leavesPackage(address) && !(element === 'template' && isPathUp(address)))
}

/** True for a processing instruction that names a stylesheet, or an encoding other than the one the part is read in. */
function isRefusedInstruction(text: string, utf16: boolean, links: XmlLinks): boolean {
  if (text.length > MAX_NAME) return true
  if (/^xml-stylesheet\b/i.test(text)) return true
  if (!/^xml[ \t\r\n]/i.test(text)) return false
  const encoding = /[ \t\r\n]encoding[ \t\r\n]*=[ \t\r\n]*["']([^"']*)["']/i.exec(text)
  if (encoding === null) return /encoding/i.test(text)
  const name = encoding[1].trim().toLowerCase()
  links.encodings.push(name)
  return !(utf16 ? UTF16_ENCODING : PLAIN_ENCODING).test(name)
}

/** The longest SVG whose CSS is looked at; a longer one counts as loading something. */
const MAX_SVG = 16 * 1024 ** 2

/** Yields now and then. True when CSS in an SVG loads something: an @import, or a url() that is neither of the file's own nor embedded data. */
function* stylesLoad(text: string): Generator<void, boolean> {
  if (text.length > MAX_SVG) return true
  const css = text.toLowerCase()
  yield
  if (css.includes('@import')) return true
  let steps = 0
  for (let at = css.indexOf('url('); at !== -1; at = css.indexOf('url(', at + 4)) {
    if (++steps % 5000 === 0) yield
    const address = css.slice(at + 4, at + 64).replace(/&(?:quot|apos|#39|#34);/g, '').replace(/["'\s]/g, '')
    if (!address.startsWith('#') && !address.startsWith('data:')) return true
  }
  return false
}

/**
 * WordprocessingML's fields in one part. A field's code is read only when
 * there is one way to: between the field's begin and its separator or end
 * nothing may stand but WordprocessingML that is not deleted or left out
 * (properties aside). Each call answers true for a field that fetches, or
 * one that is not so.
 */
class Fields {
  private readonly open: { code: string; inCode: boolean }[] = []
  /** How deep in run, paragraph or control properties, whose elements have no text of a field. */
  private properties = 0
  inInstruction = false

  private get inCode(): boolean {
    return this.open.at(-1)?.inCode === true
  }

  start(element: string, isWord: boolean, attributes: Attribute[], closed: boolean): boolean {
    // Nothing but text belongs in an instruction.
    if (this.inInstruction) return true
    const isField = element === 'fldchar' || element === 'instrtext' || element === 'fldsimple' || element === 'delinstrtext'
    if (isField && (!isWord || this.properties > 0 || isAmbiguous(attributes))) return true
    if (isWord && (element === 'rpr' || element === 'ppr' || element === 'sdtpr')) {
      if (!closed) this.properties++
      return false
    }
    if (this.inCode && this.properties === 0) {
      if (!isWord || element === 'del' || element === 'movefrom' || element === 't' || element === 'deltext') return true
    }
    switch (element) {
      case 'delinstrtext':
        return true
      case 'instrtext':
        this.inInstruction = !closed
        // The result of a field in another's code is of that code, which has a name by then.
        return !this.open.some((field) => field.inCode)
      case 'fldsimple': {
        const code = valueOf(attributes, 'instr')
        return code === null || isFetchingCode(addToCode('', code)) || (this.inCode && this.open.at(-1)!.code === '')
      }
      case 'fldchar':
        return this.char(valueOf(attributes, 'fldchartype'))
      default:
        return false
    }
  }

  end(element: string, isWord: boolean): void {
    this.inInstruction = false
    if (isWord && (element === 'rpr' || element === 'ppr' || element === 'sdtpr') && this.properties > 0) this.properties--
  }

  text(raw: string, escaped: boolean): boolean {
    const field = this.open.at(-1)
    if (!this.inInstruction || !field?.inCode || field.code.length >= MAX_CODE) return false
    // A long one is data after the name; without its last, perhaps cut, reference.
    const piece = raw.length > MAX_VALUE ? raw.slice(0, MAX_VALUE).replace(/&[^;]{0,16}$/, '') : raw
    const value = escaped ? unescape(piece) : piece
    if (value === null) return true
    field.code = addToCode(field.code, value)
    return raw.length > MAX_VALUE && field.code.length < MAX_CODE
  }

  left(): boolean {
    return this.open.length > 0
  }

  private char(type: string | null): boolean {
    const field = this.open.at(-1)
    if (type === 'begin') {
      if (this.open.length >= MAX_FIELD_DEPTH || (field?.inCode && field.code === '')) return true
      // No fetching name begins so: what the inner field gives cannot make one.
      if (field?.inCode && !FETCHING_FIELDS.some((name) => name.startsWith(field.code.toUpperCase()))) field.code += ' '
      this.open.push({ code: '', inCode: true })
      return false
    }
    if (!field || (type !== 'separate' && type !== 'end')) return true
    if (field.inCode ? isFetchingCode(field.code) : type === 'separate') return true
    field.inCode = false
    if (type === 'end') this.open.pop()
    return false
  }
}

/**
 * Looks through one part, yielding now and then: true when it refers to
 * something outside the file that is loaded without a click, or when that
 * cannot be told (not well-formed, a DTD, an encoding not read here).
 * `utf16`: how `text` was read. Linear in the length of `text`.
 */
export function* scanXml(text: string, utf16: boolean, links: XmlLinks): Generator<void, boolean> {
  if (text.includes('\0')) return true
  /** The prefixes of a namespace of relationship ids. */
  const relations = new Set(['r'])
  /** Whether a prefix always stands for WordprocessingML ('' for the default namespace). */
  const word = new Map<string, boolean>()
  const fields = new Fields()
  let root = ''
  let depth = 0
  let at = 0
  let work = 0
  while (at < text.length) {
    if (work >= STEP) {
      work = 0
      yield
    }
    const open = text.indexOf('<', at)
    work += (open === -1 ? text.length : open) - at + TAG_WORK
    if (fields.inInstruction && fields.text(text.slice(at, open === -1 ? text.length : open), true)) return true
    if (open === -1) break

    if (text[open + 1] === '!') {
      const comment = text.startsWith('<!--', open)
      if (!comment && !text.startsWith('<![CDATA[', open)) {
        // A DTD may name files and make entities.
        KNOWN_DTD.lastIndex = open
        if (!KNOWN_DTD.test(text)) return true
        at = KNOWN_DTD.lastIndex
        continue
      }
      const end = text.indexOf(comment ? '-->' : ']]>', open + (comment ? 4 : 9))
      if (end === -1) return true
      if (!comment && fields.text(text.slice(open + 9, end), false)) return true
      work += end - open
      at = end + 3
      continue
    }
    if (text[open + 1] === '?') {
      const end = text.indexOf('?>', open + 2)
      if (end === -1 || isRefusedInstruction(text.slice(open + 2, end), utf16, links)) return true
      at = end + 2
      continue
    }

    TAG_NAME.lastIndex = open + (text[open + 1] === '/' ? 2 : 1)
    const tag = TAG_NAME.exec(text)
    if (!tag || tag[0].length > MAX_NAME) return true
    const element = localName(tag[0])
    const prefix = prefixOf(tag[0])
    at = TAG_NAME.lastIndex
    if (text[open + 1] === '/') {
      TAG_END.lastIndex = at
      const end = TAG_END.exec(text)
      if (!end || end[1] !== '' || --depth < 0) return true
      fields.end(element, word.get(prefix) === true)
      at = TAG_END.lastIndex
      continue
    }

    const attributes: Attribute[] = []
    for (;;) {
      if (work >= STEP) {
        work = 0
        yield
      }
      ATTRIBUTE.lastIndex = at
      const match = ATTRIBUTE.exec(text)
      if (!match) break
      work += match[0].length + TAG_WORK
      at = ATTRIBUTE.lastIndex
      if (match[1].length > MAX_NAME) return true
      attributes.push({ prefix: prefixOf(match[1]), name: localName(match[1]), value: match[2] ?? match[3] })
      if (attributes.length > MAX_ATTRIBUTES) return true
    }
    TAG_END.lastIndex = at
    const end = TAG_END.exec(text)
    if (!end) return true
    at = TAG_END.lastIndex
    const closed = end[1] !== ''
    if (!closed) depth++
    if (root === '') root = element

    for (const attribute of attributes) {
      if (attribute.prefix !== 'xmlns' && !(attribute.prefix === '' && attribute.name === 'xmlns')) continue
      const bound = attribute.prefix === '' ? '' : attribute.name
      const uri = attribute.value.length > MAX_NAME ? null : unescape(attribute.value)?.trim().toLowerCase()
      if (uri === null || uri === undefined) return true
      if (bound !== '' && uri.includes('relationships')) relations.add(bound)
      const isMain = uri.endsWith('/wordprocessingml/2006/main') || uri.endsWith('/wordprocessingml/main')
      word.set(bound, isMain && word.get(bound) !== false)
    }
    const isWord = word.get(prefix) === true
    for (const attribute of attributes) {
      const { name, value } = attribute
      if (attribute.prefix === 'xmlns') continue
      if (relations.has(attribute.prefix) || (attribute.prefix !== '' && ID_NAMES.has(name) && word.get(attribute.prefix) !== true)) {
        // What is no id (an address) is looked at below.
        const isLong = value.length > MAX_NAME
        if (isLong && relations.has(attribute.prefix)) return true
        const id = isLong ? '' : unescape(value)
        if (id === null) return true
        if (!HYPERLINK_USERS.has(element)) links.used.add(comparableId(id))
        if (links.used.size > MAX_IDS) return true
      }
      work += ADDRESSES.has(name) ? value.length : 0
      if (ADDRESSES.has(name) && isLoadedAddress(element, attribute)) return true
      // What every relative address in it is relative to.
      if (attribute.prefix === 'xml' && name === 'base') return true
      if (work >= STEP) {
        work = 0
        yield
      }
    }

    if (element === 'relationship' && isLoadedRelationship(attributes, links)) return true
    // A mail merge source that is not a relationship; ODF's DDE links; an encrypted part, which cannot be read here.
    if (element === 'connectstring' || element === 'udl' || element.startsWith('dde-') || element === 'encryption-data') return true
    if (fields.start(element, isWord, attributes, closed)) return true
  }
  // Not cut off: every element is closed, every field ended.
  if (root === '' || depth !== 0 || fields.left()) return true
  return root === 'svg' && (yield* stylesLoad(text))
}

/**
 * scanXml run to its end at once, without yielding: true when the part
 * `text` refers to something outside the file that is loaded without a
 * click, or when that cannot be told. `utf16`: whether `text` was read as
 * UTF-16 (xmlKind). `links` is filled as scanXml fills it; pass one to
 * compare the parts' hyperlinks (remotePackage.ts).
 *
 * This alone is not the whole check of a package: it misses the external
 * hyperlinks of .rels parts and whether a part is read as it is written. The
 * whole check, as Kadran PDF's packageRefersOutside does it: for each XML
 * part (xmlKind, xmlText) scanXml filling its links, then xmlReading of the
 * part ('doubtful' counts as referring outside), then hyperlinksLoad over all
 * the parts, with the same limits (MAX_IDS, part and total sizes).
 */
export function xmlRefersOutside(text: string, utf16: boolean, links: XmlLinks = { hyperlinks: [], used: new Set(), encodings: [] }): boolean {
  const scan = scanXml(text, utf16, links)
  for (;;) {
    const step = scan.next()
    if (step.done) return step.value
  }
}
