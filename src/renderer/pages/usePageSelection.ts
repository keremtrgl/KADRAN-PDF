// The organizer's selection of the active document, kept where the pages
// go: it follows them through every change of the layout.
import { useState } from 'react'
import type { DocEditState } from '../state/docModel'
import { afterLayout, NO_PAGES_SELECTED, type PageSelection } from './selection'

interface Tracked {
  docId: string | undefined
  sel: PageSelection
  epoch: number
  allRev: number
  /** The layout the selection is of (`DocEditState.origins`). */
  origins: (number | null)[] | null
}

const identity = (n: number): number[] => Array.from({ length: n }, (_, k) => k)

/**
 * The organizer's selection of the active document, and how to set it. It
 * starts empty for each document, follows its pages when the layout changes
 * (`afterLayout`: a page op, its undo or redo, a replay), stays as it is
 * across a save (the pages are the same, only now the base), and never
 * names a page past the end.
 */
export function usePageSelection(
  docId: string | undefined,
  edits: DocEditState,
  pageCount: number
): [PageSelection, (sel: PageSelection) => void] {
  const { epoch, allRev, origins } = edits
  const [tracked, setTracked] = useState<Tracked>(() => ({ docId, sel: NO_PAGES_SELECTED, epoch, allRev, origins }))
  let now = tracked
  if (tracked.docId !== docId) now = { docId, sel: NO_PAGES_SELECTED, epoch, allRev, origins }
  else if (tracked.epoch !== epoch || tracked.allRev !== allRev) {
    const rebased = tracked.epoch !== epoch
    const { sel } = tracked
    if (rebased && tracked.allRev === allRev) {
      // Saved: the pages are the base now, in the same place.
      now = { ...tracked, epoch, origins }
    } else {
      // The selection's pages as they were: after a save that came in the
      // same update, the new base itself (whose origins the new ones are);
      // null origins: the pages are as in the base document.
      const reach = identity(Math.max(-1, ...sel.pages, sel.anchor ?? -1) + 1)
      const before = rebased ? reach : (tracked.origins ?? reach)
      now = { ...tracked, sel: afterLayout(sel, origins ?? identity(pageCount), before), epoch, allRev, origins }
    }
  }
  // Taken in during this render, so nothing is ever shown for the old layout.
  if (now !== tracked) setTracked(now)
  const pages = now.sel.pages.filter((p) => p < pageCount)
  const { anchor } = now.sel
  const sel =
    pages.length === now.sel.pages.length && (anchor === null || anchor < pageCount)
      ? now.sel
      : { pages, anchor: anchor !== null && anchor < pageCount ? anchor : (pages[0] ?? null) }
  const set = (next: PageSelection): void => setTracked({ docId, sel: next, epoch, allRev, origins })
  return [sel, set]
}
