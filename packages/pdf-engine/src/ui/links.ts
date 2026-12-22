// What hangs together across pages, for page ops and for deleting notes:
// replies (/IRT) and popups (/Parent) wherever they are, outline targets,
// links and form fields. Like core.ts, free of DOM and Node imports.
//
// Everything here reads the raw objects (`findPage(i)`, never `loadPage`)
// unless it has something to change on a page.
import type * as mupdf from 'mupdf'
import { isFatal } from './annots'
import { loadOutlineSafely, type MupdfOutline } from './outline'

/** An annotation by the page it is on (0-based) and its object number (0 for a direct object). */
export interface AnnotRef {
  page: number
  num: number
}

/** The replies and popups of every annotation of a document, by the object number of the annotation. */
export interface ReplyIndex {
  /** The annotations whose /IRT is `num`, in page order, then /Annots order. */
  repliesOf(num: number): AnnotRef[]
  /** The popups whose /Parent is `num`, in the same order. */
  popupsOf(num: number): AnnotRef[]
}

/** The object number a reference under `key` of `dict` points to, or null. */
function refNumber(dict: mupdf.PDFObject, key: string): number | null {
  const value = dict.get(key)
  try {
    return value.isIndirect() ? value.asIndirect() : null
  } finally {
    value.destroy()
  }
}

/** The raw /Subtype name of `dict`, '' when missing or not a name. */
export function subtypeOf(dict: mupdf.PDFObject): string {
  const sub = dict.get('Subtype')
  try {
    return sub.isName() ? sub.asName() : ''
  } finally {
    sub.destroy()
  }
}

/** Calls `use` with every entry of the raw /Annots array of `page` (a page object), in order. */
export function eachEntry(page: mupdf.PDFObject, use: (entry: mupdf.PDFObject) => void): void {
  const list = page.get('Annots')
  try {
    if (!list.isArray()) return
    for (let i = 0; i < list.length; i++) {
      const entry = list.get(i)
      try {
        if (entry.isDictionary()) use(entry)
      } finally {
        entry.destroy()
      }
    }
  } finally {
    list.destroy()
  }
}

/** Calls `use` with page `index`'s object; released afterwards. */
function withPageObject<R>(doc: mupdf.PDFDocument, index: number, use: (page: mupdf.PDFObject) => R): R {
  const page = doc.findPage(index)
  try {
    return use(page)
  } finally {
    page.destroy()
  }
}

/** The object numbers of the indirect /Annots entries of page `index`, in order. */
export function annotNumbers(doc: mupdf.PDFDocument, index: number): number[] {
  const nums: number[] = []
  withPageObject(doc, index, (page) =>
    eachEntry(page, (entry) => {
      if (entry.isIndirect()) nums.push(entry.asIndirect())
    })
  )
  return nums
}

/** Builds the reply index of `doc` from the raw /Annots arrays; no page is loaded. */
export function replyIndex(doc: mupdf.PDFDocument): ReplyIndex {
  const replies = new Map<number, AnnotRef[]>()
  const popups = new Map<number, AnnotRef[]>()
  const add = (map: Map<number, AnnotRef[]>, key: number, ref: AnnotRef): void => {
    const list = map.get(key)
    if (list) list.push(ref)
    else map.set(key, [ref])
  }
  const count = doc.countPages()
  for (let page = 0; page < count; page++) {
    withPageObject(doc, page, (obj) =>
      eachEntry(obj, (entry) => {
        const ref = { page, num: entry.isIndirect() ? entry.asIndirect() : 0 }
        const irt = refNumber(entry, 'IRT')
        if (irt !== null && irt !== ref.num) add(replies, irt, ref)
        if (subtypeOf(entry) === 'Popup') {
          const parent = refNumber(entry, 'Parent')
          if (parent !== null) add(popups, parent, ref)
        }
      })
    )
  }
  return {
    repliesOf: (num) => [...(replies.get(num) ?? [])],
    popupsOf: (num) => [...(popups.get(num) ?? [])]
  }
}

/** How many outline items `detachOutline` looks at; real outlines have far fewer. */
const MAX_OUTLINE_ITEMS = 100_000

/**
 * Takes the target (/Dest and /A) off every outline item that goes to a page
 * in `gone` (page indices, as the document is now); the item itself stays.
 * The raw /First, /Next tree is walked in the order `loadOutline` lists the
 * items (depth first), which tells each raw item its page. An outline MuPDF
 * cannot read (a cycle, say), or whose raw tree does not match what it read,
 * is left alone. Reading the outline may mend its nodes; inside a journal
 * operation that joins the operation.
 */
export function detachOutline(doc: mupdf.PDFDocument, gone: ReadonlySet<number>): void {
  let outline: MupdfOutline | null
  try {
    // Null too for an outline MuPDF cannot safely read (a cycle, say): left alone.
    outline = loadOutlineSafely(doc)
  } catch (e) {
    if (isFatal(e)) throw e
    return
  }
  const pages: (number | undefined)[] = []
  const flatten = (items: MupdfOutline): void => {
    for (const item of items) {
      pages.push(item.page)
      if (item.down) flatten(item.down)
    }
  }
  flatten(outline ?? [])
  if (!pages.some((page) => page !== undefined && gone.has(page))) return

  const held: mupdf.PDFObject[] = []
  const nodes: mupdf.PDFObject[] = []
  const seen = new Set<number>()
  const walk = (first: mupdf.PDFObject): boolean => {
    for (let node = first; node.isDictionary(); ) {
      if (node.isIndirect()) {
        if (seen.has(node.asIndirect())) return false
        seen.add(node.asIndirect())
      }
      if (nodes.length >= MAX_OUTLINE_ITEMS) return false
      nodes.push(node)
      const child = node.get('First')
      held.push(child)
      if (!walk(child)) return false
      const next = node.get('Next')
      held.push(next)
      node = next
    }
    return true
  }
  const trailer = doc.getTrailer()
  held.push(trailer)
  try {
    const first = trailer.get('Root', 'Outlines', 'First')
    held.push(first)
    if (!walk(first) || nodes.length !== pages.length) return
    nodes.forEach((node, i) => {
      const page = pages[i]
      if (page !== undefined && gone.has(page)) {
        node.delete('Dest')
        node.delete('A')
      }
    })
  } finally {
    for (const obj of held) obj.destroy()
  }
}

/** Whether page `index` has a raw /Link annotation; pages without one are never loaded. */
function hasLinks(doc: mupdf.PDFDocument, index: number): boolean {
  let found = false
  withPageObject(doc, index, (page) =>
    eachEntry(page, (entry) => {
      if (!found && subtypeOf(entry) === 'Link') found = true
    })
  )
  return found
}

/** Deletes the links of the pages `keep` that go to a page in `gone` (page indices, as the document is now). */
export function dropLinksTo(doc: mupdf.PDFDocument, gone: ReadonlySet<number>, keep: number[]): void {
  for (const index of keep) {
    if (!hasLinks(doc, index)) continue
    const page = doc.loadPage(index)
    try {
      const links = page.getLinks()
      try {
        const doomed = links.filter((link) => !link.isExternal() && gone.has(doc.resolveLink(link)))
        for (const link of doomed) page.deleteLink(link)
      } finally {
        for (const link of links) link.destroy()
      }
    } finally {
      page.destroy()
    }
  }
}

/** How deep `pruneFields` follows /Kids; real forms nest a few levels at most. */
const MAX_FIELD_DEPTH = 32

/**
 * Takes the widgets that sit on the pages `gonePageNums` (page object
 * numbers; a widget sits on the page whose /Annots holds it) out of the
 * /Kids of their fields, and a field whose /Kids that empties (or that is a
 * widget itself, on such a page) out of /AcroForm /Fields or its parent's
 * /Kids.
 */
export function pruneFields(doc: mupdf.PDFDocument, gonePageNums: ReadonlySet<number>): void {
  const widgets = new Set<number>()
  for (const num of gonePageNums) {
    const ref = doc.newIndirect(num)
    try {
      eachEntry(ref, (entry) => {
        if (entry.isIndirect()) widgets.add(entry.asIndirect())
      })
    } finally {
      ref.destroy()
    }
  }
  if (widgets.size === 0) return
  const seen = new Set<number>()
  /** Prunes the field list `list` (from the end, so that indices stay valid). */
  const prune = (list: mupdf.PDFObject, depth: number): void => {
    if (!list.isArray() || depth > MAX_FIELD_DEPTH) return
    for (let i = list.length - 1; i >= 0; i--) {
      const field = list.get(i)
      try {
        if (field.isIndirect()) {
          // A loop of /Kids is followed once.
          if (seen.has(field.asIndirect())) continue
          seen.add(field.asIndirect())
        }
        if (!field.isDictionary()) continue
        const kids = field.get('Kids')
        try {
          if (kids.isArray() && kids.length > 0) {
            prune(kids, depth + 1)
            if (kids.length === 0) list.delete(i)
          } else if (field.isIndirect() && widgets.has(field.asIndirect())) {
            list.delete(i)
          }
        } finally {
          kids.destroy()
        }
      } finally {
        field.destroy()
      }
    }
  }
  const trailer = doc.getTrailer()
  try {
    const fields = trailer.get('Root', 'AcroForm', 'Fields')
    try {
      prune(fields, 0)
    } finally {
      fields.destroy()
    }
  } finally {
    trailer.destroy()
  }
}
