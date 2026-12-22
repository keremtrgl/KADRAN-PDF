// Text overlays (watermark, page numbers, header and footer) over MuPDF.js,
// run inside one of PdfCore's journal operations. Like core.ts, free of DOM
// and Node imports. Page indices are 0-based and must have been checked by
// the caller.
import * as mupdf from 'mupdf'
import type { OverlayFontId } from '../core/limits'
import { isFatal } from './annots'
import { OVERLAY_FONTS } from './overlayFont'
import { addSubsetFont, registerSystemFont, systemFont } from './systemFonts'
import { directCopy } from './pages'
import type { Overlay } from './types'

/** The space between the page edge and a page number, header or footer, in points. */
const MARGIN = 36

/** `text` with `{n}`, `{total}` and `{date}` filled in; any other braces stay as they are. */
export function expandOverlay(text: string, n: number, total: number, date: string): string {
  return text.replace(/\{(n|total|date)\}/g, (_match, key: string) => (key === 'n' ? String(n) : key === 'total' ? String(total) : date))
}

/**
 * One line of text to place on a page: `anchor` is the share of its width
 * left of the point it is placed at (0 left-aligned, 0.5 centred, 1
 * right-aligned).
 */
interface Piece {
  text: string
  anchor: number
}

/** Where on the page the pieces go: across the middle, turned, or in the top or bottom band. */
type Band = 'middle' | 'top' | 'bottom'

/** The `anchor` of a piece aligned left, centred or right. */
const ANCHORS = { left: 0, center: 0.5, right: 1 } as const

/** What `overlay` draws on the page that is `k`th among `count` chosen pages. */
function layoutOf(overlay: Overlay, k: number, count: number): { band: Band; pieces: { left?: Piece; center?: Piece; right?: Piece } } {
  if (overlay.kind === 'watermark') return { band: 'middle', pieces: { center: { text: overlay.text, anchor: 0.5 } } }
  const n = overlay.start + k
  const total = overlay.start + count - 1
  if (overlay.kind === 'page-numbers') {
    const text = expandOverlay(overlay.format === 'n' ? '{n}' : '{n} / {total}', n, total, '')
    const [vertical, horizontal] = overlay.position.split('-') as ['top' | 'bottom', 'left' | 'center' | 'right']
    return { band: vertical, pieces: { [horizontal]: { text, anchor: ANCHORS[horizontal] } } }
  }
  const part = (text: string, anchor: number): Piece | undefined => {
    const expanded = expandOverlay(text, n, total, overlay.date)
    return expanded.length > 0 ? { text: expanded, anchor } : undefined
  }
  return {
    band: overlay.place === 'header' ? 'top' : 'bottom',
    pieces: { left: part(overlay.left, 0), center: part(overlay.center, 0.5), right: part(overlay.right, 1) }
  }
}

/** A number as a content stream takes it: no exponent, at most 4 decimals. */
function num(x: number): string {
  const rounded = Number(x.toFixed(4))
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

/**
 * Draws `overlay` onto `pages` (ascending). Once per op it adds the font
 * (built-in Helvetica, see `addFont`; or, given `system`, a Windows font
 * from `overlayFont`, cut down to the glyphs the op draws, see
 * `addSubsetFont`), an ExtGState (its opacity: 1 but for a watermark) and
 * two content streams, `q` and `Q`. Then each page wraps its old content in
 * those, gets a new stream at the end of /Contents, and gets the font and
 * the ExtGState in its /Resources as /FOv<n> and /GSOv<n> (n the first
 * number neither name uses on that page; see `addResources`: no page that
 * was not chosen changes). The new stream is marked content (/Artifact,
 * /Pagination, /Watermark, /Header or /Footer). Positions are in page space
 * with /Rotate applied, so a rotated page shows the text upright: a
 * watermark across the middle, turned `angle` degrees counterclockwise;
 * page numbers and header/footer parts 36 pt in from the left or right
 * edge, or centred, with the baseline at 36 + size from the top or 36 from
 * the bottom. Run on the same document, it makes and changes the same
 * objects in the same order every time.
 */
export function applyOverlay(doc: mupdf.PDFDocument, pages: number[], overlay: Overlay, system?: mupdf.Font): void {
  const layouts = pages.map((_index, k) => layoutOf(overlay, k, pages.length))
  const font = system ?? new mupdf.Font('Helvetica')
  const fontRef = system ? addSubsetFont(doc, system, drawnCharacters(layouts)) : addFont(doc, font)
  const state = doc.newDictionary()
  const opacity = overlay.kind === 'watermark' ? overlay.opacity : 1
  state.put('Type', doc.newName('ExtGState')).destroy()
  state.put('ca', opacity).destroy()
  state.put('CA', opacity).destroy()
  const stateRef = doc.addObject(state)
  const push = doc.addStream('q\n', {})
  const pop = doc.addStream('Q\n', {})
  try {
    // Each character is looked up in the font once per op: a lookup is a call into WASM.
    const known = new Map<string, { hex: string; advance: number }>()
    const glyph = (c: string): { hex: string; advance: number } => {
      let found = known.get(c)
      if (!found) {
        const gid = font.encodeCharacter(c)
        found = { hex: hex4(gid), advance: font.advanceGlyph(gid, 0) }
        known.set(c, found)
      }
      return found
    }
    const width = (text: string): number => {
      let w = 0
      for (const c of text) w += glyph(c).advance
      return w
    }
    const glyphs = (text: string): string => {
      let hex = ''
      for (const c of text) hex += glyph(c).hex
      return hex
    }
    // Every page is looked at before any is changed: a change makes MuPDF
    // look up the next page it loads in the page tree again, which on 500
    // pages took longer than all the rest.
    const placed = pages.map((index) => {
      const loaded = doc.loadPage(index)
      try {
        return { page: loaded.getObject(), bounds: loaded.getBounds(), toPdf: mupdf.Matrix.invert(loaded.getTransform()) }
      } finally {
        loaded.destroy()
      }
    })
    const copies: Copies = new Map()
    try {
      placed.forEach(({ page, bounds, toPdf }, k) => {
        const { band, pieces } = layouts[k]
        const [x0, y0, x1, y1] = bounds
        const size = overlay.size
        const angle = overlay.kind === 'watermark' ? overlay.angle : 0
        const y = band === 'middle' ? (y0 + y1) / 2 : band === 'top' ? y0 + MARGIN + size : y1 - MARGIN
        const xs = { left: x0 + MARGIN, center: (x0 + x1) / 2, right: x1 - MARGIN }
        let text = ''
        for (const place of ['left', 'center', 'right'] as const) {
          const piece = pieces[place]
          if (!piece) continue
          let m = mupdf.Matrix.concat(mupdf.Matrix.translate(-width(piece.text) * piece.anchor, 0), mupdf.Matrix.scale(size, -size))
          m = mupdf.Matrix.concat(m, mupdf.Matrix.rotate(-angle))
          m = mupdf.Matrix.concat(m, mupdf.Matrix.translate(xs[place], y))
          m = mupdf.Matrix.concat(m, toPdf)
          text += `${m.map(num).join(' ')} Tm <${glyphs(piece.text)}> Tj\n`
        }
        const n = addResources(doc, page, fontRef, stateRef, copies)
        const subtype = band === 'middle' ? 'Watermark' : band === 'top' ? 'Header' : 'Footer'
        const [r, g, b] = overlay.color.map(num)
        const content =
          `q\n/Artifact <</Type /Pagination /Subtype /${subtype}>> BDC\n/GSOv${n} gs\n${r} ${g} ${b} rg\n` +
          `BT\n/FOv${n} 1 Tf\n${text}ET\nEMC\nQ\n`
        const stream = doc.addStream(content, {})
        // Content that leaves q open keeps its cm or clip past one Q: close them all.
        const open = unclosedSaves(doc, page)
        const close = open > 0 ? doc.addStream('Q\n'.repeat(open + 1), {}) : null
        try {
          wrapContents(doc, page, push, close ?? pop, stream)
        } finally {
          stream.destroy()
          close?.destroy()
        }
      })
    } finally {
      for (const { page } of placed) page.destroy()
      for (const { ref } of copies.values()) ref.destroy()
    }
  } finally {
    push.destroy()
    pop.destroy()
    stateRef.destroy()
    state.destroy()
    fontRef.destroy()
    // A Windows font belongs to the registry, which keeps it for later ops.
    if (!system) font.destroy()
  }
}

/** A glyph id as four hex digits, as an Identity-H string shows it. */
const hex4 = (gid: number): string => gid.toString(16).padStart(4, '0')

/** Every character the pieces of `layouts` draw, once each. */
function drawnCharacters(layouts: ReturnType<typeof layoutOf>[]): Set<string> {
  const chars = new Set<string>()
  for (const { pieces } of layouts) {
    for (const piece of [pieces.left, pieces.center, pieces.right]) if (piece) for (const c of piece.text) chars.add(c)
  }
  return chars
}

/**
 * `font` as new objects of `doc` (Type0, Identity-H, with ToUnicode), made
 * in a throwaway document and grafted in. `doc.addFont` is not used on
 * `doc` itself: MuPDF remembers the font object it added to a document and
 * hands it out again, even after an undo took that object away, which
 * leaves the text without a font.
 */
function addFont(doc: mupdf.PDFDocument, font: mupdf.Font): mupdf.PDFObject {
  const scratch = new mupdf.PDFDocument()
  try {
    const ref = scratch.addFont(font)
    try {
      return doc.graftObject(ref)
    } finally {
      ref.destroy()
    }
  } finally {
    scratch.destroy()
  }
}

/**
 * Registers the bytes of Windows font `id` for overlays, free text and
 * form fields (see systemFonts.ts); the first bytes registered under an id
 * stay. Takes `bytes` over.
 */
export function registerOverlayFont(id: OverlayFontId, bytes: Uint8Array): void {
  registerSystemFont(id, bytes)
}

/**
 * MuPDF's font for Windows font `id`, when it is registered, MuPDF can load
 * it, and it has a glyph for every character of `texts` and every digit
 * (page numbers fill those in); null otherwise.
 */
export function overlayFont(id: OverlayFontId, texts: string[]): mupdf.Font | null {
  const font = systemFont(id)
  if (!font) return null
  for (const c of `${texts.join('')}0123456789`) if (font.encodeCharacter(c) === 0) return null
  return font
}

/**
 * The copies of shared /Resources one op made, by the printed form of what
 * was shared ("4 0 R", or an inherited dictionary written out): the new
 * object and the n of its names.
 */
type Copies = Map<string, { ref: mupdf.PDFObject; n: number }>

/**
 * Puts `fontRef` and `stateRef` into the /Resources of `page` under the
 * first /FOv<n> and /GSOv<n> they do not use yet, and returns n. A page
 * with a direct /Resources dictionary of its own gets the names there.
 * /Resources it shares by reference, or inherits, are not changed: the page
 * gets a copy with the names added, a new object that every chosen page
 * sharing the same /Resources gets too (`copies`).
 */
function addResources(doc: mupdf.PDFDocument, page: mupdf.PDFObject, fontRef: mupdf.PDFObject, stateRef: mupdf.PDFObject, copies: Copies): number {
  const own = page.get('Resources')
  try {
    if (own.isDictionary() && !own.isIndirect()) return addNames(doc, own, fontRef, stateRef)
    const source = own.isNull() ? page.getInheritable('Resources') : own
    try {
      const key = source.toString()
      let copy = copies.get(key)
      if (!copy) {
        const dict = copyDictionary(doc, source)
        try {
          const n = addNames(doc, dict, fontRef, stateRef)
          copy = { ref: doc.addObject(dict), n }
        } finally {
          dict.destroy()
        }
        copies.set(key, copy)
      }
      page.put('Resources', copy.ref)
      return copy.n
    } finally {
      if (source !== own) source.destroy()
    }
  } finally {
    own.destroy()
  }
}

/** Adds /FOv<n> and /GSOv<n> to `resources`, a direct dictionary, for the first n neither is used for; returns n. */
function addNames(doc: mupdf.PDFDocument, resources: mupdf.PDFObject, fontRef: mupdf.PDFObject, stateRef: mupdf.PDFObject): number {
  const fonts = ownDictionary(doc, resources, 'Font')
  const states = ownDictionary(doc, resources, 'ExtGState')
  try {
    const used = (dict: mupdf.PDFObject, key: string): boolean => {
      const value = dict.get(key)
      try {
        return !value.isNull()
      } finally {
        value.destroy()
      }
    }
    let n = 1
    while (used(fonts, `FOv${n}`) || used(states, `GSOv${n}`)) n++
    fonts.put(`FOv${n}`, fontRef)
    states.put(`GSOv${n}`, stateRef)
    return n
  } finally {
    fonts.destroy()
    states.destroy()
  }
}

/**
 * The dictionary `key` of `holder` as a direct dictionary of its own, put
 * there first when needed: a copy of the one it refers to, or an empty one.
 */
function ownDictionary(doc: mupdf.PDFDocument, holder: mupdf.PDFObject, key: string): mupdf.PDFObject {
  const own = holder.get(key)
  if (own.isDictionary() && !own.isIndirect()) return own
  try {
    const copy = copyDictionary(doc, own)
    holder.put(key, copy)
    return copy
  } finally {
    own.destroy()
  }
}

/**
 * A new direct dictionary with the entries of `dict` (empty when it is no
 * dictionary). Makes no new objects: direct values are copied, what it
 * refers to is shared.
 */
function copyDictionary(doc: mupdf.PDFDocument, dict: mupdf.PDFObject): mupdf.PDFObject {
  const copy = doc.newDictionary()
  if (dict.isDictionary()) {
    dict.forEach((value, name) => {
      const item = directCopy(doc, value)
      copy.put(String(name), item)
      if (item !== value) item.destroy()
      value.destroy()
    })
  }
  return copy
}

const isWhite = (b: number): boolean => b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0x0c || b === 0x00
/** ( ) < > [ ] { } / % */
const isDelimiter = (b: number): boolean =>
  b === 0x28 || b === 0x29 || b === 0x3c || b === 0x3e || b === 0x5b || b === 0x5d || b === 0x7b || b === 0x7d || b === 0x2f || b === 0x25

/**
 * What content stream `data` does to the q open before it: `net` q
 * opened (less those closed) and `low`, the lowest that count reaches
 * (0 or less). With d open before it, max(d + net, net - low) are open
 * after it: a Q closes one (a Q too many closes none). Strings, names,
 * comments and inline image data are skipped.
 */
function saveEffect(data: Uint8Array): { net: number; low: number } {
  let depth = 0
  let low = 0
  const n = data.length
  let i = 0
  while (i < n) {
    const b = data[i]
    if (isWhite(b)) {
      i++
    } else if (b === 0x25) {
      // A comment, to the end of the line.
      while (i < n && data[i] !== 0x0a && data[i] !== 0x0d) i++
    } else if (b === 0x28) {
      // A string: balanced parentheses, backslash escapes.
      let nest = 1
      i++
      while (i < n && nest > 0) {
        const c = data[i]
        if (c === 0x5c) i += 2
        else {
          if (c === 0x28) nest++
          else if (c === 0x29) nest--
          i++
        }
      }
    } else if (b === 0x3c && data[i + 1] === 0x3c) {
      // A dictionary opens (a BDC's properties).
      i += 2
    } else if (b === 0x3c) {
      // A hex string.
      while (i < n && data[i] !== 0x3e) i++
      i++
    } else if (b === 0x2f) {
      // A name.
      i++
      while (i < n && !isWhite(data[i]) && !isDelimiter(data[i])) i++
    } else if (isDelimiter(b)) {
      i++
    } else {
      const start = i
      while (i < n && !isWhite(data[i]) && !isDelimiter(data[i])) i++
      if (i - start === 1 && b === 0x71) depth++
      else if (i - start === 1 && b === 0x51) low = Math.min(low, --depth)
      else if (i - start === 2 && b === 0x49 && data[start + 1] === 0x44) {
        // ID: inline image data up to a white-space delimited EI.
        i++
        while (i < n && !(data[i] === 0x45 && data[i + 1] === 0x49 && isWhite(data[i - 1]) && (i + 2 >= n || isWhite(data[i + 2]) || isDelimiter(data[i + 2])))) i++
        i += 2
      }
    }
  }
  return { net: depth, low }
}

/**
 * The `saveEffect` of each content stream read so far, by document and by
 * object number and /Length: an overlay reads every page's content, and
 * reading it was most of its time, so an undo and redo or a second overlay
 * on the same document reads nothing again. A save replays on a reopened
 * shadow copy, a new document, and still reads every page once. A stream
 * changed in place keeps its number but hardly ever its length; without a
 * numeric /Length nothing is remembered. Kadran does not change content
 * streams in place: an op that does must clear its document's entry.
 */
const effects = new WeakMap<mupdf.PDFDocument, Map<string, { net: number; low: number }>>()

/** The `saveEffect` of content stream `stream` of `doc`, remembered when it is an indirect object. */
function effectOf(doc: mupdf.PDFDocument, stream: mupdf.PDFObject): { net: number; low: number } {
  let key: string | null = null
  if (stream.isIndirect()) {
    const length = stream.get('Length')
    try {
      if (length.isNumber()) key = `${stream.asIndirect()} ${length.asNumber()}`
    } finally {
      length.destroy()
    }
  }
  let known = effects.get(doc)
  if (!known) {
    known = new Map()
    effects.set(doc, known)
  }
  const kept = key === null ? undefined : known.get(key)
  if (kept) return kept
  const buffer = stream.readStream()
  try {
    const effect = saveEffect(buffer.asUint8Array())
    if (key !== null) known.set(key, effect)
    return effect
  } finally {
    buffer.destroy()
  }
}

/** How many q the content streams of `page` leave open; 0 when they cannot be read. */
function unclosedSaves(doc: mupdf.PDFDocument, page: mupdf.PDFObject): number {
  const contents = page.get('Contents')
  try {
    const streams: mupdf.PDFObject[] = []
    if (contents.isArray()) for (let i = 0; i < contents.length; i++) streams.push(contents.get(i))
    else streams.push(contents)
    let depth = 0
    try {
      for (const stream of streams) {
        if (!stream.isStream()) continue
        const { net, low } = effectOf(doc, stream)
        depth = Math.max(depth + net, net - low)
      }
    } finally {
      for (const stream of streams) stream.destroy()
    }
    return depth
  } catch (e) {
    if (isFatal(e)) throw e
    return 0
  } finally {
    contents.destroy()
  }
}

/** Sets the /Contents of `page` to [push, ...its old streams, pop, stream], a new direct array. */
function wrapContents(
  doc: mupdf.PDFDocument,
  page: mupdf.PDFObject,
  push: mupdf.PDFObject,
  pop: mupdf.PDFObject,
  stream: mupdf.PDFObject
): void {
  const contents = page.get('Contents')
  const list = doc.newArray()
  try {
    list.push(push)
    if (contents.isArray()) {
      for (let i = 0; i < contents.length; i++) {
        const item = contents.get(i)
        list.push(item)
        item.destroy()
      }
    } else if (!contents.isNull()) {
      list.push(contents)
    }
    list.push(pop)
    list.push(stream)
    page.put('Contents', list)
  } finally {
    list.destroy()
    contents.destroy()
  }
}
