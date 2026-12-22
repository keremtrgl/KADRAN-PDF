// Page ops over MuPDF.js, run inside one of PdfCore's journal operations.
// Like core.ts, free of DOM and Node imports. Page indices are 0-based and
// must have been checked by the caller.
import * as mupdf from 'mupdf'
import { deleteChains, isFatal } from './annots'
import {
  annotNumbers,
  detachOutline,
  dropLinksTo,
  eachEntry,
  pruneFields,
  subtypeOf,
  type ReplyIndex
} from './links'
import type { PageSize, PageTurn } from './types'

/** A /Rotate value as MuPDF reads it: the nearest multiple of 90, 0..270. */
function normalRotate(value: number): number {
  const turns = Math.round(value / 90) % 4
  return ((turns + 4) % 4) * 90
}

/**
 * Turns `pages` clockwise by `by`: each page's /Rotate (its own, or the one
 * it inherits from the page tree) becomes `(old + by) % 360`, written on the
 * page itself.
 */
export function rotatePages(doc: mupdf.PDFDocument, pages: number[], by: PageTurn): void {
  for (const index of pages) {
    const page = doc.findPage(index)
    try {
      const rotate = page.getInheritable('Rotate')
      let old = 0
      try {
        if (rotate.isNumber()) old = normalRotate(rotate.asNumber())
      } finally {
        rotate.destroy()
      }
      // put() hands back the number it wrapped as a PDFObject.
      const value: mupdf.PDFObject = page.put('Rotate', (old + by) % 360)
      value.destroy()
    } finally {
      page.destroy()
    }
  }
}

/**
 * Deletes `pages` (ascending, not all of them) and first cleans up what
 * would point at them afterwards, in this order: (1) the replies to their
 * annotations on the other pages, the replies to those and so on, with
 * their popups; (2) the links of the other pages that go to them; (3) their
 * widgets from the /Kids of their fields, and a field left without widgets
 * from the field tree; (4) the targets of the outline items that go to them
 * (the items stay). Then MuPDF deletes the pages, last first. The order is
 * fixed, so a replay changes the same objects the same way.
 */
export function deletePages(doc: mupdf.PDFDocument, pages: number[], index: ReplyIndex): void {
  const gone = new Set(pages)
  const keep: number[] = []
  for (let i = 0; i < doc.countPages(); i++) if (!gone.has(i)) keep.push(i)
  const pageNums = new Set<number>()
  const roots = pages.flatMap((page) => {
    const obj = doc.findPage(page)
    try {
      if (obj.isIndirect()) pageNums.add(obj.asIndirect())
    } finally {
      obj.destroy()
    }
    return annotNumbers(doc, page).map((num) => ({ page, num }))
  })
  deleteChains(doc, index, roots, gone)
  dropLinksTo(doc, gone, keep)
  pruneFields(doc, pageNums)
  detachOutline(doc, gone)
  for (const page of [...pages].sort((a, b) => b - a)) doc.deletePage(page)
}

/**
 * Moves `pages` (ascending) to position `to` of the pages left without
 * them, in the same order: MuPDF deletes them, last first, and inserts the
 * same page objects again. Their object numbers stay, and with them every
 * outline item, link, annotation and widget that refers to them.
 */
export function movePages(doc: mupdf.PDFDocument, pages: number[], to: number): void {
  const objects = pages.map((page) => doc.findPage(page))
  try {
    // A page lands under another /Pages node: what it inherited from its
    // old one is written on the page first.
    for (const obj of objects) pinInheritables(doc, obj)
    for (const page of [...pages].sort((a, b) => b - a)) doc.deletePage(page)
    objects.forEach((obj, k) => doc.insertPage(to + k, obj))
  } finally {
    for (const obj of objects) obj.destroy()
  }
}

/** The page attributes a page can inherit from the page tree (PDF 32000-1, 7.7.3.4). */
const INHERITABLE = ['Resources', 'MediaBox', 'CropBox', 'Rotate'] as const

/**
 * Writes on `page` each inheritable attribute it does not hold itself but
 * inherits. Indirect values are shared by reference, direct containers are
 * copied (a direct object has one parent), so no object is created.
 */
function pinInheritables(doc: mupdf.PDFDocument, page: mupdf.PDFObject): void {
  for (const key of INHERITABLE) {
    const own = page.get(key)
    try {
      if (!own.isNull()) continue
    } finally {
      own.destroy()
    }
    const inherited = page.getInheritable(key)
    try {
      if (inherited.isNull()) continue
      const copy = directCopy(doc, inherited)
      page.put(key, copy)
      if (copy !== inherited) copy.destroy()
    } finally {
      inherited.destroy()
    }
  }
}

/** `obj` itself unless it is a direct array or dictionary; those are copied, deeply. */
export function directCopy(doc: mupdf.PDFDocument, obj: mupdf.PDFObject): mupdf.PDFObject {
  if (obj.isIndirect() || !(obj.isArray() || obj.isDictionary())) return obj
  const copy = obj.isArray() ? doc.newArray() : doc.newDictionary()
  obj.forEach((value, key) => {
    const item = directCopy(doc, value)
    if (copy.isArray()) copy.push(item)
    else copy.put(key, item)
    if (item !== value) item.destroy()
    value.destroy()
  })
  return copy
}

/** Inserts an empty page of `size` (no /Rotate) at position `at`. */
export function insertBlank(doc: mupdf.PDFDocument, at: number, size: PageSize): void {
  const page = doc.addPage([0, 0, size.width, size.height], 0, {}, '')
  try {
    doc.insertPage(at, page)
  } finally {
    page.destroy()
  }
}

/** How deep the field walks follow /Kids; real forms nest a few levels at most. */
const MAX_FIELD_DEPTH = 32

/**
 * Inserts the pages `pages` of the PDF `srcBytes` (its page indices, checked
 * by the caller; inserted in this order) at position `at` of `dst`, with
 * their annotations, popups and replies, their form widgets and fields, and
 * their links. Works on any document: the open one inside a journal
 * operation, or a new one.
 *
 * The source is opened afresh and prepared on that throwaway copy: the
 * annotations of the chosen pages lose /P and /StructParent (and their
 * references to annotations that do not come along), and the fields keep
 * only the widgets of the chosen pages, a field left without any dropping
 * out; no action, destination or other value of theirs that reaches a page
 * stays (`cutPageActions`, `cutFieldActions`). Then, with one graft map, each page is grafted to the end of `dst`
 * and moved to `at + k`; each annotation but a link is grafted, gets the new
 * page as /P and goes into that page's /Annots; links are made again, one
 * to a chosen page going to that page's new index, one to another page
 * dropped, a URI link kept; the root fields of the chosen widgets go into
 * /AcroForm /Fields (made when missing), and a root field whose name is in
 * `names` is renamed `name (n)`, n the first free number from 2. Every root
 * field name the insert adds goes into `names` (the root field names of
 * `dst`, see `rootFieldNames`). The form-wide /DA, /DR and
 * /NeedAppearances come along too (`addFields`), and so do the layers,
 * hidden ones staying hidden (`addLayers`). The source outline does not
 * come along.
 * Run on the same `dst` and bytes, it makes and changes the same objects in
 * the same order every time.
 */
export function insertFrom(dst: mupdf.PDFDocument, srcBytes: Uint8Array, pages: number[], at: number, names: Set<string>): void {
  const src = openSource(srcBytes)
  try {
    const { roots, retargets } = prepareSource(src, pages)
    const map = dst.newGraftMap()
    try {
      pages.forEach((page, k) => graftPageTo(dst, map, src, page, at + k))
      pages.forEach((page, k) => graftAnnots(dst, map, src, page, at + k, at, retargets))
      pages.forEach((page, k) => copyLinks(dst, src, pages, at, page, at + k))
      addFields(dst, map, src, roots, names)
      addLayers(dst, map, src)
    } finally {
      map.destroy()
    }
  } finally {
    src.destroy()
  }
}

/** The /T of every root field (an entry of /AcroForm /Fields) of `doc`. */
export function rootFieldNames(doc: mupdf.PDFDocument): Set<string> {
  const names = new Set<string>()
  const trailer = doc.getTrailer()
  try {
    const fields = trailer.get('Root', 'AcroForm', 'Fields')
    try {
      if (!fields.isArray()) return names
      for (let i = 0; i < fields.length; i++) {
        const field = fields.get(i)
        try {
          if (!field.isDictionary()) continue
          const title = field.get('T')
          try {
            if (title.isString()) names.add(title.asString())
          } finally {
            title.destroy()
          }
        } finally {
          field.destroy()
        }
      }
      return names
    } finally {
      fields.destroy()
    }
  } finally {
    trailer.destroy()
  }
}

function openSource(bytes: Uint8Array): mupdf.PDFDocument {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf')
  const pdf = doc.asPDF()
  if (!pdf) {
    doc.destroy()
    throw new Error('Not a PDF document')
  }
  return pdf
}

/**
 * An action (/A) or destination (/Dest) of a source annotation that goes to
 * chosen page `k` (its place in `pages`): `prepareSource` leaves a null where
 * the page goes in the destination array, `graftAnnots` puts the new page there.
 */
interface Retarget {
  key: 'A' | 'Dest'
  k: number
}

/** How many objects `reachesPage` looks at, and how deep, before it takes the answer to be yes. */
const MAX_REACH = 10_000
const MAX_REACH_DEPTH = 64

/**
 * Whether `obj` is, or reaches through references and containers, a page
 * object or a page tree node (/Type /Page or /Pages). Grafted, such a value
 * would bring the source page tree along.
 */
function reachesPage(obj: mupdf.PDFObject): boolean {
  const seen = new Set<number>()
  let budget = MAX_REACH
  const walk = (o: mupdf.PDFObject, depth: number): boolean => {
    // Too big or too deep to tell: taken to be yes, so the value is dropped.
    if (--budget < 0 || depth > MAX_REACH_DEPTH) return true
    if (o.isIndirect()) {
      if (seen.has(o.asIndirect())) return false
      seen.add(o.asIndirect())
    }
    if (o.isDictionary()) {
      const type = o.get('Type')
      try {
        if (type.isName() && (type.asName() === 'Page' || type.asName() === 'Pages')) return true
      } finally {
        type.destroy()
      }
    } else if (!o.isArray()) {
      return false
    }
    let found = false
    o.forEach((value) => {
      if (!found && walk(value, depth + 1)) found = true
      value.destroy()
    })
    return found
  }
  return walk(obj, 0)
}

/**
 * When `value` (under `key` of an annotation) is a plain go-to a page
 * (/Dest [page …], or /A with only /Type, /S /GoTo and such a /D), the
 * source index of that page and the rest of the destination array;
 * otherwise null.
 */
function goToPage(
  value: mupdf.PDFObject,
  key: 'A' | 'Dest',
  pageIndex: ReadonlyMap<number, number>
): { page: number; rest: mupdf.PDFObject[] } | null {
  let dest: mupdf.PDFObject
  if (key === 'A') {
    if (!value.isDictionary()) return null
    let plain = true
    value.forEach((item, name) => {
      if (name === 'S') plain &&= item.isName() && item.asName() === 'GoTo'
      else if (name !== 'D' && name !== 'Type') plain = false
      item.destroy()
    })
    if (!plain) return null
    dest = value.get('D')
  } else {
    dest = value
  }
  const rest: mupdf.PDFObject[] = []
  let ok = false
  try {
    if (!dest.isArray() || dest.length < 1) return null
    const first = dest.get(0)
    let page: number | undefined
    try {
      page = first.isIndirect() ? pageIndex.get(first.asIndirect()) : undefined
    } finally {
      first.destroy()
    }
    if (page === undefined) return null
    for (let i = 1; i < dest.length; i++) {
      const item = dest.get(i)
      rest.push(item)
      if (reachesPage(item)) return null
    }
    ok = true
    return { page, rest }
  } finally {
    if (!ok) for (const item of rest) item.destroy()
    if (dest !== value) dest.destroy()
  }
}

/**
 * Takes off annotation `entry` (on the throwaway source copy) every /A,
 * /Dest and /AA trigger that reaches a page (see `reachesPage`). A plain
 * go-to a chosen page (`chosen`: source index to place k) is put back as a
 * go-to with a null for the page when `entry` is indirect, and returned for
 * `graftAnnots` to finish; /AA triggers are dropped either way.
 */
function cutPageActions(
  src: mupdf.PDFDocument,
  entry: mupdf.PDFObject,
  pageIndex: ReadonlyMap<number, number>,
  chosen: ReadonlyMap<number, number>
): Retarget[] {
  const kept: Retarget[] = []
  for (const key of ['Dest', 'A'] as const) {
    const value = entry.get(key)
    try {
      if (value.isNull() || !reachesPage(value)) continue
      const target = goToPage(value, key, pageIndex)
      entry.delete(key)
      if (!target) continue
      const k = chosen.get(target.page)
      try {
        if (k === undefined || !entry.isIndirect()) continue
        const dest = src.newArray()
        const hole = src.newNull()
        dest.push(hole)
        hole.destroy()
        for (const item of target.rest) dest.push(item)
        if (key === 'Dest') {
          entry.put('Dest', dest)
        } else {
          const action = src.newDictionary()
          const goTo = src.newName('GoTo')
          action.put('S', goTo)
          action.put('D', dest)
          entry.put('A', action)
          goTo.destroy()
          action.destroy()
        }
        dest.destroy()
        kept.push({ key, k })
      } finally {
        for (const item of target.rest) item.destroy()
      }
    } finally {
      value.destroy()
    }
  }
  dropTriggers(entry)
  return kept
}

/** Takes off `entry`'s /AA each trigger that reaches a page (see `reachesPage`), and /AA itself when none is left. */
function dropTriggers(entry: mupdf.PDFObject): void {
  const triggers = entry.get('AA')
  try {
    if (triggers.isDictionary()) {
      const doomed: string[] = []
      let left = 0
      triggers.forEach((action, name) => {
        if (reachesPage(action)) doomed.push(String(name))
        else left++
        action.destroy()
      })
      if (left === 0 && doomed.length > 0) entry.delete('AA')
      else for (const name of doomed) triggers.delete(name)
    } else if (!triggers.isNull() && reachesPage(triggers)) {
      entry.delete('AA')
    }
  } finally {
    triggers.destroy()
  }
}

/** What `dropPageValues` leaves alone on a field node: its tree, and /AA (`dropTriggers` goes through it). */
const FIELD_KEYS: ReadonlySet<string> = new Set(['Parent', 'Kids', 'AA'])

/**
 * What it leaves alone on an annotation, a widget included: its field
 * (/Parent, /Kids; see `cutFieldActions`), the annotations it refers to
 * (/IRT, /Popup, made safe by `prepareSource`), and /A, /Dest, /AA, which
 * `cutPageActions` went through (a go-to it kept has a null for its page).
 */
const ANNOT_KEYS: ReadonlySet<string> = new Set(['Parent', 'Kids', 'IRT', 'Popup', 'A', 'Dest', 'AA'])

/** Deletes each value of dictionary `node`, under a key not in `keep`, that reaches a page (see `reachesPage`). */
function dropPageValues(node: mupdf.PDFObject, keep: ReadonlySet<string>): void {
  const doomed: string[] = []
  node.forEach((value, key) => {
    const name = String(key)
    if (!keep.has(name) && reachesPage(value)) doomed.push(name)
    value.destroy()
  })
  for (const name of doomed) node.delete(name)
}

/**
 * Takes off every field node of the root fields `roots` and their /Kids (on
 * the throwaway source copy) that is not a widget (widgets are annotations,
 * see `prepareSource`) each value that reaches a page: its /A, /Dest, a stray
 * /P, anything else but /Parent and /Kids, and each such trigger of its /AA.
 * Nothing is rebuilt. Grafted, such a value would bring the source page tree
 * along.
 */
function cutFieldActions(src: mupdf.PDFDocument, roots: number[]): void {
  const seen = new Set<number>()
  const visit = (node: mupdf.PDFObject, depth: number): void => {
    if (!node.isDictionary() || depth > MAX_FIELD_DEPTH) return
    if (node.isIndirect()) {
      // A loop of /Kids is followed once.
      if (seen.has(node.asIndirect())) return
      seen.add(node.asIndirect())
    }
    if (subtypeOf(node) !== 'Widget') {
      dropPageValues(node, FIELD_KEYS)
      dropTriggers(node)
    }
    const kids = node.get('Kids')
    try {
      if (!kids.isArray()) return
      for (let i = 0; i < kids.length; i++) {
        const kid = kids.get(i)
        try {
          visit(kid, depth + 1)
        } finally {
          kid.destroy()
        }
      }
    } finally {
      kids.destroy()
    }
  }
  for (const num of roots) {
    const ref = src.newIndirect(num)
    try {
      visit(ref, 0)
    } finally {
      ref.destroy()
    }
  }
}

/**
 * Prepares the throwaway source copy (see `insertFrom`). Returns the object
 * numbers of the root fields with widgets on the chosen pages, in /Fields
 * order, and the go-tos to chosen pages to finish after grafting, by
 * annotation object number.
 */
function prepareSource(src: mupdf.PDFDocument, pages: number[]): { roots: number[]; retargets: Map<number, Retarget[]> } {
  const chosen = new Set(pages)
  /** Source page index to its place among the chosen pages. */
  const places = new Map(pages.map((page, k) => [page, k]))
  /** Page object number to source page index. */
  const pageIndex = new Map<number, number>()
  const retargets = new Map<number, Retarget[]>()
  /** The page objects that stay behind. */
  const others = new Set<number>()
  /** The annotations that come along: every one of the chosen pages but a link. */
  const coming = new Set<number>()
  const widgets = new Set<number>()
  const count = src.countPages()
  for (let i = 0; i < count; i++) {
    const page = src.findPage(i)
    try {
      if (page.isIndirect()) pageIndex.set(page.asIndirect(), i)
      if (!chosen.has(i)) {
        if (page.isIndirect()) others.add(page.asIndirect())
        continue
      }
      eachEntry(page, (entry) => {
        const sub = subtypeOf(entry)
        if (!entry.isIndirect() || sub === 'Link') return
        coming.add(entry.asIndirect())
        if (sub === 'Widget') widgets.add(entry.asIndirect())
      })
    } finally {
      page.destroy()
    }
  }
  /** Whether `entry` has `key` and it is not a reference to an annotation that comes along. */
  const outside = (entry: mupdf.PDFObject, key: string): boolean => {
    const value = entry.get(key)
    try {
      return !value.isNull() && !(value.isIndirect() && coming.has(value.asIndirect()))
    } finally {
      value.destroy()
    }
  }
  for (const index of pages) {
    const page = src.findPage(index)
    try {
      eachEntry(page, (entry) => {
        const sub = subtypeOf(entry)
        if (sub === 'Link') return
        // Grafted with its /P, an annotation would bring its old page along.
        entry.delete('P')
        entry.delete('StructParent')
        // Nor may an action or destination bring a page along.
        const kept = cutPageActions(src, entry, pageIndex, places)
        if (kept.length > 0 && entry.isIndirect()) retargets.set(entry.asIndirect(), kept)
        // A widget's /Parent is its field, which the field step takes care of.
        if (sub === 'Widget') return
        // A reply whose parent stays behind comes as a note of its own.
        if (outside(entry, 'IRT')) {
          entry.delete('IRT')
          entry.delete('RT')
        }
        if (outside(entry, 'Popup')) entry.delete('Popup')
        if (sub === 'Popup' && outside(entry, 'Parent')) entry.delete('Parent')
      })
    } finally {
      page.destroy()
    }
  }
  // Every other value that reaches a page goes too (a signature's /V
  // /Reference to the catalog, say). Done once every annotation has lost its
  // /P, so that one referring to another that comes along is not taken for
  // a way to a page.
  for (const index of pages) {
    const page = src.findPage(index)
    try {
      eachEntry(page, (entry) => {
        if (subtypeOf(entry) !== 'Link') dropPageValues(entry, ANNOT_KEYS)
      })
    } finally {
      page.destroy()
    }
  }
  pruneFields(src, others)
  const roots = rootFields(src, widgets)
  cutFieldActions(src, roots)
  return { roots, retargets }
}

/** The entries of /AcroForm /Fields that are, or reach through /Kids, a widget in `widgets`. */
function rootFields(src: mupdf.PDFDocument, widgets: ReadonlySet<number>): number[] {
  if (widgets.size === 0) return []
  const seen = new Set<number>()
  const reaches = (field: mupdf.PDFObject, depth: number): boolean => {
    if (!field.isDictionary() || depth > MAX_FIELD_DEPTH) return false
    if (field.isIndirect()) {
      // A loop of /Kids is followed once.
      if (seen.has(field.asIndirect())) return false
      seen.add(field.asIndirect())
      if (widgets.has(field.asIndirect())) return true
    }
    const kids = field.get('Kids')
    try {
      if (!kids.isArray()) return false
      for (let i = 0; i < kids.length; i++) {
        const kid = kids.get(i)
        try {
          if (reaches(kid, depth + 1)) return true
        } finally {
          kid.destroy()
        }
      }
      return false
    } finally {
      kids.destroy()
    }
  }
  const roots: number[] = []
  const trailer = src.getTrailer()
  try {
    const fields = trailer.get('Root', 'AcroForm', 'Fields')
    try {
      if (!fields.isArray()) return roots
      for (let i = 0; i < fields.length; i++) {
        const field = fields.get(i)
        try {
          if (field.isIndirect() && reaches(field, 0)) roots.push(field.asIndirect())
        } finally {
          field.destroy()
        }
      }
      return roots
    } finally {
      fields.destroy()
    }
  } finally {
    trailer.destroy()
  }
}

/** The inheritable page attributes source page `from` has neither itself nor through its page tree. */
function missingInheritables(src: mupdf.PDFDocument, from: number): Set<(typeof INHERITABLE)[number]> {
  const missing = new Set<(typeof INHERITABLE)[number]>()
  const page = src.findPage(from)
  try {
    for (const key of INHERITABLE) {
      const value = page.getInheritable(key)
      try {
        if (value.isNull()) missing.add(key)
      } finally {
        value.destroy()
      }
    }
  } finally {
    page.destroy()
  }
  return missing
}

/** The media box MuPDF uses for a page without one: US Letter. */
const DEFAULT_MEDIABOX = [0, 0, 612, 792]

/**
 * Writes on grafted page `page` the PDF default of each attribute in
 * `missing`, so that it does not inherit one from `dst`'s page tree: an
 * empty /Resources, a US Letter /MediaBox, its /MediaBox as /CropBox and
 * /Rotate 0.
 */
function putDefaults(dst: mupdf.PDFDocument, page: mupdf.PDFObject, missing: ReadonlySet<string>): void {
  const held: mupdf.PDFObject[] = []
  try {
    if (missing.has('Resources')) {
      const resources = dst.newDictionary()
      held.push(resources)
      page.put('Resources', resources)
    }
    if (missing.has('MediaBox')) {
      const box = dst.newArray()
      held.push(box)
      for (const n of DEFAULT_MEDIABOX) box.push(n)
      page.put('MediaBox', box)
    }
    if (missing.has('CropBox')) {
      const media = page.get('MediaBox')
      held.push(media)
      if (!media.isNull()) {
        const crop = directCopy(dst, media)
        if (crop !== media) held.push(crop)
        page.put('CropBox', crop)
      }
    }
    // put() hands back the number it wrapped as a PDFObject.
    if (missing.has('Rotate')) held.push(page.put('Rotate', 0))
  } finally {
    for (const obj of held) obj.destroy()
  }
}

/**
 * Grafts source page `from` to the end of `dst` and moves it to `to`.
 * `graftPage` writes on the copy what the page inherited in the source;
 * what the source page had not at all gets its PDF default (`putDefaults`),
 * so nothing comes from `dst`'s page tree. What the copy inherits at the end
 * of `dst` is written on it before it moves (see `movePages`).
 */
function graftPageTo(dst: mupdf.PDFDocument, map: mupdf.PDFGraftMap, src: mupdf.PDFDocument, from: number, to: number): void {
  const missing = missingInheritables(src, from)
  map.graftPage(-1, src, from)
  const last = dst.countPages() - 1
  const obj = dst.findPage(last)
  try {
    putDefaults(dst, obj, missing)
    if (to === last) return
    pinInheritables(dst, obj)
    dst.deletePage(last)
    dst.insertPage(to, obj)
  } finally {
    obj.destroy()
  }
}

/**
 * Grafts the annotations of source page `from`, links aside, onto page `to`
 * of `dst`, in /Annots order, and points their go-tos to chosen pages
 * (`retargets`, see `cutPageActions`) at the new pages (inserted from `at`).
 */
function graftAnnots(
  dst: mupdf.PDFDocument,
  map: mupdf.PDFGraftMap,
  src: mupdf.PDFDocument,
  from: number,
  to: number,
  at: number,
  retargets: ReadonlyMap<number, Retarget[]>
): void {
  const source = src.findPage(from)
  const target = dst.findPage(to)
  const annots = dst.newArray()
  try {
    eachEntry(source, (entry) => {
      if (subtypeOf(entry) === 'Link') return
      const copy = map.graftObject(entry)
      try {
        copy.put('P', target)
        for (const { key, k } of (entry.isIndirect() && retargets.get(entry.asIndirect())) || []) {
          const dest = key === 'Dest' ? copy.get('Dest') : copy.get('A', 'D')
          const page = dst.findPage(at + k)
          try {
            dest.put(0, page)
          } finally {
            page.destroy()
            dest.destroy()
          }
        }
        annots.push(copy)
      } finally {
        copy.destroy()
      }
    })
    if (annots.length > 0) target.put('Annots', annots)
  } finally {
    annots.destroy()
    target.destroy()
    source.destroy()
  }
}

/**
 * Makes the links of source page `from` again on page `to` of `dst`: a URI
 * link as it is, a link to a chosen page (`pages`, inserted from `at`) to
 * that page's new index; any other link is dropped.
 */
function copyLinks(dst: mupdf.PDFDocument, src: mupdf.PDFDocument, pages: number[], at: number, from: number, to: number): void {
  const source = src.loadPage(from)
  try {
    const links = source.getLinks()
    try {
      if (links.length === 0) return
      const target = dst.loadPage(to)
      try {
        for (const link of links) {
          const uri = link.isExternal() ? link.getURI() : internalUri(dst, src, link, pages, at)
          if (uri) target.createLink(link.getBounds(), uri).destroy()
        }
      } finally {
        target.destroy()
      }
    } finally {
      for (const link of links) link.destroy()
    }
  } finally {
    source.destroy()
  }
}

/** The URI in `dst` of where source link `link` goes, or null when its page does not come along. */
function internalUri(dst: mupdf.PDFDocument, src: mupdf.PDFDocument, link: mupdf.Link, pages: number[], at: number): string | null {
  let dest: ReturnType<mupdf.PDFDocument['resolveLinkDestination']>
  try {
    dest = src.resolveLinkDestination(link)
  } catch (e) {
    // A link MuPDF cannot follow goes nowhere.
    if (isFatal(e)) throw e
    return null
  }
  const k = pages.indexOf(dest.page)
  return k < 0 ? null : dst.formatLinkURI({ ...dest, page: at + k })
}

/**
 * Grafts the source root fields `roots` into /AcroForm /Fields of `dst`
 * (made when missing), renaming each one whose name is taken (see `insertFrom`).
 * The fields may inherit the source's form-wide /DA (default appearance)
 * and /DR (its resources): a new /AcroForm gets them, and /NeedAppearances
 * when the source has it. An /AcroForm that is there keeps its own; a
 * grafted root field without a /DA gets the source's when that differs,
 * the source's /DR entries whose names it lacks are added, and
 * /NeedAppearances true is set when the source has it.
 */
function addFields(dst: mupdf.PDFDocument, map: mupdf.PDFGraftMap, src: mupdf.PDFDocument, roots: number[], names: Set<string>): void {
  if (roots.length === 0) return
  const held: mupdf.PDFObject[] = []
  const hold = (obj: mupdf.PDFObject): mupdf.PDFObject => {
    held.push(obj)
    return obj
  }
  try {
    const srcForm = hold(hold(src.getTrailer()).get('Root', 'AcroForm'))
    const srcDa = hold(srcForm.get('DA'))
    const srcDr = hold(srcForm.get('DR'))
    const srcNeeds = hold(srcForm.get('NeedAppearances')).isBoolean() && hold(srcForm.get('NeedAppearances')).asBoolean()
    const copies = roots.map((num) => {
      const ref = src.newIndirect(num)
      try {
        const copy = map.graftObject(ref)
        held.push(copy)
        claimName(dst, copy, names)
        return copy
      } finally {
        ref.destroy()
      }
    })
    const trailer = dst.getTrailer()
    held.push(trailer)
    const catalog = trailer.get('Root')
    held.push(catalog)
    const form = catalog.get('AcroForm')
    held.push(form)
    if (form.isDictionary()) {
      // What the fields would inherit here instead of the source's.
      const da = hold(form.get('DA'))
      if (srcDa.isString() && (!da.isString() || da.asString() !== srcDa.asString())) {
        for (const copy of copies) if (hold(copy.get('DA')).isNull()) hold(copy.put('DA', hold(map.graftObject(srcDa))))
      }
      if (srcDr.isDictionary()) addResources(form, hold(map.graftObject(srcDr)), hold)
      if (srcNeeds) hold(form.put('NeedAppearances', true))
      const fields = hold(form.get('Fields'))
      if (fields.isArray()) {
        for (const copy of copies) fields.push(copy)
        return
      }
    }
    // The list is filled before it goes into the document.
    const list = dst.newArray()
    held.push(list)
    for (const copy of copies) list.push(copy)
    if (form.isDictionary()) {
      form.put('Fields', list)
    } else {
      const made = dst.newDictionary()
      held.push(made)
      made.put('Fields', list)
      if (srcDa.isString()) hold(made.put('DA', hold(map.graftObject(srcDa))))
      if (srcDr.isDictionary()) hold(made.put('DR', hold(map.graftObject(srcDr))))
      if (srcNeeds) hold(made.put('NeedAppearances', true))
      catalog.put('AcroForm', made)
    }
  } finally {
    for (const obj of held) obj.destroy()
  }
}

/** Adds to /DR of `form` (made when missing) each entry of `dr` (grafted already) whose name it lacks, by kind (/Font, ...). */
function addResources(form: mupdf.PDFObject, dr: mupdf.PDFObject, hold: (obj: mupdf.PDFObject) => mupdf.PDFObject): void {
  const own = hold(form.get('DR'))
  if (!own.isDictionary()) {
    hold(form.put('DR', dr))
    return
  }
  dr.forEach((group, kind) => {
    hold(group)
    const mine = hold(own.get(String(kind)))
    if (!group.isDictionary()) return
    if (!mine.isDictionary()) {
      hold(own.put(String(kind), group))
      return
    }
    group.forEach((value, name) => {
      hold(value)
      if (hold(mine.get(String(name))).isNull()) hold(mine.put(String(name), value))
    })
  })
}

/**
 * Carries the layers (optional content groups) of `src` over to `dst`,
 * which would otherwise draw every layer, hidden ones too: each OCG in the
 * source's /OCProperties /OCGs is grafted with `map` (the grafted pages
 * refer to the same objects) and added to the /OCGs of `dst` (/OCProperties
 * made when missing). One that is off in the source's default configuration
 * (/D /OFF, or /BaseState /OFF and not in /ON) goes into the /D /OFF of
 * `dst`; one that is on goes into /D /ON when the base state of `dst` is
 * off. The source's /D /Order is added to the /Order of `dst` when that has
 * one or is new.
 */
function addLayers(dst: mupdf.PDFDocument, map: mupdf.PDFGraftMap, src: mupdf.PDFDocument): void {
  const held: mupdf.PDFObject[] = []
  const hold = (obj: mupdf.PDFObject): mupdf.PDFObject => {
    held.push(obj)
    return obj
  }
  const isName = (obj: mupdf.PDFObject, name: string): boolean => obj.isName() && obj.asName() === name
  const numbers = (list: mupdf.PDFObject): Set<number> => {
    const nums = new Set<number>()
    if (list.isArray()) {
      for (let i = 0; i < list.length; i++) {
        const item = hold(list.get(i))
        if (item.isIndirect()) nums.add(item.asIndirect())
      }
    }
    return nums
  }
  try {
    const props = hold(hold(src.getTrailer()).get('Root', 'OCProperties'))
    if (!props.isDictionary()) return
    const groups = hold(props.get('OCGs'))
    if (!groups.isArray() || groups.length === 0) return
    const config = hold(props.get('D'))
    const baseOff = isName(hold(config.get('BaseState')), 'OFF')
    const on = numbers(hold(config.get('ON')))
    const off = numbers(hold(config.get('OFF')))
    const grafted: mupdf.PDFObject[] = []
    const hidden: mupdf.PDFObject[] = []
    const shown: mupdf.PDFObject[] = []
    for (let i = 0; i < groups.length; i++) {
      const group = hold(groups.get(i))
      if (!group.isIndirect()) continue
      const num = group.asIndirect()
      const copy = hold(map.graftObject(group))
      grafted.push(copy)
      if (baseOff ? !on.has(num) : off.has(num)) hidden.push(copy)
      else shown.push(copy)
    }
    if (grafted.length === 0) return
    const order = hold(config.get('Order'))
    const orderCopy = order.isArray() ? hold(map.graftObject(order)) : null
    /** A new array of `items` (and the items of `more`), filled before it goes into the document. */
    const arrayOf = (items: mupdf.PDFObject[], more: mupdf.PDFObject | null = null): mupdf.PDFObject => {
      const list = hold(dst.newArray())
      for (const item of items) list.push(item)
      if (more) for (let i = 0; i < more.length; i++) list.push(hold(more.get(i)))
      return list
    }
    const catalog = hold(hold(dst.getTrailer()).get('Root'))
    const own = hold(catalog.get('OCProperties'))
    if (!own.isDictionary() || !hold(own.get('OCGs')).isArray()) {
      const made = hold(dst.newDictionary())
      const d = hold(dst.newDictionary())
      if (hidden.length > 0) d.put('OFF', arrayOf(hidden))
      if (orderCopy) d.put('Order', arrayOf([], orderCopy))
      made.put('OCGs', arrayOf(grafted))
      made.put('D', d)
      catalog.put('OCProperties', made)
      return
    }
    const ownGroups = hold(own.get('OCGs'))
    for (const copy of grafted) ownGroups.push(copy)
    let d = hold(own.get('D'))
    if (!d.isDictionary()) {
      own.put('D', hold(dst.newDictionary()))
      d = hold(own.get('D'))
    }
    const ownBaseOff = isName(hold(d.get('BaseState')), 'OFF')
    const [key, add] = ownBaseOff ? ['ON', shown] : ['OFF', hidden]
    if (add.length > 0) {
      const list = hold(d.get(key))
      if (list.isArray()) for (const copy of add) list.push(copy)
      else d.put(key, arrayOf(add))
    }
    const ownOrder = hold(d.get('Order'))
    if (orderCopy && ownOrder.isArray()) for (let i = 0; i < orderCopy.length; i++) ownOrder.push(hold(orderCopy.get(i)))
  } finally {
    for (const obj of held) obj.destroy()
  }
}

/** Names root field `field` the first of `name`, `name (2)`, `name (3)` … not in `names`, and adds that to `names`. */
function claimName(dst: mupdf.PDFDocument, field: mupdf.PDFObject, names: Set<string>): void {
  const title = field.get('T')
  try {
    if (!title.isString()) return
    const name = title.asString()
    let free = name
    for (let n = 2; names.has(free); n++) free = `${name} (${n})`
    if (free !== name) {
      const value = dst.newString(free)
      field.put('T', value)
      value.destroy()
    }
    names.add(free)
  } finally {
    title.destroy()
  }
}

/** How deep `dropStrayTree` follows /Kids of the page tree down, and a page's /Parent chain up. */
const MAX_TREE_DEPTH = 64
const MAX_PARENT_DEPTH = 1_000

/**
 * A net under every cut above, for a document about to be written out in
 * full: deletes every object that is a page (/Type /Page), a page tree node
 * (/Type /Pages) or a catalog (/Type /Catalog) but is neither in `doc`'s own
 * page tree (from the trailer's /Root /Pages down /Kids, and from each page
 * up its /Parent chain) nor that /Root.
 * What still refers to one reads null afterwards, and a 'garbage' save
 * leaves out what only it reached (another file's pages, their content).
 * Nothing a page of the tree uses is one of these. Never on a document in
 * a journal: a `deleteObject` undone there does not come back as it was [KS-8].
 */
export function dropStrayTree(doc: mupdf.PDFDocument): void {
  const tree = new Set<number>()
  const trailer = doc.getTrailer()
  let root = 0
  try {
    const catalog = trailer.get('Root')
    try {
      if (catalog.isIndirect()) root = catalog.asIndirect()
      const walk = (node: mupdf.PDFObject, depth: number): void => {
        if (depth > MAX_TREE_DEPTH || !node.isDictionary()) return
        if (node.isIndirect()) {
          if (tree.has(node.asIndirect())) return
          tree.add(node.asIndirect())
        }
        const kids = node.get('Kids')
        try {
          if (!kids.isArray()) return
          for (let i = 0; i < kids.length; i++) {
            const kid = kids.get(i)
            try {
              walk(kid, depth + 1)
            } finally {
              kid.destroy()
            }
          }
        } finally {
          kids.destroy()
        }
      }
      const pages = catalog.get('Pages')
      try {
        walk(pages, 0)
      } finally {
        pages.destroy()
      }
    } finally {
      catalog.destroy()
    }
  } finally {
    trailer.destroy()
  }
  // The pages MuPDF counts are in the tree, whatever the walk made of it,
  // and so is every node up each one's own /Parent chain: MuPDF reads the
  // attributes a page inherits from there, even from a node that does not
  // list it (a producer's slip, an update that rebuilt /Kids only).
  for (let i = 0; i < doc.countPages(); i++) {
    let node = doc.findPage(i)
    /** This chain so far: a loop of /Parent is followed once. */
    const chain = new Set<number>()
    try {
      for (let depth = 0; depth <= MAX_PARENT_DEPTH && node.isDictionary(); depth++) {
        if (node.isIndirect()) {
          if (chain.has(node.asIndirect())) break
          chain.add(node.asIndirect())
          tree.add(node.asIndirect())
        }
        const parent = node.get('Parent')
        node.destroy()
        node = parent
      }
    } finally {
      node.destroy()
    }
  }
  const stray: number[] = []
  const count = doc.countObjects()
  for (let num = 1; num < count; num++) {
    if (num === root || tree.has(num)) continue
    const ref = doc.newIndirect(num)
    try {
      const obj = ref.resolve()
      try {
        if (!obj.isDictionary()) continue
        const type = obj.get('Type')
        try {
          if (type.isName() && ['Page', 'Pages', 'Catalog'].includes(type.asName())) stray.push(num)
        } finally {
          type.destroy()
        }
      } finally {
        obj.destroy()
      }
    } catch (e) {
      // An object MuPDF cannot read is no page it could write.
      if (isFatal(e)) throw e
    } finally {
      ref.destroy()
    }
  }
  for (const num of stray) doc.deleteObject(num)
}
