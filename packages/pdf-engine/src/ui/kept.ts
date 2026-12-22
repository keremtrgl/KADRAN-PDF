// What undo takes away and MuPDF goes on handing out.
//
// MuPDF adds a font, an image or an image's colour space to a document once
// and remembers its object number for the next appearance that needs it. An
// undo takes the object away, but not the memory: the next appearance drawn
// refers to an object that is gone. Text then comes out with the wrong
// glyphs, and a stamp without its image as MuPDF's own "DRAFT".
//
// So before an edit is undone (or given up half way) a copy of every such
// object it made is put aside beside the document (`keepMade`), and after
// every drawing `mendAppearance` puts a new object made from the copy
// wherever the appearance refers to one that is gone. The later ones share
// it, as they would have shared the first. Run on the same document and the
// same history it makes the same objects every time, so a replay gives the
// same document; without an undo it changes nothing at all.
import * as mupdf from 'mupdf'

interface Kept {
  /** The number of the first object an edit made; the objects before it are the file's own, which no undo takes away. */
  first: number
  /** Holds the copies; made with the first one. */
  store: mupdf.PDFDocument | null
  /** The copy of each object that was taken away, by its number. */
  copies: Map<number, mupdf.PDFObject>
  /** The number of the object last put in the place of one that is gone (it may be gone again). */
  replaced: Map<number, number>
  /** Fonts and images that did not come from MuPDF's memory and so never come out of it: substitutes, subsets. */
  own: Set<number>
  /**
   * Objects found to lead to nothing that is gone. That holds for as long as
   * they are there: what they refer to was made no later, so no undo takes
   * it first.
   */
  whole: Set<number>
}

const documents = new WeakMap<mupdf.PDFDocument, Kept>()

/** Begins keeping the resources of `doc`'s appearances; called once, before its first edit. */
export function keepResources(doc: mupdf.PDFDocument): void {
  documents.set(doc, { first: doc.countObjects(), store: null, copies: new Map(), replaced: new Map(), own: new Set(), whole: new Set() })
}

/** Lets go of what is kept for `doc`, which is about to be released. */
export function dropResources(doc: mupdf.PDFDocument): void {
  const kept = documents.get(doc)
  if (!kept) return
  documents.delete(doc)
  for (const copy of kept.copies.values()) copy.destroy()
  kept.store?.destroy()
}

/** Tells that MuPDF knows nothing of the font `font` of `doc`, made for one appearance: it needs no copy. */
export function neverShared(doc: mupdf.PDFDocument, font: mupdf.PDFObject): void {
  documents.get(doc)?.own.add(font.asIndirect())
}

/** Has every object it gives back released in the end. */
type Hold = (obj: mupdf.PDFObject) => mupdf.PDFObject

function holding<R>(use: (hold: Hold) => R): R {
  const held: mupdf.PDFObject[] = []
  try {
    return use((obj) => {
      held.push(obj)
      return obj
    })
  } finally {
    for (const obj of held) obj.destroy()
  }
}

/** An indirect reference ("12 0 R") as MuPDF prints it. */
const REFERENCE = /(\d+) \d+ R/g

/** The numbers `obj` (resolved) refers to, read from its printed form: a font's widths are hundreds of entries. */
const referencesOf = (obj: mupdf.PDFObject): number[] => [...obj.toString(true, true).matchAll(REFERENCE)].map((m) => Number(m[1]))

const isGone = (doc: mupdf.PDFDocument, num: number, hold: Hold): boolean => hold(hold(doc.newIndirect(num)).resolve()).isNull()

/** Whether `obj` is of a kind MuPDF makes once and refers to again: a font, an image, a colour space. */
function isShared(obj: mupdf.PDFObject, hold: Hold): boolean {
  const nameIn = (key: string | number): string => {
    const value = hold(obj.get(key))
    return value.isName() ? value.asName() : ''
  }
  if (obj.isArray()) return obj.length > 0 && nameIn(0) === 'ICCBased'
  if (!obj.isDictionary()) return false
  // A CIDFont goes with the Type0 font it is part of.
  return nameIn('Subtype') === 'Image' || (nameIn('Type') === 'Font' && !nameIn('Subtype').startsWith('CIDFont'))
}

/**
 * Keeps a copy of every font, image and colour space among the objects
 * `from` up to `to` (not included), the ones an edit made that is about to
 * be taken back.
 */
export function keepMade(doc: mupdf.PDFDocument, from: number, to: number): void {
  const kept = documents.get(doc)
  if (!kept) return
  holding((hold) => {
    const shared: mupdf.PDFObject[] = []
    for (let num = from; num < to; num++) {
      if (kept.copies.has(num) || kept.own.has(num)) continue
      const ref = hold(doc.newIndirect(num))
      if (isShared(hold(ref.resolve()), hold)) shared.push(ref)
    }
    if (shared.length === 0) return
    kept.store ??= new mupdf.PDFDocument()
    // One map for all of them, so that what they share is copied once (it knows only the objects there are now).
    const map = kept.store.newGraftMap()
    try {
      for (const ref of shared) kept.copies.set(ref.asIndirect(), map.graftObject(ref))
    } finally {
      map.destroy()
    }
  })
}

/**
 * Makes the normal appearance of annotation or widget `annot` whole: every
 * object its /Resources lead to is there again (see above). For a stamp it
 * is called between setting the image and drawing (MuPDF draws "DRAFT" for a
 * stamp whose image is gone), for everything else right after drawing.
 */
export function mendAppearance(doc: mupdf.PDFDocument, annot: mupdf.PDFAnnotation): void {
  const kept = documents.get(doc)
  // Nothing was ever taken away: nothing can be gone.
  if (!kept || kept.copies.size === 0) return
  holding((hold) => {
    /** The object to use instead of `num`, which is gone; null when there is no copy of it. */
    const substitute = (num: number): mupdf.PDFObject | null => {
      const before = kept.replaced.get(num)
      if (before !== undefined && !isGone(doc, before, hold)) return hold(doc.newIndirect(before))
      const copy = kept.copies.get(num)
      if (!copy) return null
      const made = hold(doc.graftObject(copy))
      kept.replaced.set(num, made.asIndirect())
      kept.own.add(made.asIndirect())
      return made
    }

    /** Puts a substitute for every reference in `holder` (and its direct parts) to an object that is gone. */
    const replaceIn = (holder: mupdf.PDFObject): void => {
      const entries: [string | number, mupdf.PDFObject][] = []
      holder.forEach((value, key) => entries.push([key, hold(value)]))
      for (const [key, value] of entries) {
        if (!value.isIndirect()) {
          if (value.isArray() || value.isDictionary()) replaceIn(value)
        } else if (value.asIndirect() >= kept.first && isGone(doc, value.asIndirect(), hold)) {
          const instead = substitute(value.asIndirect())
          if (instead) holder.put(key, instead)
        }
      }
    }

    /** Mends what `obj` (resolved) refers to, and everything below that. */
    const mend = (obj: mupdf.PDFObject): void => {
      const made = (): number[] => referencesOf(obj).filter((num) => num >= kept.first)
      if (made().some((num) => isGone(doc, num, hold))) replaceIn(obj)
      for (const num of made()) {
        if (kept.whole.has(num) || kept.own.has(num)) continue
        // Noted first: objects may refer to one another in a circle.
        kept.whole.add(num)
        mend(hold(hold(doc.newIndirect(num)).resolve()))
      }
    }

    const normal = hold(hold(annot.getObject()).get('AP', 'N'))
    // The appearance itself (a stamp not drawn yet has only its /Resources), or a button's, one per state.
    const looks = [normal]
    if (normal.isDictionary() && !normal.isStream()) normal.forEach((state) => void looks.push(hold(state)))
    for (const look of looks) {
      const resources = look.isDictionary() ? hold(look.get('Resources')) : null
      if (resources?.isDictionary()) mend(resources)
    }
  })
}
