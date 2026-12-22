// The Windows fonts the engine may draw with: registered by id (the main
// process reads the files; see `registerOverlayFont`), loaded into MuPDF on
// first use and kept for later ops and replays. Overlays stamp text with
// them directly. Free text and form field values are drawn by MuPDF, which
// asks for a fallback font when its own fonts lack a character: for the
// scripts those lack (Azerbaijani ə, Vietnamese, Hebrew, Arabic, Simplified
// Chinese) it is served one of these, and the whole font MuPDF then embeds
// is replaced by a subset of the glyphs the appearance draws.
import * as mupdf from 'mupdf'
import type { OverlayFontId } from '../core/limits'
import { OVERLAY_FONTS } from './overlayFont'

/** A WebAssembly trap; `isFatal` of annots.ts, which this module must not import. */
const isTrap = (e: unknown): boolean => e instanceof Error && e.name === 'RuntimeError'

/**
 * The registered fonts, by id: their bytes until first use, then MuPDF's
 * font (which holds a copy of them). Shared by every document of the
 * engine; a loaded font is never destroyed, as MuPDF's fallback cache may
 * hold it.
 */
const registered = new Map<OverlayFontId, { bytes: Uint8Array | null; font: mupdf.Font | null }>()

/** Registers the bytes of Windows font `id`; the first bytes registered under an id stay. Takes `bytes` over. */
export function registerSystemFont(id: OverlayFontId, bytes: Uint8Array): void {
  if (!registered.has(id)) registered.set(id, { bytes, font: null })
}

/** MuPDF's font for Windows font `id`, loaded on first use; null when it is not registered or MuPDF cannot load it. */
export function systemFont(id: OverlayFontId): mupdf.Font | null {
  const entry = registered.get(id)
  if (!entry) return null
  if (!entry.font) {
    if (!entry.bytes) return null
    try {
      entry.font = new mupdf.Font(OVERLAY_FONTS[id].name, entry.bytes, OVERLAY_FONTS[id].subfont)
    } catch (e) {
      if (isTrap(e)) throw e
      entry.bytes = null
      return null
    }
    entry.bytes = null
  }
  return entry.font
}

/**
 * The fonts an edit wanted for an appearance and had to do without. Such a
 * font stays out of every appearance for the rest of the session, even when
 * it is registered later: a save, a new file or a recovery replays the
 * edits, and a replay that had the font would make other objects than the
 * edit did. So whatever the order fonts and edits come in, and whichever
 * document they are for, an edit and its replay always have the same fonts.
 * (Overlays name their font in the op and are refused without it: they use
 * `systemFont`.)
 */
const missed = new Set<OverlayFontId>()
let editing = false

/** Runs an edit (or its replay): a font it asks for in vain is `missed` from then on. */
export function withFixedFonts<R>(edit: () => R): R {
  const outer = editing
  editing = true
  try {
    return edit()
  } finally {
    editing = outer
  }
}

/** Windows font `id` for an appearance; null when there is none, or an edit has had to do without it before. */
function appearanceFont(id: OverlayFontId): mupdf.Font | null {
  if (missed.has(id)) return null
  const font = systemFont(id)
  if (!font && editing) missed.add(id)
  return font
}

/** MuPDF's generic names when it asks for a fallback font; any other name is a font a PDF names, left to MuPDF. */
const GENERIC_NAMES = new Set(['', 'undefined', 'serif', 'sans-serif'])

/**
 * The font MuPDF is given when it asks for a fallback (`name` generic, or a
 * CJK style with an ordering as `script`): Arial for Latin, Hebrew and
 * Arabic, Microsoft YaHei for Simplified Chinese. Every other script
 * (Greek, Cyrillic, Japanese, Korean, ...) MuPDF draws with its own fonts
 * as before: null. So does the plain "serif" without a script, which MuPDF
 * asks for with every text that is not ASCII and then draws nothing with.
 */
export function fallbackFont(name: string, script: string): mupdf.Font | null {
  if (script === 'CN') return appearanceFont('yahei')
  if (!GENERIC_NAMES.has(name)) return null
  return script === 'Latin' || script === 'Hebrew' || script === 'Arabic' ? appearanceFont('arial') : null
}

mupdf.installLoadFontFunction((name, script) => {
  try {
    return fallbackFont(String(name), String(script))
  } catch {
    // Nothing may be thrown back into MuPDF: it draws with its own fonts.
    return null
  }
})

/** The registered font whose PDF name is `baseFont`, when it is loaded. */
function loadedByName(baseFont: string): mupdf.Font | null {
  for (const [id, entry] of registered) if (entry.font && OVERLAY_FONTS[id].name === baseFont) return entry.font
  return null
}

/** The glyph ids drawn with font resource `name` in content stream `content` (MuPDF's appearance streams: `/F1 12 Tf`, `<0041...>`). */
function glyphsDrawn(content: string, name: string): number[] {
  const gids = new Set<number>()
  let current = ''
  for (const match of content.matchAll(/\/([^\s/<>[\]()]+)\s+[-+\d.]+\s+Tf|<([0-9A-Fa-f\s]*)>/g)) {
    if (match[1] !== undefined) current = match[1]
    else if (current === name) {
      const hex = match[2].replace(/\s+/g, '')
      for (let i = 0; i + 4 <= hex.length; i += 4) gids.add(parseInt(hex.slice(i, i + 4), 16))
    }
  }
  return [...gids].sort((a, b) => a - b)
}

const hex4 = (n: number): string => n.toString(16).padStart(4, '0')

/** A ToUnicode CMap mapping each glyph id of `glyphs` (Identity-H codes) to its character, in the BMP. */
export function toUnicodeCMap(glyphs: Map<number, string>): string {
  const entries = [...glyphs].sort(([a], [b]) => a - b).map(([gid, c]) => `<${hex4(gid)}> <${hex4(c.charCodeAt(0))}>`)
  let body = ''
  // A bfchar block holds at most 100 entries.
  for (let i = 0; i < entries.length; i += 100) {
    const block = entries.slice(i, i + 100)
    body += `${block.length} beginbfchar\n${block.join('\n')}\nendbfchar\n`
  }
  return (
    '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n' +
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n' +
    '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n' +
    '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' +
    body +
    'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n'
  )
}

/**
 * Each glyph of `gids` mapped to the character of `text` it draws, when
 * every one of them is a character's glyph in `font` (BMP only); null
 * otherwise (shaping drew forms no character maps to).
 */
function glyphText(font: mupdf.Font, gids: number[], text: string): Map<number, string> | null {
  const wanted = new Set(gids)
  const map = new Map<number, string>()
  for (const c of text) {
    if (c.length !== 1) continue
    const gid = font.encodeCharacter(c)
    if (wanted.has(gid) && !map.has(gid)) map.set(gid, c)
  }
  return map.size === wanted.size ? map : null
}

/**
 * Each font's objects as `addFont` makes them, in a document of their own,
 * made once: `addFont` reckons the widths of every glyph, which takes about
 * a second for Microsoft YaHei. A subset starts from a copy of them
 * (`graftObject` shares the font file's bytes). Kept for the session,
 * outside MAX_PACKED_BYTES: a document holding a whole font (some 20 MB of
 * the WebAssembly heap for YaHei), made only once a font is subset, as
 * MuPDF keeps the font itself for as long anyway.
 */
const bases = new WeakMap<mupdf.Font, { doc: mupdf.PDFDocument; ref: mupdf.PDFObject }>()

/** `font`'s objects as new objects of `scratch`, as `scratch.addFont(font)` would make them. */
function addFontFast(scratch: mupdf.PDFDocument, font: mupdf.Font): mupdf.PDFObject {
  let base = bases.get(font)
  if (!base) {
    const doc = new mupdf.PDFDocument()
    base = { doc, ref: doc.addFont(font) }
    bases.set(font, base)
  }
  return scratch.graftObject(base.ref)
}

/** A number per font, for the keys of `packs`. */
const fontKeys = new WeakMap<mupdf.Font, number>()
let nextFontKey = 1
const keyOf = (font: mupdf.Font): number => {
  let key = fontKeys.get(font)
  if (key === undefined) {
    key = nextFontKey++
    fontKeys.set(font, key)
  }
  return key
}

/** A compressed scratch document holding a subset font as object `num`. */
interface Pack {
  bytes: Uint8Array
  num: number
}

/**
 * The subsets made so far, by font and glyphs (and characters, for a
 * ToUnicode), the most recently used last: the same subset is asked for
 * again by every replay of an op (each save replays the ops since the last
 * one on the shadow copy), and making one costs about 100 ms. A subset
 * depends only on its key, so a remembered one gives the same objects.
 */
const packs = new Map<string, Pack>()
let packedBytes = 0
/** How many bytes of subsets `packs` keeps; one CJK subset is some 15 to 60 KB. */
const MAX_PACKED_BYTES = 16 * 1024 * 1024

/** The pack under `key`, made by `make` (and kept) when there is none; null when `make` gives none. */
function packed(key: string, make: () => Pack | null): Pack | null {
  const known = packs.get(key)
  if (known) {
    packs.delete(key)
    packs.set(key, known)
    return known
  }
  const made = make()
  if (!made) return null
  packs.set(key, made)
  packedBytes += made.bytes.length
  for (const [old, pack] of packs) {
    if (packedBytes <= MAX_PACKED_BYTES || old === key) break
    packs.delete(old)
    packedBytes -= pack.bytes.length
  }
  return made
}

/**
 * A scratch document with `font` drawing glyphs `gids` on its one page,
 * subset (`subsetFonts` cuts the font down to what its pages show), then
 * `finish` run on the font's object, saved compressed.
 */
function packSubset(font: mupdf.Font, gids: number[], finish?: (scratch: mupdf.PDFDocument, ref: mupdf.PDFObject) => void): Pack {
  const scratch = new mupdf.PDFDocument()
  try {
    const ref = addFontFast(scratch, font)
    try {
      const resources = scratch.addObject({ Font: { F: ref } })
      const page = scratch.addPage([0, 0, 1, 1], 0, resources, `BT\n/F 1 Tf\n<${gids.map(hex4).join('')}> Tj\nET\n`)
      scratch.insertPage(-1, page)
      page.destroy()
      resources.destroy()
      scratch.subsetFonts()
      finish?.(scratch, ref)
      const buffer = scratch.saveToBuffer('compress')
      try {
        return { bytes: buffer.asUint8Array().slice(), num: ref.asIndirect() }
      } finally {
        buffer.destroy()
      }
    } finally {
      ref.destroy()
    }
  } finally {
    scratch.destroy()
  }
}

/** Runs `use` on the object of `pack`, in the pack opened again. */
function withPacked<R>(pack: Pack, use: (obj: mupdf.PDFObject) => R): R {
  const opened = mupdf.Document.openDocument(pack.bytes, 'application/pdf')
  try {
    const pdf = opened.asPDF()
    if (!pdf) throw new Error('The font could not be packed')
    const obj = pdf.newIndirect(pack.num)
    try {
      return use(obj)
    } finally {
      obj.destroy()
    }
  } finally {
    opened.destroy()
  }
}

/**
 * A subset of `font` with glyphs `gids` (ids kept), Flate-compressed (see
 * `packSubset`). The font file bytes as stored, and /Length1.
 */
function subsetFile(font: mupdf.Font, gids: number[]): { raw: Uint8Array; length1: number } | null {
  const pack = packed(`${keyOf(font)}|file|${gids.join(',')}`, () => packSubset(font, gids))
  if (!pack) return null
  return withPacked(pack, (obj) => {
    const file = obj.get('DescendantFonts', 0, 'FontDescriptor', 'FontFile2')
    const length1 = file.get('Length1')
    try {
      if (!file.isStream()) return null
      const raw = file.readRawStream()
      try {
        return { raw: raw.asUint8Array().slice(), length1: length1.isNumber() ? length1.asNumber() : 0 }
      } finally {
        raw.destroy()
      }
    } finally {
      length1.destroy()
      file.destroy()
    }
  })
}

/**
 * `font` as new objects of `doc` (Type0, Identity-H), holding only the
 * glyphs of `chars` (see `packSubset`), its streams Flate-compressed: an
 * incremental save of `doc` writes new streams as they are, and a subset
 * CJK font file is some 200 KB uncompressed. Only the scratch document is
 * subset, so no font of `doc` is touched. The glyph ids stay as they were,
 * so the font still measures and encodes the text. MuPDF's ToUnicode gives
 * a glyph that several characters share (Latin ə and Cyrillic ә in Arial,
 * say) to one of them: it is replaced by one mapping each glyph to the
 * character drawn with it, so the text is found and copied as it was typed.
 */
export function addSubsetFont(doc: mupdf.PDFDocument, font: mupdf.Font, chars: Set<string>): mupdf.PDFObject {
  const glyphs = new Map<number, string>()
  for (const c of chars) {
    const gid = font.encodeCharacter(c)
    if (!glyphs.has(gid)) glyphs.set(gid, c)
  }
  const key = `${keyOf(font)}|type0|${[...glyphs].map(([gid, c]) => `${gid}=${c.codePointAt(0)}`).join(',')}`
  const pack = packed(key, () =>
    packSubset(font, [...glyphs.keys()], (scratch, ref) => {
      const toUnicode = scratch.addStream(toUnicodeCMap(glyphs), {})
      ref.put('ToUnicode', toUnicode)
      toUnicode.destroy()
    })
  )
  if (!pack) throw new Error('The font could not be packed')
  return withPacked(pack, (obj) => doc.graftObject(obj))
}

/** Font objects made by `subsetAppearanceFonts`; whoever makes the map destroys them. */
export type SubsetFonts = Map<string, mupdf.PDFObject>

/** How large a font file of an appearance must be before it is subset: what MuPDF embeds whole is 1 MB and more. */
const SUBSET_FROM = 64 * 1024

/**
 * After MuPDF drew the appearance of annotation or widget `obj` (its /AP
 * /N) with `text`, swaps each registered Windows font it embedded whole
 * for a new font object with a subset of the glyphs the appearance draws.
 * Its ToUnicode maps each glyph to the character of `text` it draws when
 * it can (MuPDF's gives a glyph several characters share, Latin ə and
 * Cyrillic ә in Arial, to one of them), so the text is found and copied as
 * it was typed. The whole font
 * stays where MuPDF keeps it for later appearances, which get subsets of
 * their own; nothing saved refers to it, so it is not written.
 *
 * Chinese text MuPDF draws with a CJK font it does not embed (Adobe-GB1,
 * UTF-16 codes; see markChinese in annots.ts): with Microsoft YaHei
 * registered, which MuPDF measured the text with, that font is swapped for
 * a YaHei subset (Identity-H) and the strings drawn with it are recoded to
 * its glyph ids, so every viewer and printer draws the characters. A
 * string YaHei cannot draw all of is left as MuPDF wrote it.
 *
 * `made` holds the subsets made for one op, by what they were made from:
 * the widgets of one field, which draw the same text, share them.
 *
 * Run on the same document and op it makes the same objects every time.
 */
export function subsetAppearanceFonts(doc: mupdf.PDFDocument, obj: mupdf.PDFObject, text: string, made: SubsetFonts): void {
  const held: mupdf.PDFObject[] = []
  const hold = (o: mupdf.PDFObject): mupdf.PDFObject => {
    held.push(o)
    return o
  }
  try {
    const ap = hold(obj.get('AP', 'N'))
    if (!ap.isStream()) return
    const fonts = hold(ap.get('Resources', 'Font'))
    if (!fonts.isDictionary()) return
    const swaps: [string, mupdf.Font, mupdf.PDFObject][] = []
    const chinese: string[] = []
    fonts.forEach((ref, key) => {
      hold(ref)
      const base = hold(ref.get('BaseFont'))
      const font = base.isName() ? loadedByName(base.asName()) : null
      const file = hold(ref.get('DescendantFonts', 0, 'FontDescriptor', 'FontFile2'))
      if (font && file.isStream() && hold(file.get('Filter')).isNull() && hold(file.get('Length')).asNumber() >= SUBSET_FROM) {
        swaps.push([String(key), font, ref])
      } else if (isUnembeddedGB(ref, hold)) {
        chinese.push(String(key))
      }
    })
    if (swaps.length === 0 && chinese.length === 0) return
    const buffer = ap.readStream()
    let content: string
    try {
      content = buffer.asString()
    } finally {
      buffer.destroy()
    }
    for (const [key, font, ref] of swaps) {
      const gids = glyphsDrawn(content, key)
      const source = `${ref.isIndirect() ? ref.asIndirect() : key}|${gids.join(',')}`
      const known = made.get(source)
      if (known) {
        fonts.put(key, known)
        continue
      }
      const subset = subsetFile(font, gids)
      if (!subset) continue
      const glyphs = glyphText(font, gids, text)
      const changes: Record<string, mupdf.PDFObject> = {}
      if (glyphs) changes.ToUnicode = hold(doc.addStream(toUnicodeCMap(glyphs), {}))
      const file = hold(doc.addRawStream(subset.raw, { Filter: 'FlateDecode', Length1: subset.length1 }))
      const descriptor = hold(doc.addObject(hold(copyOf(doc, hold(ref.get('DescendantFonts', 0, 'FontDescriptor')), { FontFile2: file }))))
      const cid = hold(doc.addObject(hold(copyOf(doc, hold(ref.get('DescendantFonts', 0)), { FontDescriptor: descriptor }))))
      const descendants = hold(doc.newArray())
      descendants.push(cid)
      const type0 = doc.addObject(hold(copyOf(doc, ref, { ...changes, DescendantFonts: descendants })))
      made.set(source, type0)
      fonts.put(key, type0)
    }
    const yahei = chinese.length > 0 ? appearanceFont('yahei') : null
    if (!yahei) return
    let changed = false
    for (const key of chinese) {
      const recoding = recoded(content, key, yahei)
      if (!recoding) continue
      const source = `yahei|${[...recoding.chars].join('')}`
      const subset = made.get(source) ?? addSubsetFont(doc, yahei, recoding.chars)
      made.set(source, subset)
      fonts.put(key, subset)
      content = recoding.content
      changed = true
    }
    if (changed) ap.writeStream(content)
  } finally {
    for (const o of held) o.destroy()
  }
}

/** Whether font `ref` is a Type0 font MuPDF draws CJK text with, Adobe-GB1 and UTF-16 codes, with no font file. */
function isUnembeddedGB(ref: mupdf.PDFObject, hold: (o: mupdf.PDFObject) => mupdf.PDFObject): boolean {
  const encoding = hold(ref.get('Encoding'))
  if (!encoding.isName() || !/^UniGB-UTF16-[HV]$/.test(encoding.asName())) return false
  const descriptor = hold(ref.get('DescendantFonts', 0, 'FontDescriptor'))
  if (!descriptor.isDictionary()) return false
  return ['FontFile', 'FontFile2', 'FontFile3'].every((name) => hold(descriptor.get(name)).isNull())
}

/**
 * `content` with each string drawn with font resource `name` (hex, UTF-16
 * codes, as MuPDF writes CJK text) recoded to the glyph ids of `font`, and
 * the characters drawn; null when a code is outside the BMP, `font` has no
 * glyph for one, or nothing is drawn with `name`.
 */
function recoded(content: string, name: string, font: mupdf.Font): { content: string; chars: Set<string> } | null {
  let current = ''
  let ok = true
  const chars = new Set<string>()
  const out = content.replace(/\/([^\s/<>[\]()]+)\s+[-+\d.]+\s+Tf|<([0-9A-Fa-f\s]*)>/g, (match, font1: string | undefined, hex: string | undefined) => {
    if (font1 !== undefined) {
      current = font1
      return match
    }
    if (current !== name || hex === undefined) return match
    const codes = hex.replace(/\s+/g, '')
    if (codes.length % 4 !== 0) ok = false
    let gids = ''
    for (let i = 0; ok && i < codes.length; i += 4) {
      const c = String.fromCharCode(parseInt(codes.slice(i, i + 4), 16))
      const gid = /[\ud800-\udfff]/.test(c) ? 0 : font.encodeCharacter(c)
      if (gid === 0) ok = false
      chars.add(c)
      gids += hex4(gid)
    }
    return ok ? `<${gids}>` : match
  })
  return ok && chars.size > 0 ? { content: out, chars } : null
}

/**
 * A new direct dictionary with the entries of `dict`, `changes` put over
 * them. Direct arrays and dictionaries are copied (a direct object belongs
 * to one container); what they refer to is shared.
 */
function copyOf(doc: mupdf.PDFDocument, dict: mupdf.PDFObject, changes: Record<string, mupdf.PDFObject>): mupdf.PDFObject {
  const deep = (obj: mupdf.PDFObject): mupdf.PDFObject => {
    if (obj.isIndirect() || !(obj.isArray() || obj.isDictionary())) return obj
    const out = obj.isArray() ? doc.newArray() : doc.newDictionary()
    obj.forEach((value, key) => {
      const item = deep(value)
      if (out.isArray()) out.push(item)
      else out.put(String(key), item)
      if (item !== value) item.destroy()
      value.destroy()
    })
    return out
  }
  const copy = doc.newDictionary()
  dict.forEach((value, key) => {
    if (String(key) in changes) {
      value.destroy()
      return
    }
    const item = deep(value)
    copy.put(String(key), item)
    if (item !== value) item.destroy()
    value.destroy()
  })
  for (const [key, value] of Object.entries(changes)) copy.put(key, value)
  return copy
}
