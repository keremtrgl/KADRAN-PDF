// PDF engine core over MuPDF.js. Runs both in Node (unit tests) and in a
// browser Web Worker, so it must stay free of DOM and Node imports.
//
// The 'mupdf' module instantiates its WASM binary with a top-level await, so
// by the time this module has finished loading the library is ready and
// everything below can be synchronous.
//
// Page indices are 0-based everywhere.
import * as mupdf from 'mupdf'
import {
  checkField,
  checkImage,
  checkPatch,
  checkResize,
  createAnnot,
  deleteWithReplies,
  fieldUnchanged,
  fillField,
  isFatal,
  moveAnnot,
  patchAnnot,
  readAnnots,
  readNoteEntries,
  readWidgets,
  resizeAnnot,
  sharedField,
  TEXT_MARKUP,
  textUnderQuads,
  textsOf,
  widgetNames,
  withAnnot,
  withWidget,
  drawnAsChinese,
  type EachCopy,
  type NoteEntry,
  type Target
} from './annots'
import { pageText, renderPageImage } from './convert'
import { dropResources, keepMade, keepResources } from './kept'
import { replyIndex, type ReplyIndex } from './links'
import { compressFile, extractPages, mergeFiles, protectFile, splitFile } from './newFiles'
import { loadOutlineSafely, readOutline } from './outline'
import { EditError, MAX_FILE_BYTES, overlayTexts, SaveError } from './ops'
import { applyOverlay, overlayFont, registerOverlayFont } from './overlay'
import { withFixedFonts } from './systemFonts'
import { deletePages, dropStrayTree, insertBlank, insertFrom, movePages, rootFieldNames, rotatePages } from './pages'
import { PAGE_OP_TYPES } from './types'
import { MAX_PRINT_SIDE, MAX_SOURCES, type OverlayFontId } from '../core/limits'
import type {
  AddSourceResult,
  AnnotId,
  AnnotInfo,
  AnnotOp,
  CompressLevel,
  DocInfo,
  EditOp,
  EditResult,
  EditState,
  HistoryAction,
  ImageSpec,
  LinkItem,
  NoteItem,
  OpenFailure,
  OpenResult,
  OutlineItem,
  PageChar,
  PageImageResult,
  PageOp,
  PageSize,
  PrintParts,
  ProtectSpec,
  RenderedPage,
  Rotation,
  SaveSnapshot,
  SourceId,
  WidgetInfo
} from './types'

// MuPDF reports recoverable problems (broken xref, repaired objects, ...) on
// the console by default. Failures surface through return values and thrown
// errors instead, so the log is silenced.
mupdf.setLog(() => {})


type SimpleOp = AnnotOp | PageOp

const isPageOp = (op: SimpleOp): op is PageOp => (PAGE_OP_TYPES as ReadonlySet<string>).has(op.type)

/**
 * Ops whose result (and undo and redo) carries the document's `info` and
 * page `origins`, so the client loads again everything it keeps by page
 * index: the ones that change the page count or a page's size, and
 * 'overlay', which leaves both alone but adds text to the pages (the text
 * layer and search must see it, and lose it again on undo). Whether a save
 * is a full rewrite is REWRITE_OPS' business, not this.
 */
const LAYOUT_OPS: ReadonlySet<EditOp['type']> = new Set<EditOp['type']>([
  'rotate-pages',
  'delete-pages',
  'move-pages',
  'insert-blank',
  'insert-pdf',
  'overlay'
])

/** Ops that change the page tree: a history with one of them in effect saves as a full rewrite. */
const REWRITE_OPS: ReadonlySet<EditOp['type']> = new Set<EditOp['type']>([
  'delete-pages',
  'move-pages',
  'insert-blank',
  'insert-pdf'
])

/** How many source bytes a document holds at most, all sources together. */
const MAX_SOURCE_BYTES = MAX_FILE_BYTES

/** A PDF registered for `insert-pdf`: its bytes, never changed, and its page count. */
interface Source {
  bytes: Uint8Array
  pageCount: number
}

/** One step of MuPDF's journal, as PdfCore keeps it. */
interface Entry {
  op: EditOp
  pages: number[]
  layout: boolean
  rewrite: boolean
  /** The numbers of the objects it made: from the first up to the second (not included). */
  made: [number, number]
}

/**
 * Refuses (EditError 'invalid') ops that would fail halfway on what an
 * earlier op of the same batch did: an annotation deleted twice, or touched
 * after it was deleted.
 */
function checkTargets(steps: SimpleOp[]): void {
  const deleted = new Set<string>()
  const key = (page: number, id: AnnotId) => `${page}:${id}`
  for (const step of steps) {
    if (step.type === 'delete') {
      for (const { page, id } of step.targets) {
        if (deleted.has(key(page, id))) throw new EditError('invalid')
        deleted.add(key(page, id))
      }
    } else if ((step.type === 'update' || step.type === 'move' || step.type === 'resize') && deleted.has(key(step.page, step.id))) {
      throw new EditError('invalid')
    }
  }
}

/** What one journal operation changed so far. */
interface Changes {
  pages: Set<number>
  created: AnnotId[]
}

/**
 * Copies an RGB pixmap out of WASM memory as opaque RGBA, then frees the
 * pixmap (also when the copy fails).
 */
function takePixels(pixmap: mupdf.Pixmap): RenderedPage {
  try {
    const width = pixmap.getWidth()
    const height = pixmap.getHeight()
    const stride = pixmap.getStride()
    // A view into WASM memory; copied out below before the pixmap is freed.
    const rgb = pixmap.getPixels()
    const rgba = new Uint8ClampedArray(width * height * 4)
    let out = 0
    for (let y = 0; y < height; y++) {
      let src = y * stride
      for (let x = 0; x < width; x++) {
        rgba[out++] = rgb[src++]
        rgba[out++] = rgb[src++]
        rgba[out++] = rgb[src++]
        rgba[out++] = 255
      }
    }
    return { width, height, rgba }
  } finally {
    pixmap.destroy()
  }
}

function fail(reason: OpenFailure): { core: null; result: OpenResult } {
  return { core: null, result: { ok: false, reason } }
}

/** The page count and every page's size, /Rotate applied. */
function readLayout(doc: mupdf.PDFDocument): Pick<DocInfo, 'pageCount' | 'pageSizes'> {
  const pageCount = doc.countPages()
  const pageSizes: PageSize[] = []
  for (let i = 0; i < pageCount; i++) {
    const page = doc.loadPage(i)
    try {
      // getBounds() already has the page's /Rotate applied.
      const [x0, y0, x1, y1] = page.getBounds()
      pageSizes.push({ width: x1 - x0, height: y1 - y0 })
    } finally {
      page.destroy()
    }
  }
  return { pageCount, pageSizes }
}

/** The longest /Lang taken; a longer one is no tag a voice could match. */
const MAX_LANG = 35

/**
 * The document's /Root /Lang as a BCP 47 tag in Intl's form ('tr_tr' is
 * 'tr-TR'); null when there is none, or it is no language tag.
 */
function readLang(doc: mupdf.PDFDocument): string | null {
  const trailer = doc.getTrailer()
  try {
    const lang = trailer.get('Root', 'Lang')
    try {
      if (!lang.isString()) return null
      const raw = lang.asString().trim().replace(/_/g, '-')
      if (raw === '' || raw.length > MAX_LANG || !/^[A-Za-z]{1,8}(-[A-Za-z0-9]{1,8})*$/.test(raw)) return null
      const [canonical] = Intl.getCanonicalLocales(raw)
      return canonical && canonical.length <= MAX_LANG ? canonical : null
    } finally {
      lang.destroy()
    }
  } catch (e) {
    // A tag Intl does not take, or a /Root MuPDF cannot read: no language.
    if (isFatal(e)) throw e
    return null
  } finally {
    trailer.destroy()
  }
}

/**
 * `auth` is what `authenticatePassword` returned (0 when no password was
 * needed); its bit 4 means the owner password. `accessibility` is not among
 * what `owner` needs: owner rights stay what they were before it was read.
 */
function readInfo(doc: mupdf.PDFDocument, auth: number): DocInfo {
  const { pageCount, pageSizes } = readLayout(doc)
  const granted = (['print', 'copy', 'annotate', 'form', 'assemble', 'edit'] as const).every((p) => doc.hasPermission(p))
  return {
    pageCount,
    pageSizes,
    title: doc.getMetaData(mupdf.Document.META_INFO_TITLE) || null,
    lang: readLang(doc),
    permissions: {
      print: doc.hasPermission('print'),
      copy: doc.hasPermission('copy'),
      annotate: doc.hasPermission('annotate'),
      // Annotating permission covers form filling too (PDF 32000-1, table 22).
      form: doc.hasPermission('form') || doc.hasPermission('annotate'),
      pages: doc.hasPermission('assemble') && doc.hasPermission('edit'),
      accessibility: doc.hasPermission('accessibility'),
      owner: (auth & 4) !== 0 || granted
    },
    encrypted: doc.getMetaData('encryption') !== 'None',
    signed: isSigned(doc),
    // Read after loading every page: MuPDF may only notice damage (and repair
    // it) while loading pages.
    repaired: doc.wasRepaired()
  }
}

/**
 * Reads the outline on open. Reading it may repair its nodes, which with the
 * journal on would become an undo step of its own; done before the journal
 * is on, it is none.
 */
function loadOutlineOnOpen(doc: mupdf.PDFDocument): void {
  try {
    loadOutlineSafely(doc)
  } catch (e) {
    // An outline MuPDF cannot read (a cycle, say) does not stop the document opening.
    if (isFatal(e)) throw e
  }
}

/** How deep `isSigned` follows /Kids; real forms nest a few levels at most. */
const MAX_FIELD_DEPTH = 32

/**
 * Whether a field of the /AcroForm /Fields tree is a signature field (/FT
 * /Sig, its own or inherited) with a /V dictionary: a signature value.
 */
function isSigned(doc: mupdf.PDFDocument): boolean {
  const seen = new Set<number>()
  const walk = (fields: mupdf.PDFObject, inheritedSig: boolean, depth: number): boolean => {
    if (!fields.isArray() || depth > MAX_FIELD_DEPTH) return false
    for (let i = 0; i < fields.length; i++) {
      const field = fields.get(i)
      try {
        if (field.isIndirect()) {
          // A loop of /Kids is followed once.
          const num = field.asIndirect()
          if (seen.has(num)) continue
          seen.add(num)
        }
        if (!field.isDictionary()) continue
        let sig = inheritedSig
        const type = field.get('FT')
        try {
          if (type.isName()) sig = type.asName() === 'Sig'
        } finally {
          type.destroy()
        }
        if (sig) {
          const value = field.get('V')
          try {
            if (value.isDictionary()) return true
          } finally {
            value.destroy()
          }
        }
        const kids = field.get('Kids')
        try {
          if (walk(kids, sig, depth + 1)) return true
        } finally {
          kids.destroy()
        }
      } finally {
        field.destroy()
      }
    }
    return false
  }
  const trailer = doc.getTrailer()
  try {
    const fields = trailer.get('Root', 'AcroForm', 'Fields')
    try {
      return walk(fields, false, 0)
    } finally {
      fields.destroy()
    }
  } finally {
    trailer.destroy()
  }
}

/** The object number of every page, in order (0 for a page that is a direct object). */
function pageObjects(doc: mupdf.PDFDocument): number[] {
  const nums: number[] = []
  const count = doc.countPages()
  for (let i = 0; i < count; i++) {
    const page = doc.findPage(i)
    try {
      nums.push(page.isIndirect() ? page.asIndirect() : 0)
    } finally {
      page.destroy()
    }
  }
  return nums
}

/** An indirect reference ("12 0 R") as MuPDF prints it. */
const REFERENCE = /(\d+) \d+ R/g

/**
 * Calls `use` with the number of every indirect reference in `obj`, read from
 * its printed form: one call per object instead of one wrapper per array
 * element (dense ink arrays made that slow). A string that merely reads like
 * a reference shows up too; callers only ever keep more for it.
 */
function eachReference(obj: mupdf.PDFObject, use: (num: number) => void): void {
  for (const match of obj.toString(true, true).matchAll(REFERENCE)) use(Number(match[1]))
}

/** Object `num`, resolved, for `use`; released afterwards. */
function withObject<R>(doc: mupdf.PDFDocument, num: number, use: (obj: mupdf.PDFObject) => R): R {
  const ref = doc.newIndirect(num)
  try {
    const obj = ref.resolve()
    try {
      return use(obj)
    } finally {
      obj.destroy()
    }
  } finally {
    ref.destroy()
  }
}

/**
 * Reads every object of the xref once. MuPDF repairs a damaged file lazily:
 * the first time it reads a broken object (an outline, a font of a later
 * page, anything reached from the catalog) it rebuilds the xref from the
 * file and throws away whatever was changed in memory. Reading everything
 * on open makes that happen now, before the first edit, and lets `repaired`
 * (and with it the full save) cover it. A repair rebuilds the xref, so the
 * rebuilt one is read too; MuPDF repairs a document only once.
 */
function loadEveryObject(doc: mupdf.PDFDocument): void {
  for (let pass = 0; pass < 2; pass++) {
    const repaired = doc.wasRepaired()
    const count = doc.countObjects()
    for (let num = 1; num < count; num++) {
      try {
        withObject(doc, num, () => {})
      } catch (e) {
        // What still cannot be read after a repair stays unreadable; nothing to keep.
        if (isFatal(e)) throw e
      }
    }
    if (doc.wasRepaired() === repaired) return
  }
}

/**
 * Removes /AcroForm /XFA, the XFA form of a hybrid form. Acrobat and Reader
 * show its data, not the AcroForm values: after a field is filled in they
 * would show the old value. Called with the first real field edit, so it
 * joins that step (undo brings the XFA back); a no-op once it is gone.
 */
function dropXfa(doc: mupdf.PDFDocument): void {
  const trailer = doc.getTrailer()
  const form = trailer.get('Root', 'AcroForm')
  try {
    if (!form.isDictionary()) return
    const xfa = form.get('XFA')
    const present = !xfa.isNull()
    xfa.destroy()
    if (present) form.delete('XFA')
  } finally {
    form.destroy()
    trailer.destroy()
  }
}

/** How deep `mendPageTree` follows /Kids; deeper trees are left as MuPDF reads them. */
const MAX_TREE_DEPTH = 64

/**
 * Mends a page tree MuPDF reads wrongly, before the journal is on (so it is
 * no undo step and does not make the document dirty): a /Kids entry that is
 * no dictionary (a reference to a missing object, say) becomes a blank page,
 * which is what MuPDF already shows there, and every /Count that differs
 * from the pages below it is corrected. A /Count too high made the file fail
 * to open; one too low hid the last pages and a full save dropped them. A
 * tree with a cycle or deeper than MAX_TREE_DEPTH is left alone, and so is
 * one whose only fault is the /Count of an inner node: MuPDF reads that
 * right (it goes by the root's /Count and the /Kids), and mending it would
 * cost the file its incremental saves. True when something was changed: the document then counts as repaired (a full save,
 * and the note that it was repaired). The live and the shadow copy both get
 * it on open, so their numbering stays the same.
 */
function mendPageTree(doc: mupdf.PDFDocument): boolean {
  const trailer = doc.getTrailer()
  /** Wrappers the plan still needs; released at the end. */
  const held: mupdf.PDFObject[] = [trailer]
  const hold = (obj: mupdf.PDFObject): mupdf.PDFObject => {
    held.push(obj)
    return obj
  }
  try {
    const root = hold(trailer.get('Root', 'Pages'))
    if (!root.isIndirect() || !root.isDictionary()) return false
    const seen = new Set<number>()
    const plan: (() => void)[] = []
    /** Whether the plan mends what MuPDF reads wrongly: a /Kids entry or the root's /Count. */
    let needed = false
    /** The pages below the /Pages node `node` (object `num`), or null when the tree is not one this mends. */
    const count = (node: mupdf.PDFObject, num: number, depth: number, inherited: boolean): number | null => {
      if (depth > MAX_TREE_DEPTH || seen.has(num)) return null
      seen.add(num)
      const kids = hold(node.get('Kids'))
      if (!kids.isArray()) return null
      const boxed = inherited || hold(node.get('MediaBox')).isArray()
      let pages = 0
      for (let i = 0; i < kids.length; i++) {
        const kid = kids.get(i)
        const resolved = kid.resolve()
        let below: number | null = 1
        if (!resolved.isDictionary()) {
          resolved.destroy()
          const index = i
          plan.push(() => kids.put(index, blankPage(doc, num, boxed)).destroy())
          needed = true
        } else {
          const sub = resolved.get('Kids')
          const isNode = sub.isArray()
          sub.destroy()
          if (isNode) below = kid.isIndirect() ? count(hold(resolved), kid.asIndirect(), depth + 1, boxed) : null
          else resolved.destroy()
        }
        kid.destroy()
        if (below === null) return null
        pages += below
      }
      const stated = hold(node.get('Count'))
      if (!stated.isNumber() || stated.asNumber() !== pages) {
        plan.push(() => node.put('Count', pages).destroy())
        if (depth === 0) needed = true
      }
      return pages
    }
    if (count(root, root.asIndirect(), 0, false) === null || !needed) return false
    for (const step of plan) step()
    return true
  } catch (e) {
    if (isFatal(e)) throw e
    return false
  } finally {
    for (const obj of held) obj.destroy()
  }
}

/** A new blank page under the /Pages node `parent`; Letter size unless it inherits a /MediaBox. */
function blankPage(doc: mupdf.PDFDocument, parent: number, inheritsBox: boolean): mupdf.PDFObject {
  const page = doc.newDictionary()
  try {
    page.put('Type', doc.newName('Page')).destroy()
    page.put('Parent', doc.newIndirect(parent)).destroy()
    if (!inheritsBox) page.put('MediaBox', [0, 0, 612, 792]).destroy()
    page.put('Resources', doc.newDictionary()).destroy()
    return doc.addObject(page)
  } finally {
    page.destroy()
  }
}

/**
 * How far past the end of the xref `reserveMissing` reaches. A reference
 * further out could only be hit after that many new objects; reserving up to
 * a wild number would cost the memory of a huge xref.
 */
const MAX_RESERVED = 100_000

/**
 * A repaired file may still refer to objects it lacks (a file cut short, say)
 * with numbers past the end of its xref. MuPDF numbers new objects from the
 * end of the xref, so a new annotation would take such a number and turn up
 * in the page's /Contents or a font. This adds empty (free) entries up to the
 * highest such number first. Runs before the journal is on, so it is no undo
 * step and does not make the document dirty; the live and the shadow copy
 * both get it on open, so their numbering stays the same.
 */
function reserveMissing(doc: mupdf.PDFDocument): void {
  const count = doc.countObjects()
  let highest = count - 1
  const note = (num: number): void => {
    if (num > highest && num < count + MAX_RESERVED) highest = num
  }
  const trailer = doc.getTrailer()
  try {
    eachReference(trailer, note)
  } finally {
    trailer.destroy()
  }
  for (let num = 1; num < count; num++) {
    try {
      withObject(doc, num, (obj) => eachReference(obj, note))
    } catch (e) {
      // An object MuPDF cannot read refers to nothing it could resolve either.
      if (isFatal(e)) throw e
    }
  }
  while (doc.countObjects() <= highest) doc.createObject().destroy()
}

/**
 * Deletes the objects numbered `first` and up that nothing reaches from the
 * trailer any more: annotations made and deleted again (with their popups,
 * appearance streams and contents) would otherwise be written out with the
 * file. Objects below `first` came with the opened bytes and are left alone.
 * A string that merely reads like a reference (see `eachReference`) can only
 * keep an object, never drop one that is in use.
 */
function dropUnreachable(doc: mupdf.PDFDocument, first: number): void {
  const count = doc.countObjects()
  if (count <= first) return
  const reached = new Set<number>()
  const queue: number[] = []
  const scan = (obj: mupdf.PDFObject): void =>
    eachReference(obj, (num) => {
      if (num > 0 && num < count && !reached.has(num)) {
        reached.add(num)
        queue.push(num)
      }
    })
  const trailer = doc.getTrailer()
  try {
    scan(trailer)
  } finally {
    trailer.destroy()
  }
  for (let num = queue.pop(); num !== undefined; num = queue.pop()) withObject(doc, num, scan)
  for (let num = first; num < count; num++) if (!reached.has(num)) doc.deleteObject(num)
}

/**
 * The object numbers of the entries of `page`'s /Annots that are indirect,
 * added to `into`. Exactly those: not `eachReference`, which may find more
 * (a direct annotation's /AP, /Parent, a string reading like "12 0 R"); a
 * number found here gets deleted. A direct entry goes with its page. A
 * `page` that is not a dictionary (a damaged file) lists nothing.
 */
function annotObjects(page: mupdf.PDFObject, into: Set<number>): void {
  if (!page.isDictionary()) return
  const annots = page.get('Annots')
  try {
    if (!annots.isArray()) return
    for (let i = 0; i < annots.length; i++) {
      const entry = annots.get(i)
      try {
        if (entry.isIndirect()) into.add(entry.asIndirect())
      } finally {
        entry.destroy()
      }
    }
  } finally {
    annots.destroy()
  }
}

/**
 * The object numbers of `page`'s /Contents, added to `into`: the stream or
 * array itself when it is indirect, and the indirect entries of an array.
 * A `page` that is not a dictionary (a damaged file) has none.
 */
function contentObjects(page: mupdf.PDFObject, into: Set<number>): void {
  if (!page.isDictionary()) return
  const contents = page.get('Contents')
  try {
    if (contents.isIndirect()) into.add(contents.asIndirect())
    if (!contents.isArray()) return
    for (let i = 0; i < contents.length; i++) {
      const entry = contents.get(i)
      try {
        if (entry.isIndirect()) into.add(entry.asIndirect())
      } finally {
        entry.destroy()
      }
    }
  } finally {
    contents.destroy()
  }
}

/**
 * Before a full rewrite of a shadow copy: deletes every page object of
 * `basePages` (the base document's pages) that is no longer in the page
 * tree, with its content streams and the annotations it lists, unless a
 * page still in the tree uses them too. Something may still refer to such a
 * page or annotation (a /StructTreeRoot /Pg, a /Names /Dests entry,
 * /AcroForm /CO, a kept note's /Popup), which would keep the page's content,
 * or a removed field's value, in the file; those references now read as
 * null and 'garbage' drops the rest (its resources, unless a kept page uses
 * them). The content streams go here so that they are gone even from a save
 * without 'garbage' (see `rewriteBytes`); `dropStrayTree` follows it, for
 * page objects that were never base pages. Never on the live document:
 * undoing a `deleteObject` in the journal brings back an empty page [KS-8].
 */
function scrubRemovedPages(doc: mupdf.PDFDocument, basePages: number[]): void {
  const current = new Set(pageObjects(doc))
  const removed = basePages.filter((num) => num > 0 && !current.has(num))
  if (removed.length === 0) return
  /** What the pages in the tree use: never deleted. */
  const kept = new Set<number>()
  for (let i = 0; i < doc.countPages(); i++) {
    const page = doc.findPage(i)
    try {
      annotObjects(page, kept)
      contentObjects(page, kept)
    } finally {
      page.destroy()
    }
  }
  const parts = new Set<number>()
  for (const num of removed) {
    withObject(doc, num, (page) => {
      annotObjects(page, parts)
      contentObjects(page, parts)
    })
  }
  for (const num of parts) if (!kept.has(num) && !current.has(num)) doc.deleteObject(num)
  for (const num of removed) doc.deleteObject(num)
}

/** Saves `doc` with `options`; the bytes are copied out of WASM memory. */
function saveBytes(doc: mupdf.PDFDocument, options: string): Uint8Array {
  const buffer = doc.saveToBuffer(options)
  try {
    return buffer.asUint8Array().slice()
  } finally {
    buffer.destroy()
  }
}

/**
 * Opens saved `bytes` (with `password` when they need one) for `use`, then
 * releases them. Throws when they cannot be opened or the password does
 * not open them.
 */
function withSaved<T>(bytes: Uint8Array, password: string | undefined, use: (doc: mupdf.PDFDocument) => T): T {
  const opened = mupdf.Document.openDocument(bytes, 'application/pdf')
  try {
    if (opened.needsPassword() && (password === undefined || opened.authenticatePassword(password) === 0)) {
      throw new Error('The saved file does not open with the password')
    }
    const pdf = opened.asPDF()
    if (!pdf) throw new Error('Not a PDF document')
    return use(pdf)
  } finally {
    opened.destroy()
  }
}

/** What a full rewrite must keep: the page count and the encryption (as `getMetaData('encryption')` reads it). */
interface RewriteCheck {
  pageCount: number
  encryption: string | undefined
  /** Every page's shape (`pageShapes`): what it inherits must not get lost on the way. */
  shapes: string[]
}

/**
 * Each page's bounds and transform (its boxes and /Rotate as MuPDF reads
 * them), rounded, as text; with `annots`, also how many annotations and
 * widgets it has.
 */
function pageShapes(doc: mupdf.PDFDocument, annots = false): string[] {
  const shapes: string[] = []
  const count = doc.countPages()
  for (let i = 0; i < count; i++) {
    const page = doc.loadPage(i) as mupdf.PDFPage
    try {
      let shape = [...page.getBounds(), ...page.getTransform()].map((n) => n.toFixed(2)).join(' ')
      if (annots) shape += ` ${countReleased(page.getAnnotations())} ${countReleased(page.getWidgets())}`
      shapes.push(shape)
    } finally {
      page.destroy()
    }
  }
  return shapes
}

/** How many wrappers `list` holds; releases them. */
function countReleased(list: { destroy(): void }[]): number {
  for (const item of list) item.destroy()
  return list.length
}

/**
 * The fallback when MuPDF cannot write `doc` whole: a repaired file may
 * still hold an object it cannot parse that nothing uses, and a plain save
 * writes every object. 'garbage' leaves out what nothing reaches; the copy
 * is taken only when it opens cleanly with every page, each of the same
 * shape and with as many annotations and widgets. Throws a SaveError
 * `save-failed` otherwise.
 */
function collectedBytes(doc: mupdf.PDFDocument, password: string | undefined): Uint8Array {
  const check: RewriteCheck = { pageCount: doc.countPages(), encryption: doc.getMetaData('encryption'), shapes: pageShapes(doc, true) }
  let bytes: Uint8Array
  try {
    bytes = saveBytes(doc, 'garbage')
  } catch (e) {
    if (isFatal(e)) throw e
    throw new SaveError('save-failed')
  }
  if (!checksOut(bytes, password, check, true)) throw new SaveError('save-failed')
  return bytes
}

/** `saveBytes` with `options`, falling back to `collectedBytes` when MuPDF cannot write a full save. */
function fullSaveBytes(doc: mupdf.PDFDocument, options: '' | 'incremental', password: string | undefined): Uint8Array {
  try {
    return saveBytes(doc, options)
  } catch (e) {
    if (isFatal(e) || options === 'incremental') throw e
    return collectedBytes(doc, password)
  }
}

/**
 * True when saved `bytes` open (with `password`) without repair, hold as
 * many pages as `check` says, each of the same shape, and are encrypted the
 * same way (an encrypted file must not come out unencrypted, or the other
 * way round).
 */
function checksOut(bytes: Uint8Array, password: string | undefined, check: RewriteCheck, annots = false): boolean {
  try {
    return withSaved(bytes, password, (doc) => {
      if (doc.getMetaData('encryption') !== check.encryption) return false
      if (doc.countPages() !== check.pageCount) return false
      const shapes = pageShapes(doc, annots)
      if (doc.wasRepaired()) return false
      return shapes.every((shape, i) => shape === check.shapes[i])
    })
  } catch (e) {
    if (isFatal(e)) throw e
    return false
  }
}

/**
 * The full rewrite of a shadow copy whose page tree changed (after
 * `scrubRemovedPages`), checked before it is returned: it must open without
 * repair, with the same password, hold as many pages as `doc`, each of the
 * same size and rotation, and keep its encryption. Only 'garbage', never 'garbage=compact' or 'deduplicate' (they
 * drop the stream data of a document whose objects were all read [KS-3]),
 * never 'decrypt'. On a `repaired` file MuPDF's 'garbage' can break the page
 * tree, so the copy is saved plainly first and the garbage is collected on
 * that save, opened afresh; if that does not check out, the plain save is
 * the fallback (`removedContentKept`: the removed pages' content streams are
 * gone, their other unused objects are not). Throws a SaveError
 * `save-failed` when nothing checks out.
 */
function rewriteBytes(
  doc: mupdf.PDFDocument,
  repaired: boolean,
  password: string | undefined
): { bytes: Uint8Array; removedContentKept: boolean } {
  const check: RewriteCheck = { pageCount: doc.countPages(), encryption: doc.getMetaData('encryption'), shapes: pageShapes(doc) }
  if (!repaired) {
    const bytes = saveBytes(doc, 'garbage')
    if (!checksOut(bytes, password, check)) throw new SaveError('save-failed')
    return { bytes, removedContentKept: false }
  }
  let plain: Uint8Array
  try {
    plain = saveBytes(doc, '')
  } catch (e) {
    if (isFatal(e)) throw e
    return { bytes: collectedBytes(doc, password), removedContentKept: false }
  }
  let collected: Uint8Array | null = null
  try {
    collected = withSaved(plain, password, (fresh) => saveBytes(fresh, 'garbage'))
  } catch (e) {
    if (isFatal(e)) throw e
  }
  if (collected && checksOut(collected, password, check)) return { bytes: collected, removedContentKept: false }
  if (checksOut(plain, password, check)) return { bytes: plain, removedContentKept: true }
  throw new SaveError('save-failed')
}

/** `op` with every annotation and field id in it replaced by what `idOf` gives for it. */
function withIds(op: EditOp, idOf: (id: AnnotId) => AnnotId): EditOp {
  switch (op.type) {
    case 'batch':
      return { ...op, ops: op.ops.map((o) => withIds(o, idOf) as (typeof op.ops)[number]) }
    case 'move':
    case 'resize':
    case 'update':
    case 'field':
      return { ...op, id: idOf(op.id) }
    case 'delete':
      return { ...op, targets: op.targets.map((target) => ({ ...target, id: idOf(target.id) })) }
    default:
      return op
  }
}

// Page ownership: PdfCore never caches a PDFPage. Every read or edit loads a
// fresh page and, before it returns, destroys every wrapper it pulled from it
// (annotations, widgets, objects) and then the page. readAnnots/readWidgets
// release the page's annotation and widget lists, so never call them on a
// page you then change: load the page again for that.
export class PdfCore {
  /** Pages with form widgets; worked out on the first `fieldPages()` call. */
  private widgetPages: number[] | null = null
  /**
   * One entry per step of MuPDF's journal, in the same order: entries before
   * `position` can be undone, the rest redone.
   */
  private readonly entries: Entry[] = []
  private position = 0
  /** Every op, undo and redo that went through, in order; replaying it rebuilds the document. */
  readonly #actions: HistoryAction[] = []
  /** The bytes the document was opened (or last rebased) from; never leaves the worker. */
  #openedBytes: Uint8Array
  /** The password it was opened with, if any; never leaves the worker, never logged. */
  readonly #password: string | undefined
  /** The object numbers of the base document's pages, in order: what `pageOrigins` compares against. */
  #basePages: number[]
  /** Where every annotation's replies and popups are; built when first needed, dropped after every op, undo and redo. */
  #replies: ReplyIndex | null = null
  /**
   * The PDFs `insert-pdf` takes pages from, by id; a shadow copy (`snapshot`)
   * shares the map. Emptied on `rebase`.
   */
  #sources = new Map<SourceId, Source>()
  /**
   * Whether MuPDF had repaired the document when it was opened. `info.repaired`
   * is also true when `open` mended the page tree itself.
   */
  #repairedByMupdf: boolean

  private constructor(
    private doc: mupdf.PDFDocument,
    private docInfo: DocInfo,
    openedBytes: Uint8Array,
    password: string | undefined
  ) {
    this.#openedBytes = openedBytes
    this.#password = password
    this.#basePages = pageObjects(doc)
    this.#repairedByMupdf = doc.wasRepaired()
  }

  /**
   * Opens a PDF from memory. Any input MuPDF cannot open (or cannot
   * enumerate the pages of) is reported as `corrupt`; only a fatal MuPDF
   * error (`isFatal`) is thrown.
   */
  static open(bytes: Uint8Array, password?: string): { core: PdfCore | null; result: OpenResult } {
    let doc: mupdf.Document | null = null
    try {
      doc = mupdf.Document.openDocument(bytes, 'application/pdf')
      /** What the password opened (bits: 2 user, 4 owner); 0 when none was needed. */
      let auth = 0
      if (doc.needsPassword()) {
        if (password === undefined) {
          doc.destroy()
          return fail('password-required')
        }
        auth = doc.authenticatePassword(password)
        // 0 means the password matched neither the user nor the owner password.
        if (auth === 0) {
          doc.destroy()
          return fail('wrong-password')
        }
      }
      const pdf = doc.asPDF()
      if (!pdf) throw new Error('Not a PDF document')
      // Damage MuPDF would otherwise only find (and repair, dropping edits)
      // later is found now, while there is nothing to lose.
      loadEveryObject(pdf)
      const repairedBefore = pdf.wasRepaired()
      let mended = mendPageTree(pdf)
      let info = readInfo(pdf, auth)
      loadOutlineOnOpen(pdf)
      // `repaired` is taken only now: loading the pages or reading the
      // outline may have repaired the file, and a save compares against it.
      if (pdf.wasRepaired()) {
        if (!repairedBefore) {
          // A repair rebuilt the xref and dropped what was read and mended
          // so far: read the rebuilt xref, the pages and the outline again.
          // MuPDF repairs a document only once, so this is the last time.
          loadEveryObject(pdf)
          mended = mendPageTree(pdf) || mended
          info = readInfo(pdf, auth)
          loadOutlineOnOpen(pdf)
        }
        reserveMissing(pdf)
      }
      if (mended) info = { ...info, repaired: true }
      // Every edit runs inside a journal operation, which is what undo and redo replay.
      pdf.enableJournal()
      keepResources(pdf)
      return { core: new PdfCore(pdf, info, bytes, password), result: { ok: true, info } }
    } catch (e) {
      // A WebAssembly trap leaves MuPDF unusable for every document: it is
      // no corrupt file, and the caller must learn that the engine is gone.
      if (isFatal(e)) throw e
      try {
        doc?.destroy()
      } catch {
        // Nothing left to release.
      }
      return fail('corrupt')
    }
  }

  get info(): DocInfo {
    return this.docInfo
  }

  /**
   * Renders a page to opaque RGBA on a white background. `scale` 1 is 72 DPI
   * (one pixel per PDF point). `rotation` is the viewer's clockwise view
   * rotation, applied on top of the page's own /Rotate.
   */
  renderPage(index: number, scale: number, rotation: Rotation): RenderedPage {
    const page = this.doc.loadPage(index)
    try {
      const matrix = mupdf.Matrix.concat(mupdf.Matrix.scale(scale, scale), mupdf.Matrix.rotate(rotation))
      return takePixels(page.toPixmap(matrix, mupdf.ColorSpace.DeviceRGB, false))
    } finally {
      page.destroy()
    }
  }

  /**
   * Renders a page for printing, opaque RGBA on white. `all` is the page with
   * its notes and form fields (exactly `renderPage`), `document` leaves the
   * notes out but keeps the fields, `forms` draws only the fields. The
   * page's own /Rotate is applied, no view rotation. `scale` is lowered so
   * that the longer side stays within MAX_PRINT_SIDE pixels. Notes and
   * fields flagged hidden or no-view are never drawn.
   */
  renderForPrint(index: number, scale: number, parts: PrintParts): RenderedPage {
    const { width, height } = this.docInfo.pageSizes[index]
    const longest = Math.max(width, height)
    if (longest * scale > MAX_PRINT_SIDE) scale = MAX_PRINT_SIDE / longest
    if (parts === 'all') return this.renderPage(index, scale, 0)
    const page = this.doc.loadPage(index)
    try {
      const matrix = mupdf.Matrix.scale(scale, scale)
      // The page without notes or fields, on white, with the bounds renderPage has.
      const pixmap = page.toPixmap(matrix, mupdf.ColorSpace.DeviceRGB, false, false)
      try {
        if (parts === 'forms') pixmap.clear(255)
        const device = new mupdf.DrawDevice(mupdf.Matrix.identity, pixmap)
        try {
          page.runPageWidgets(device, matrix)
          device.close()
        } finally {
          device.destroy()
        }
      } catch (e) {
        pixmap.destroy()
        throw e
      }
      return takePixels(pixmap)
    } finally {
      page.destroy()
    }
  }

  /**
   * Characters of a page in reading order. Boxes are in PDF points in page
   * coordinates: top-left origin, y downwards, the page's own /Rotate applied
   * (the same space as `info.pageSizes`). View rotation is not applied here;
   * the viewer applies it later.
   */
  getPageChars(index: number): PageChar[] {
    const page = this.doc.loadPage(index)
    try {
      const text = page.toStructuredText('preserve-whitespace')
      try {
        const chars: PageChar[] = []
        let lineStart = true
        text.walk({
          beginLine() {
            lineStart = true
          },
          onChar(c, _origin, font, _size, quad) {
            // walk() wraps a new Font per char; free it now or WASM memory grows with every sweep.
            font.destroy()
            // The quad is four corner points; rotated text makes it a tilted
            // box, so take its axis-aligned bounds.
            const xs = [quad[0], quad[2], quad[4], quad[6]]
            const ys = [quad[1], quad[3], quad[5], quad[7]]
            const ch: PageChar = {
              c,
              x0: Math.min(...xs),
              y0: Math.min(...ys),
              x1: Math.max(...xs),
              y1: Math.max(...ys),
              lineBreakAfter: false
            }
            if (lineStart) {
              lineStart = false
              // Upper-left to upper-right of the glyph: the way its line runs.
              const dx = quad[2] - quad[0]
              const dy = quad[3] - quad[1]
              const len = Math.hypot(dx, dy)
              if (len > 0) ch.dir = [Math.round((dx / len) * 1e4) / 1e4, Math.round((dy / len) * 1e4) / 1e4]
            }
            chars.push(ch)
          },
          endLine() {
            const last = chars[chars.length - 1]
            if (last) last.lineBreakAfter = true
          }
        })
        return chars
      } finally {
        text.destroy()
      }
    } finally {
      page.destroy()
    }
  }

  getOutline(): OutlineItem[] {
    return readOutline(this.doc)
  }

  /** Links of a page; `rect` is in the same coordinate space as `getPageChars`. */
  getLinks(index: number): LinkItem[] {
    const page = this.doc.loadPage(index)
    try {
      const links: LinkItem[] = []
      for (const link of page.getLinks()) {
        const [x0, y0, x1, y1] = link.getBounds()
        const item: LinkItem = { rect: [x0, y0, x1, y1] }
        if (link.isExternal()) {
          item.uri = link.getURI()
        } else {
          const target = this.doc.resolveLink(link)
          if (target >= 0) item.page = target
        }
        links.push(item)
        link.destroy()
      }
      return links
    } finally {
      page.destroy()
    }
  }

  /** Annotations of a page (no popups, links or form widgets), in page space. */
  listAnnots(index: number): AnnotInfo[] {
    const page = this.doc.loadPage(index)
    try {
      return readAnnots(page, index)
    } finally {
      page.destroy()
    }
  }

  /**
   * Every note of the document for the notes export, as it is now (unsaved
   * edits included): what `listAnnots` lists (no popups, links, widgets or
   * hidden annotations), stamps and drawings included, without review
   * states (/State replies other programs record status changes with).
   * By page, then top to bottom (`bounds` y0), then left to right; a reply
   * (/IRT) comes right after its parent, even one on another page, and keeps
   * its own `page` (the replies to one parent by modification date, undated
   * ones last), a reply to it after that. Text markup carries the text under
   * its quads, unless the document forbids copying.
   */
  noteItems(): NoteItem[] {
    const marks = (e: NoteEntry): boolean => TEXT_MARKUP.has(e.info.kind) && (e.info.quads?.length ?? 0) > 0
    // Every page's entries first: a reply may be on another page than its parent.
    const entries: NoteEntry[] = []
    const chars = new Map<number, PageChar[]>()
    for (let index = 0; index < this.docInfo.pageCount; index++) {
      const own = this.onPage(index, (page) => readNoteEntries(page, index)).filter((e) => !e.state)
      if (this.docInfo.permissions.copy && own.some(marks)) chars.set(index, this.getPageChars(index))
      entries.push(...own)
    }
    const byNum = new Map<number, NoteEntry>()
    for (const e of entries) if (e.num !== null) byNum.set(e.num, e)
    const parentOf = (e: NoteEntry): NoteEntry | undefined =>
      e.irt !== null && e.irt !== e.num ? byNum.get(e.irt) : undefined
    const replies = new Map<NoteEntry, NoteEntry[]>()
    for (const e of entries) {
      const parent = parentOf(e)
      if (parent) replies.set(parent, [...(replies.get(parent) ?? []), e])
    }
    const items: NoteItem[] = []
    const seen = new Set<NoteEntry>()
    const visit = (e: NoteEntry, reply: boolean): void => {
      if (seen.has(e)) return
      seen.add(e)
      const { page, kind, author, modified, contents, quads } = e.info
      const markedText = marks(e) ? textUnderQuads(chars.get(page) ?? [], quads!) : ''
      items.push({ page, kind, author, modified, contents, markedText, reply })
      // Oldest reply first; one without a date after the dated ones, in page and /Annots order (a stable sort).
      const own = [...(replies.get(e) ?? [])].sort(
        (a, b) => (a.info.modified ?? Infinity) - (b.info.modified ?? Infinity) || 0
      )
      for (const r of own) visit(r, true)
    }
    const byPlace = (a: NoteEntry, b: NoteEntry): number =>
      a.info.page - b.info.page || a.info.bounds[1] - b.info.bounds[1] || a.info.bounds[0] - b.info.bounds[0]
    for (const e of entries.filter((x) => !parentOf(x)).sort(byPlace)) visit(e, false)
    // Replies that only reply to one another (a loop) have no parent to follow.
    for (const e of entries.filter((x) => !seen.has(x)).sort(byPlace)) visit(e, false)
    return items
  }

  /** Form field widgets of a page, in page space. */
  listWidgets(index: number): WidgetInfo[] {
    const page = this.doc.loadPage(index)
    try {
      return readWidgets(page, index)
    } finally {
      page.destroy()
    }
  }

  /** Indices of the pages that have form widgets, ascending. Worked out once, then kept. */
  fieldPages(): number[] {
    if (this.widgetPages) return [...this.widgetPages]
    if (!this.hasAcroForm()) {
      this.widgetPages = []
      return []
    }
    const pages: number[] = []
    for (let i = 0; i < this.docInfo.pageCount; i++) {
      const page = this.doc.loadPage(i)
      try {
        const widgets = page.getWidgets()
        if (widgets.length > 0) pages.push(i)
        for (const widget of widgets) widget.destroy()
      } finally {
        page.destroy()
      }
    }
    this.widgetPages = pages
    return [...pages]
  }

  /** Whether the catalog has an /AcroForm; without one there are no fields to fill. */
  private hasAcroForm(): boolean {
    const trailer = this.doc.getTrailer()
    try {
      const form = trailer.get('Root', 'AcroForm')
      try {
        return !form.isNull()
      } finally {
        form.destroy()
      }
    } finally {
      trailer.destroy()
    }
  }

  /**
   * Registers a PDF that `insert-pdf` can take pages from, under `id` (the
   * SHA-256 of `bytes`, worked out by the caller and not checked here). For
   * an id already registered it only returns the page count. Refuses an
   * encrypted PDF (any encryption, password or not), one MuPDF cannot open
   * or without pages, a 21st source, and one that would take all sources
   * together past MAX_SOURCE_BYTES. Takes `bytes` over: the caller must not
   * change them afterwards.
   */
  addSource(id: SourceId, bytes: Uint8Array): AddSourceResult {
    const known = this.#sources.get(id)
    if (known) return { ok: true, pageCount: known.pageCount }
    if (this.#sources.size >= MAX_SOURCES) return { ok: false, reason: 'too-many' }
    let total = bytes.length
    for (const source of this.#sources.values()) total += source.bytes.length
    if (total > MAX_SOURCE_BYTES) return { ok: false, reason: 'too-large' }
    let doc: mupdf.Document | null = null
    let pageCount: number
    try {
      doc = mupdf.Document.openDocument(bytes, 'application/pdf')
      if (doc.needsPassword() || doc.getMetaData('encryption') !== 'None') return { ok: false, reason: 'encrypted' }
      if (!doc.isPDF()) return { ok: false, reason: 'corrupt' }
      pageCount = doc.countPages()
    } catch (e) {
      if (isFatal(e)) throw e
      return { ok: false, reason: 'corrupt' }
    } finally {
      try {
        doc?.destroy()
      } catch {
        // Nothing left to release.
      }
    }
    if (pageCount < 1) return { ok: false, reason: 'corrupt' }
    this.#sources.set(id, { bytes, pageCount })
    return { ok: true, pageCount }
  }

  /**
   * Registers the bytes of Windows font `id` for the `overlay` ops of every
   * document (see `PageOp`); an id registered before keeps its first bytes.
   * Takes `bytes` over: the caller must not change them afterwards.
   */
  static addFont(id: OverlayFontId, bytes: Uint8Array): void {
    registerOverlayFont(id, bytes)
  }

  /** The bytes of source `id`, or null when it is not registered. The caller must not change them. */
  sourceBytes(id: SourceId): Uint8Array | null {
    return this.#sources.get(id)?.bytes ?? null
  }

  /**
   * The document as it is now, as bytes: `snapshot().bytes`, so the live
   * document does not change; encrypted, like the file, with its password.
   * Only for the owner (`permissions.owner`), since the new file tools built
   * on it give the content away without its restrictions [KS-4]; anyone else
   * gets EditError 'not-permitted'. A snapshot failure throws its SaveError.
   */
  currentBytes(): Uint8Array {
    if (!this.docInfo.permissions.owner) throw new EditError('not-permitted')
    return this.snapshot().bytes
  }

  /**
   * Page `index` as it is shown now (unsaved notes and form values included)
   * as a PNG or JPEG file (`renderPageImage`); the document does not change.
   * Needs the owner rights, since it gives the content away (EditError
   * 'not-permitted'); an index that is not a page is 'invalid'.
   */
  pageImage(index: number, spec: ImageSpec): PageImageResult {
    if (!this.docInfo.permissions.owner) throw new EditError('not-permitted')
    return this.onPage(index, (page) => renderPageImage(page, this.docInfo.pageSizes[index], spec))
  }

  /**
   * The text of page `index` as it is shown now (`pageText`: unsaved notes
   * and form values included); the document does not change. Needs the owner
   * rights, since it gives the content away (EditError 'not-permitted'); an
   * index that is not a page is 'invalid'.
   */
  pageText(index: number): string {
    if (!this.docInfo.permissions.owner) throw new EditError('not-permitted')
    return this.onPage(index, pageText)
  }

  /** Pages `pages` of the document as it is now as a new PDF (`extractPages`); needs the owner rights. */
  extract(pages: number[], protect: ProtectSpec | null): Uint8Array {
    if (!this.docInfo.permissions.owner) throw new EditError('not-permitted')
    this.checkPages(pages)
    return extractPages(this.currentBytes(), this.#password, pages, protect)
  }

  /** One new PDF per group of pages of the document as it is now (`splitFile`); needs the owner rights. */
  split(groups: number[][], protect: ProtectSpec | null): Uint8Array[] {
    if (!this.docInfo.permissions.owner) throw new EditError('not-permitted')
    for (const pages of groups) this.checkPages(pages)
    return splitFile(this.currentBytes(), this.#password, groups, protect)
  }

  /** The document as it is now, compressed (`compressFile`; it keeps its password); needs the owner rights. */
  compress(level: CompressLevel): Uint8Array {
    return compressFile(this.currentBytes(), this.#password, level)
  }

  /** The document as it is now under new passwords, or none (`protectFile`); needs the owner rights. */
  protect(spec: ProtectSpec | null): Uint8Array {
    return protectFile(this.currentBytes(), this.#password, spec)
  }

  /**
   * The parts one after the other as a new PDF (`mergeFiles`): an open
   * document as it is now (`currentBytes`, so it needs the owner rights),
   * opened with its password; bytes as they are. All the bytes together may
   * not pass MAX_FILE_BYTES (EditError 'invalid').
   */
  static merge(parts: ({ title: string; core: PdfCore } | { title: string; bytes: Uint8Array })[]): Uint8Array {
    const inputs = parts.map((part) =>
      'core' in part ? { title: part.title, bytes: part.core.currentBytes(), password: part.core.#password } : part
    )
    let total = 0
    for (const input of inputs) total += input.bytes.length
    if (total > MAX_FILE_BYTES) throw new EditError('invalid')
    return mergeFiles(inputs)
  }

  /**
   * Applies one edit as one undo step (a batch included). Throws an
   * `EditError` and leaves the document as it was when the edit is not
   * permitted, its target is missing or locked, or it does not fit the
   * target. An edit that would change nothing (a field that has the value
   * already) is not applied, not logged, and changes no `pages`. `op` must
   * have passed `canonicalOp`.
   */
  apply(op: EditOp): EditResult {
    const steps: SimpleOp[] = op.type === 'batch' ? op.ops : [op]
    // Everything that can be refused is checked before the journal operation
    // begins: a failure after that point leaves object numbers used up (an
    // abandoned operation does not give them back).
    checkTargets(steps)
    let effective = false
    for (const step of steps) if (this.visit(step, null)) effective = true
    if (!effective) return { pages: [], created: [], state: this.editState() }
    const changes: Changes = { pages: new Set(), created: [] }
    const layout = LAYOUT_OPS.has(op.type)
    const made = this.doc.countObjects()
    this.doc.beginOperation(op.type)
    try {
      withFixedFonts(() => {
        for (const step of steps) this.visit(step, changes)
      })
      // The outline repair a page change calls for joins this step instead
      // of becoming a step of its own the next time the outline is read.
      if (layout) {
        try {
          loadOutlineSafely(this.doc)
        } catch (e) {
          // An outline MuPDF cannot read (a cycle, say) must not stop page ops;
          // whatever it mended before giving up stays in this step, and a
          // replay does the same.
          if (isFatal(e)) throw e
        }
      }
    } catch (e) {
      this.#replies = null
      if (isFatal(e)) throw e
      try {
        if (!layout) keepMade(this.doc, made, this.doc.countObjects())
        this.doc.abandonOperation()
      } catch {
        // The engine failed; the original error says more.
      }
      // MuPDF dropped the redo steps when the operation began.
      this.entries.length = this.position
      // Logged anyway: a replay must use up the same object numbers. The
      // client is told, so that its own log keeps step.
      this.#actions.push({ kind: 'op', op, created: [], failed: true })
      throw new EditError(e instanceof EditError ? e.reason : 'invalid', this.#actions.length - 1, true)
    }
    this.doc.endOperation()
    this.#replies = null
    // Every op that gets here writes something (/M at least), so MuPDF kept
    // the operation and dropped its redo steps: the entries follow suit.
    const pages = [...changes.pages].sort((a, b) => a - b)
    this.entries.length = this.position
    this.entries.push({ op, pages, layout, rewrite: REWRITE_OPS.has(op.type), made: [made, this.doc.countObjects()] })
    this.position = this.entries.length
    this.#actions.push({ kind: 'op', op, created: [...changes.created] })
    return this.withLayout({ pages, created: changes.created, state: this.editState() }, layout)
  }

  /** Undoes the last step; with nothing to undo it does nothing. Fails only with an EditError. */
  undo(): EditResult {
    if (this.position === 0) return { pages: [], created: [], state: this.editState() }
    const undone = this.entries[this.position - 1]
    // Page ops have MuPDF draw nothing; what they made may be thousands of objects.
    if (!undone.layout) keepMade(this.doc, ...undone.made)
    this.journal(() => this.doc.undo())
    this.#replies = null
    this.position--
    this.#actions.push({ kind: 'undo' })
    const { pages, layout } = this.entries[this.position]
    return this.withLayout({ pages: [...pages], created: [], state: this.editState() }, layout)
  }

  /** Redoes the last undone step; with nothing to redo it does nothing. Fails only with an EditError. */
  redo(): EditResult {
    if (this.position === this.entries.length) return { pages: [], created: [], state: this.editState() }
    this.journal(() => this.doc.redo())
    this.#replies = null
    const { pages, layout } = this.entries[this.position]
    this.position++
    this.#actions.push({ kind: 'redo' })
    return this.withLayout({ pages: [...pages], created: [], state: this.editState() }, layout)
  }

  editState(): EditState {
    return {
      canUndo: this.position > 0,
      canRedo: this.position < this.entries.length,
      dirty: this.position > 0,
      revision: this.#actions.length,
      rewrite: this.entries.slice(0, this.position).some((e) => e.rewrite)
    }
  }

  /**
   * For every current page, its index in the base document (the opened or
   * last rebased bytes); null for a page that was not in it.
   */
  pageOrigins(): (number | null)[] {
    const base = new Map<number, number>()
    this.#basePages.forEach((num, index) => {
      if (num > 0) base.set(num, index)
    })
    return pageObjects(this.doc).map((num) => (num > 0 ? (base.get(num) ?? null) : null))
  }

  /**
   * After a step that changed the layout (`layout`): reads the page count
   * and sizes again, forgets the widget pages, and adds `info` and `origins`
   * to `result`.
   */
  private withLayout(result: EditResult, layout: boolean): EditResult {
    if (!layout) return result
    this.docInfo = { ...this.docInfo, ...readLayout(this.doc) }
    this.widgetPages = null
    return { ...result, info: this.docInfo, origins: this.pageOrigins() }
  }

  /**
   * Every op (failed ones included), undo and redo so far, in order. Only
   * this whole list can be replayed: undoing does not give object numbers
   * back, so replaying just the steps still in effect would hand out other
   * ids than the ones later ops refer to.
   */
  actions(): HistoryAction[] {
    return [...this.#actions]
  }

  /**
   * Runs the whole list from `actions()` in order through `apply`, `undo`
   * and `redo` (never only the steps still in effect, see `actions`). On the
   * bytes it was recorded on, that rebuilds the very same document and
   * history. A failed op must fail again, an op must create the same ids, and
   * an undo or redo must have something to do. Otherwise, or when an action
   * fails, it stops with an EditError whose `index` is the action's place in
   * the list.
   */
  replay(actions: HistoryAction[]): EditState {
    this.rerun(actions, (recorded, created) => {
      if (created.some((id, i) => id !== recorded[i])) throw new EditError('invalid')
    })
    return this.editState()
  }

  /**
   * Whether one of `ops`, about to be carried out in order, may draw text as
   * Chinese (`drawnAsChinese`): Microsoft YaHei is to be registered first
   * then. Looks at the text an op brings, and at what is there already where
   * it brings none (a text box resized, the label of a choice). For the ops
   * of a recorded history that are for pages an `insert-pdf` among them
   * brings, everything in that PDF is looked at.
   */
  drawsChinese(ops: EditOp[]): boolean {
    const steps = ops.flatMap((op): SimpleOp[] => (op.type === 'batch' ? op.ops : [op]))
    const isChinese = (obj: mupdf.PDFObject, value?: string): boolean =>
      textsOf(obj, value).some((text) => drawnAsChinese(this.doc, obj, text))
    let elsewhere = false
    /** Asks `is` about the object `id` names; one not there (yet) is for `elsewhere`. */
    const about = (id: string, is: (obj: mupdf.PDFObject) => boolean): boolean => {
      const num = Number(id)
      if (!Number.isInteger(num)) return false
      return withObject(this.doc, num, (obj) => {
        if (!obj.isNull()) return is(obj)
        elsewhere = true
        return false
      })
    }
    for (const op of steps) {
      if (op.type === 'create') {
        if (op.spec.kind === 'freetext' && drawnAsChinese(this.doc, null, op.spec.contents, op.spec.lang)) return true
      } else if (op.type === 'resize') {
        if (about(op.id, (obj) => isChinese(obj))) return true
      } else if (op.type === 'update') {
        const { contents, lang } = op.patch
        if (about(op.id, (obj) => (contents === undefined ? isChinese(obj) : drawnAsChinese(this.doc, obj, contents, lang)))) return true
        if (contents !== undefined && drawnAsChinese(this.doc, null, contents, lang)) return true
      } else if (op.type === 'field') {
        const { value } = op
        if (value.kind === 'text' && drawnAsChinese(this.doc, null, value.text, value.lang)) return true
        if (value.kind === 'toggle') continue
        const drawn = value.kind === 'text' ? value.text : value.value
        if (about(op.id, (obj) => drawnAsChinese(this.doc, obj, drawn) || (value.kind === 'choice' && isChinese(obj, drawn)))) return true
      }
    }
    if (!elsewhere) return false
    const used = new Set(steps.flatMap((op) => (op.type === 'insert-pdf' ? [op.source] : [])))
    return [...used].some((id) => {
      const source = this.#sources.get(id)
      if (!source) return false
      const doc = mupdf.Document.openDocument(source.bytes, 'application/pdf').asPDF() as mupdf.PDFDocument
      try {
        for (let num = 1; num < doc.countObjects(); num++) if (withObject(doc, num, (obj) => isChinese(obj))) return true
        return false
      } catch (e) {
        if (isFatal(e)) throw e
        // The insert will say what is wrong with it.
        return false
      } finally {
        doc.destroy()
      }
    })
  }

  /**
   * Carries out recorded `actions` in order (see `replay`); `check` gets the
   * ids each op created then and now, as many of them, and throws when they
   * will not do. `opOf` gives the op to carry out for a recorded one.
   */
  private rerun(
    actions: HistoryAction[],
    check: (recorded: AnnotId[], created: AnnotId[]) => void,
    opOf: (op: EditOp) => EditOp = (op) => op
  ): void {
    actions.forEach((action, index) => {
      try {
        if (action.kind === 'undo' || action.kind === 'redo') {
          const { canUndo, canRedo } = this.editState()
          if (!(action.kind === 'undo' ? canUndo : canRedo)) throw new EditError('invalid')
          if (action.kind === 'undo') this.undo()
          else this.redo()
        } else if (action.failed) {
          let failed = false
          try {
            this.apply(opOf(action.op))
          } catch (e) {
            if (isFatal(e)) throw e
            failed = true
          }
          if (!failed) throw new EditError('invalid')
        } else {
          const { created } = this.apply(opOf(action.op))
          if (created.length !== action.created.length) throw new EditError('invalid')
          check(action.created, created)
        }
      } catch (e) {
        if (isFatal(e)) throw e
        throw new EditError(e instanceof EditError ? e.reason : 'invalid', index)
      }
    })
  }

  /**
   * Replays the log of an earlier session, answered as an edit is: when the
   * history holds a step that changed the page layout, with the document's
   * `info` and the page `origins` as they are after it (see `withLayout`),
   * so the client takes them in as after a live page op.
   *
   * Unlike `replay` it takes a log whose ids come out as others now: another
   * version of the app, or one with other Windows fonts, made more or fewer
   * objects on the way. The ops that follow then go to the ids of now, and
   * the result has the `actions` with these, which are the ones to log. An
   * op for an annotation or field that came with an inserted page cannot be
   * followed that way (its id is in no `created`): together with ids that
   * moved it is refused (EditError 'invalid'), never tried on what may be
   * another field.
   */
  replayResult(actions: HistoryAction[]): EditResult {
    const first = this.doc.countObjects()
    /** What the ids in the log are now. */
    const now = new Map<AnnotId, AnnotId>()
    let moved = false
    let unknown = false
    const refuse = (): void => {
      if (moved && unknown) throw new EditError('invalid')
    }
    const idOf = (id: AnnotId): AnnotId => {
      const known = now.get(id)
      if (known !== undefined) return known
      if (Number(id) >= first) unknown = true
      refuse()
      return id
    }
    const replayed: HistoryAction[] = []
    const opOf = (op: EditOp): EditOp => withIds(op, idOf)
    this.rerun(
      actions,
      (recorded, created) => {
        recorded.forEach((id, i) => {
          now.set(id, created[i])
          if (id !== created[i]) moved = true
        })
        refuse()
      },
      opOf
    )
    if (moved) {
      // Every id is known by now, and none was made twice.
      for (const action of actions) {
        replayed.push(action.kind === 'op' ? { ...action, op: opOf(action.op), created: action.created.map(idOf) } : action)
      }
    }
    const state = this.editState()
    const ids = moved ? { actions: replayed } : {}
    const layout = actions.some((a) => a.kind === 'op' && !a.failed && LAYOUT_OPS.has(a.op.type))
    if (!layout) return { pages: [], created: [], state, ...ids }
    return { pages: [], created: [], state, ...ids, info: this.docInfo, origins: this.pageOrigins() }
  }

  /**
   * The bytes to save: a shadow copy is opened from the base bytes (with the
   * same password), the whole `actions()` list is replayed on it, objects
   * the edits made that nothing uses any more (a note made and deleted, say)
   * are dropped from it, and the copy is saved, then released. The live
   * document is never saved (a save spoils its xref for a later incremental
   * save and its undo history), so it does not change at all.
   *
   * The save is incremental (the original bytes come first, untouched, which
   * keeps signatures and other programs' objects as they were) unless MuPDF
   * had to repair the file or cannot save it that way; then it is a full
   * save. When a step in effect changed the page tree (`EditState.rewrite`)
   * it is a full rewrite with 'garbage': removed pages, their annotations
   * and their content are left out [KS-8]. Either way an encrypted file
   * stays encrypted with the same passwords and permissions. In an
   * incremental save an original annotation that was deleted is still in
   * the untouched original bytes; that cannot be helped.
   *
   * Safe order for a save: `snapshot`, write the bytes (a retry writes the
   * same bytes), hash or log them if needed, and `rebase` last, with the
   * snapshot's `revision`. Throws a SaveError instead of saving anything
   * doubtful: `replay-failed` when the shadow copy cannot be rebuilt,
   * `repair-during-save` when MuPDF repaired it on the way (that drops the
   * replayed edits), `repaired-after-open` when the live document was
   * repaired after it was opened, `save-failed` when MuPDF cannot write it.
   */
  snapshot(): SaveSnapshot {
    // `open` reads every object, so a repair after that is not expected; if
    // one happened anyway (MuPDF dropped the edits in memory), the live
    // document no longer matches its history.
    if (this.doc.wasRepaired() !== this.#repairedByMupdf) throw new SaveError('repaired-after-open')
    const revision = this.#actions.length
    const shadow = PdfCore.reopen(this.#openedBytes, this.#password, this.#sources)
    try {
      const doc = shadow.doc
      const first = doc.countObjects()
      const repairedByMupdf = doc.wasRepaired()
      /** Repaired by MuPDF or with its page tree mended on open: no incremental save. */
      const repaired = shadow.docInfo.repaired
      /** A repair of the shadow drops the replayed edits: saving it would lose them. */
      const checkRepair = (): void => {
        if (doc.wasRepaired() !== repairedByMupdf) throw new SaveError('repair-during-save')
      }
      try {
        shadow.replay(this.#actions)
      } catch (e) {
        if (isFatal(e)) throw e
        checkRepair()
        throw new SaveError('replay-failed', e instanceof EditError ? e.index : undefined)
      }
      let bytes: Uint8Array
      let incremental: boolean
      let removedContentKept = false
      try {
        checkRepair()
        const rewrite = shadow.editState().rewrite
        incremental = !rewrite && doc.canBeSavedIncrementally() && !repaired
        dropUnreachable(doc, first)
        if (rewrite) {
          scrubRemovedPages(doc, shadow.#basePages)
          // The net under it: no page, page tree node or catalog outside the
          // tree (one an inserted source brought along, say) stays.
          dropStrayTree(doc)
        }
        checkRepair()
        if (rewrite) ({ bytes, removedContentKept } = rewriteBytes(doc, repaired, this.#password))
        else bytes = fullSaveBytes(doc, incremental ? 'incremental' : '', this.#password)
      } catch (e) {
        if (isFatal(e) || e instanceof SaveError) throw e
        checkRepair()
        throw new SaveError('save-failed')
      }
      checkRepair()
      return { bytes, incremental, revision, removedContentKept }
    } finally {
      shadow.close()
    }
  }

  /**
   * Starts afresh on `bytes`, the bytes of the snapshot with `revision` that
   * were just written: they become the base, the live document is reopened
   * from them with the same password, and the undo history and the action
   * log start empty. Annotation ids may change, so callers read everything
   * again. When an edit, undo or redo came after that snapshot it throws a
   * SaveError `stale`; when `bytes` cannot be opened it throws too. Either
   * way it leaves everything as it was, and the next snapshot still holds
   * every edit. After `stale` the file on disk holds the older snapshot while
   * the base is still the bytes before it, so the save is only half done: the
   * caller (Task 8's save flow) must take a new snapshot, write it and rebase
   * on that. Takes `bytes` over: the caller must not change them afterwards.
   */
  rebase(bytes: Uint8Array, revision: number): DocInfo {
    if (revision !== this.#actions.length) throw new SaveError('stale')
    const fresh = PdfCore.reopen(bytes, this.#password)
    const old = this.doc
    this.doc = fresh.doc
    this.docInfo = fresh.docInfo
    this.#openedBytes = bytes
    this.#basePages = fresh.#basePages
    this.#repairedByMupdf = fresh.#repairedByMupdf
    this.widgetPages = null
    this.#replies = null
    // No history is left that inserts from them.
    this.#sources.clear()
    this.entries.length = 0
    this.position = 0
    this.#actions.length = 0
    try {
      dropResources(old)
      old.destroy()
    } catch {
      // Nothing more can be done for it; the new document is in place.
    }
    return this.docInfo
  }

  /**
   * Opens bytes this core has opened before (or saved); failing that is an
   * error, not an open result. A shadow copy gets `sources`, the very map of
   * the live core.
   */
  private static reopen(bytes: Uint8Array, password: string | undefined, sources?: Map<SourceId, Source>): PdfCore {
    const { core, result } = PdfCore.open(bytes, password)
    if (!core) throw new Error(`The document could not be opened again (${result.ok ? 'unknown' : result.reason})`)
    if (sources) core.#sources = sources
    return core
  }

  /** @internal Tests only: the MuPDF document behind this core. */
  rawDocument(): mupdf.PDFDocument {
    return this.doc
  }

  /** Runs an undo or redo of MuPDF's; any failure but a fatal one comes out as an EditError. */
  private journal(step: () => void): void {
    try {
      step()
    } catch (e) {
      if (isFatal(e)) throw e
      throw new EditError('invalid')
    }
  }

  /**
   * Checks one op (`changes` null) or checks and carries it out, noting what
   * changed in `changes`. Throws an EditError when the op cannot be done.
   * Returns false for an op that would change nothing.
   */
  private visit(op: SimpleOp, changes: Changes | null): boolean {
    const { annotate, form, pages } = this.docInfo.permissions
    if (!(isPageOp(op) ? pages : op.type === 'field' ? form : annotate)) throw new EditError('not-permitted')
    switch (op.type) {
      case 'create':
        this.onPage(op.page, (page) => {
          if (changes) changes.created.push(createAnnot(this.doc, page, op.spec, op.author, op.at))
          else if (op.spec.kind === 'stamp') checkImage(op.spec.image)
        })
        changes?.pages.add(op.page)
        return true
      case 'move':
        this.onAnnot(op.page, op.id, (page, target) => {
          if (changes) moveAnnot(this.doc, page, target.annot, op.dx, op.dy, op.at)
        })
        break
      case 'resize':
        this.onAnnot(op.page, op.id, (page, target) => {
          checkResize(target.kind)
          if (changes) resizeAnnot(this.doc, page, target, op.rect, op.at)
        })
        break
      case 'update':
        this.onAnnot(op.page, op.id, (_page, target) => {
          checkPatch(target, op.patch)
          if (changes) patchAnnot(this.doc, target, op.patch, op.at)
        })
        break
      case 'delete': {
        // A reply deleted along with an earlier target of the op is gone already.
        const removed = new Set<string>()
        for (const { page, id } of op.targets) {
          if (removed.has(`${page}:${id}`)) continue
          this.onAnnot(page, id, (loaded, target) => {
            if (!changes) return
            const deleted = deleteWithReplies(this.doc, loaded, page, target, this.replies())
            for (const gone of deleted.annots) removed.add(`${gone.page}:${gone.num}`)
            for (const touched of deleted.pages) changes.pages.add(touched)
          })
          changes?.pages.add(page)
        }
        return true
      }
      case 'field': {
        const { name, unchanged } = this.onPage(op.page, (page) =>
          withWidget(page, op.page, op.id, (widget, readOnly) => {
            if (readOnly) throw new EditError('locked')
            checkField(widget, op.value)
            // In a batch an earlier op may have changed the field, so this
            // looks again while carrying it out.
            const same = fieldUnchanged(widget, op.value)
            if (changes && !same) {
              fillField(this.doc, widget, op.value, this.copiesOf(widget))
              dropXfa(this.doc)
            }
            return { name: widget.getName(), unchanged: same }
          })
        )
        // Widgets of one field share its value, wherever they are.
        if (changes && !unchanged) for (const page of this.pagesOfField(name)) changes.pages.add(page)
        return !unchanged
      }
      case 'rotate-pages':
        this.checkPages(op.pages)
        if (changes) {
          rotatePages(this.doc, op.pages, op.by)
          for (const page of op.pages) changes.pages.add(page)
        }
        return true
      case 'delete-pages':
        this.checkPages(op.pages)
        // A document keeps at least one page.
        if (new Set(op.pages).size >= this.docInfo.pageCount) throw new EditError('invalid')
        if (changes) {
          deletePages(this.doc, op.pages, this.replies())
          for (const page of op.pages) changes.pages.add(page)
        }
        return true
      case 'move-pages':
        this.checkPages(op.pages)
        if (op.to > this.docInfo.pageCount - op.pages.length) throw new EditError('invalid')
        if (changes) {
          movePages(this.doc, op.pages, op.to)
          for (const page of op.pages) changes.pages.add(page)
        }
        return true
      case 'insert-blank':
        if (op.at > this.docInfo.pageCount) throw new EditError('invalid')
        if (changes) {
          insertBlank(this.doc, op.at, op.size)
          changes.pages.add(op.at)
        }
        return true
      case 'insert-pdf': {
        const source = this.#sources.get(op.source)
        if (!source) throw new EditError('not-found')
        if (op.at > this.docInfo.pageCount || op.pages.some((page) => page >= source.pageCount)) {
          throw new EditError('invalid')
        }
        if (changes) {
          // Opens the source afresh: a replay makes the very same objects.
          insertFrom(this.doc, source.bytes, op.pages, op.at, rootFieldNames(this.doc))
          op.pages.forEach((_page, k) => changes.pages.add(op.at + k))
        }
        return true
      }
      case 'overlay': {
        this.checkPages(op.pages)
        // The font is looked at before the journal operation begins: a text
        // it cannot draw is refused, not logged.
        const system = op.font === undefined ? undefined : overlayFont(op.font, overlayTexts(op.overlay))
        if (system === null) throw new EditError('no-font')
        if (changes) {
          applyOverlay(this.doc, op.pages, op.overlay, system)
          for (const page of op.pages) changes.pages.add(page)
        }
        return true
      }
    }
    changes?.pages.add(op.page)
    return true
  }

  /** The reply index of the document as it is now, built on first use. */
  private replies(): ReplyIndex {
    this.#replies ??= replyIndex(this.doc)
    return this.#replies
  }

  /** Refuses (EditError 'invalid') an index that is not a page of the document as it is now. */
  private checkPages(pages: number[]): void {
    for (const index of pages) {
      if (!Number.isInteger(index) || index < 0 || index >= this.docInfo.pageCount) throw new EditError('invalid')
    }
  }

  /** Loads page `index` for `use` and releases it afterwards. An index past the end is invalid. */
  private onPage<R>(index: number, use: (page: mupdf.PDFPage) => R): R {
    if (!Number.isInteger(index) || index < 0 || index >= this.docInfo.pageCount) throw new EditError('invalid')
    const page = this.doc.loadPage(index)
    try {
      return use(page)
    } finally {
      page.destroy()
    }
  }

  /** Finds annotation `id` on page `index` for `use`; a locked one is refused. */
  private onAnnot(index: number, id: AnnotId, use: (page: mupdf.PDFPage, target: Target) => void): void {
    this.onPage(index, (page) =>
      withAnnot(page, index, id, (target) => {
        if (target.locked) throw new EditError('locked')
        use(page, target)
      })
    )
  }

  /** Runs its `use` on every other widget of the field `widget` belongs to, page by page. */
  private copiesOf(widget: mupdf.PDFWidget): EachCopy {
    const field = sharedField(widget)
    if (field === null) return () => {}
    const own = widget.getObject()
    const num = own.asIndirect()
    own.destroy()
    return (use) => {
      for (const index of this.fieldPages()) {
        this.onPage(index, (page) => {
          for (const copy of page.getWidgets()) {
            try {
              const obj = copy.getObject()
              const same = obj.isIndirect() && obj.asIndirect() === num
              obj.destroy()
              if (!same && sharedField(copy) === field) use(copy)
            } finally {
              copy.destroy()
            }
          }
        })
      }
    }
  }

  /** The pages with a widget of the field `name`, ascending. */
  private pagesOfField(name: string): number[] {
    return this.fieldPages().filter((index) => this.onPage(index, (page) => widgetNames(page).includes(name)))
  }

  /** Releases the document. The instance must not be used afterwards. */
  close(): void {
    dropResources(this.doc)
    this.doc.destroy()
  }
}
