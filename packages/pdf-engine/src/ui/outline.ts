// Reading the outline (bookmarks) without letting a damaged or crafted one
// hide it or take the engine down. MuPDF's loadOutline gives up on a cycle
// and recurses once per level, so an outline thousands of levels deep runs
// the WASM stack out, which leaves MuPDF unusable for every open document.
// The raw /First, /Next tree is checked first, without recursion; only an
// outline that passes goes to MuPDF, and any other is read here.
import * as mupdf from 'mupdf'
import { isFatal } from './annots'
import type { OutlineItem } from './types'

export type MupdfOutline = NonNullable<ReturnType<mupdf.Document['loadOutline']>>

/** How deep an outline MuPDF is given may go; 1000 levels were seen to work, 3000 to crash. */
const MAX_MUPDF_DEPTH = 256
/** How deep the items read here go; deeper ones are left out. */
const MAX_READ_DEPTH = 64
/** How many items are read at most. */
const MAX_ITEMS = 100_000

interface RawItem {
  node: mupdf.PDFObject
  depth: number
  children: OutlineItem[]
}

/**
 * Walks the raw outline depth first, without recursion. Calls `use` with
 * each item (its node and depth; release nothing) and returns false when
 * the tree has a cycle, is deeper than `maxDepth` or longer than MAX_ITEMS.
 * With `prune`, a node already seen, one past `maxDepth` or past MAX_ITEMS
 * is skipped instead, and the walk carries on.
 */
function walk(doc: mupdf.PDFDocument, maxDepth: number, prune: boolean, use: (item: RawItem, parent: RawItem | null) => void): boolean {
  const held: mupdf.PDFObject[] = []
  const hold = (obj: mupdf.PDFObject): mupdf.PDFObject => {
    held.push(obj)
    return obj
  }
  const seen = new Set<number>()
  let items = 0
  try {
    const trailer = hold(doc.getTrailer())
    const stack: { node: mupdf.PDFObject; depth: number; parent: RawItem | null }[] = [
      { node: hold(trailer.get('Root', 'Outlines', 'First')), depth: 1, parent: null }
    ]
    for (let entry = stack.pop(); entry; entry = stack.pop()) {
      const { node, depth, parent } = entry
      if (!node.isDictionary()) continue
      const num = node.isIndirect() ? node.asIndirect() : 0
      const known = num !== 0 && seen.has(num)
      if (known || depth > maxDepth || items >= MAX_ITEMS) {
        if (!prune) return false
        // A seen node would bring its siblings back round; a deep or late one keeps its siblings.
        if (known || items >= MAX_ITEMS) continue
        stack.push({ node: hold(node.get('Next')), depth, parent })
        continue
      }
      if (num !== 0) seen.add(num)
      items++
      const item: RawItem = { node, depth, children: [] }
      use(item, parent)
      // Next sibling below the first child on the stack: the child comes out first.
      stack.push({ node: hold(node.get('Next')), depth, parent })
      stack.push({ node: hold(node.get('First')), depth: depth + 1, parent: item })
    }
    return true
  } finally {
    for (const obj of held) obj.destroy()
  }
}

/** Whether MuPDF's loadOutline can be given this document's outline: no cycle, not too deep. */
function mupdfCanRead(doc: mupdf.PDFDocument): boolean {
  try {
    return walk(doc, MAX_MUPDF_DEPTH, false, () => {})
  } catch (e) {
    if (isFatal(e)) throw e
    return false
  }
}

/**
 * MuPDF's outline of `doc`, or null when there is none or MuPDF cannot
 * safely read it (`readOutline` then reads it). Throws what loadOutline
 * throws.
 */
export function loadOutlineSafely(doc: mupdf.PDFDocument): MupdfOutline | null {
  if (!mupdfCanRead(doc)) return null
  return doc.loadOutline()
}

function convert(items: MupdfOutline): OutlineItem[] {
  return items.map((item) => ({
    title: item.title ?? '',
    page: item.page !== undefined && item.page >= 0 ? item.page : null,
    children: item.down ? convert(item.down) : []
  }))
}

/**
 * The outline of `doc`: MuPDF's when it can read it, otherwise read here
 * item by item, leaving out what would repeat (a cycle) and what lies
 * deeper than MAX_READ_DEPTH levels. Never throws but for a fatal error.
 */
export function readOutline(doc: mupdf.PDFDocument): OutlineItem[] {
  try {
    if (mupdfCanRead(doc)) return convert(doc.loadOutline() ?? [])
  } catch (e) {
    if (isFatal(e)) throw e
  }
  try {
    return readRaw(doc)
  } catch (e) {
    if (isFatal(e)) throw e
    return []
  }
}

/** The outline read from the raw tree, for one MuPDF cannot read. */
function readRaw(doc: mupdf.PDFDocument): OutlineItem[] {
  const pages = new Map<number, number>()
  const count = doc.countPages()
  for (let i = 0; i < count; i++) {
    const page = doc.findPage(i)
    try {
      if (page.isIndirect()) pages.set(page.asIndirect(), i)
    } finally {
      page.destroy()
    }
  }
  const top: OutlineItem[] = []
  walk(doc, MAX_READ_DEPTH, true, (item, parent) => {
    const out: OutlineItem = { title: titleOf(item.node), page: pageOf(doc, item.node, pages), children: item.children }
    ;(parent ? parent.children : top).push(out)
  })
  return top
}

function titleOf(node: mupdf.PDFObject): string {
  const title = node.get('Title')
  try {
    return title.isString() ? title.asString() : ''
  } finally {
    title.destroy()
  }
}

/** The page an item goes to: its /Dest, or the /D of a GoTo /A; null when there is none MuPDF can resolve. */
function pageOf(doc: mupdf.PDFDocument, node: mupdf.PDFObject, pages: Map<number, number>): number | null {
  const held: mupdf.PDFObject[] = []
  const hold = (obj: mupdf.PDFObject): mupdf.PDFObject => {
    held.push(obj)
    return obj
  }
  try {
    let dest = hold(node.get('Dest'))
    if (dest.isNull()) {
      const action = hold(node.get('A'))
      if (!action.isDictionary() || hold(action.get('S')).asName() !== 'GoTo') return null
      dest = hold(action.get('D'))
    }
    if (dest.isName() || dest.isString()) {
      const name = dest.isName() ? dest.asName() : dest.asString()
      const page = doc.resolveLink('#nameddest=' + encodeURIComponent(name))
      return page >= 0 ? page : null
    }
    if (!dest.isArray()) {
      // A named destination may resolve to a dictionary holding /D.
      return null
    }
    const target = hold(dest.get(0))
    if (target.isIndirect()) return pages.get(target.asIndirect()) ?? null
    return target.isNumber() && target.asNumber() >= 0 && target.asNumber() < doc.countPages() ? target.asNumber() : null
  } catch (e) {
    if (isFatal(e)) throw e
    return null
  } finally {
    for (const obj of held) obj.destroy()
  }
}
