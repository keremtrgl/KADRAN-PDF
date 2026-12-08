// Dragging pages within the organizer's list (native drag and drop): which
// pages are dragged, the gap they would go into, and the move a drop makes.
// Only a drag that carries this list's own type counts: a file dragged in
// from Explorer (to be opened) is never taken for a page move, even when an
// earlier page drag never got its dragend (its thumbnail scrolled out of
// the list and was removed, so the event went to a detached node).
import { useEffect, useRef, useState } from 'react'
import { moveOp } from './selection'

/** The type a page drag carries in its DataTransfer. */
export const PAGE_DRAG_TYPE = 'application/x-pdf-pages'

const carriesPages = (e: { dataTransfer: DataTransfer | null }): boolean =>
  [...(e.dataTransfer?.types ?? [])].includes(PAGE_DRAG_TYPE)

export interface PageDrag {
  /** The gap a drop would move the pages into; null while a drop would move nothing. */
  dropAt: number | null
  /** A thumbnail's drag began, with these pages. */
  start(pages: number[], e: React.DragEvent): void
  /** The source thumbnail's dragend. */
  end(): void
  /** For the list element. */
  listProps: {
    onDragEnter(e: React.DragEvent): void
    onDragOver(e: React.DragEvent): void
    onDrop(e: React.DragEvent): void
    onDragLeave(e: React.DragEvent): void
  }
}

/**
 * `gapAt` gives the gap (see `dropTarget`) under a client y; `onMove` gets
 * the move of a drop that changes the order (`moveOp`).
 */
export function usePageDrag(
  gapAt: (clientY: number) => number,
  onMove: (op: { pages: number[]; to: number }) => void
): PageDrag {
  const dragging = useRef<number[] | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  const stopListening = useRef<() => void>(() => {})

  const end = (): void => {
    stopListening.current()
    stopListening.current = () => {}
    dragging.current = null
    setDropAt(null)
  }
  const endRef = useRef(end)
  endRef.current = end
  useEffect(() => () => stopListening.current(), [])

  /** The pages of this drag, or null for one that is not a page drag of this list. */
  const pagesOf = (e: React.DragEvent): number[] | null => {
    if (!carriesPages(e)) return null
    return dragging.current
  }

  return {
    dropAt,
    start(pages, e) {
      endRef.current()
      dragging.current = pages
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData(PAGE_DRAG_TYPE, pages.join(','))
      }
      // A drag that ends anywhere in the window ends here too, also when the
      // source thumbnail is gone by then. Bubbling: after the list's own drop.
      const finish = (): void => endRef.current()
      document.addEventListener('dragend', finish)
      document.addEventListener('drop', finish)
      stopListening.current = () => {
        document.removeEventListener('dragend', finish)
        document.removeEventListener('drop', finish)
      }
    },
    end,
    listProps: {
      onDragEnter(e) {
        // Another drag than ours: whatever an earlier one left is forgotten.
        if (!carriesPages(e) && dragging.current) end()
      },
      onDragOver(e) {
        const pages = pagesOf(e)
        if (!pages) return
        e.preventDefault()
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
        const gap = gapAt(e.clientY)
        // The line shows only where a drop would move something.
        setDropAt(moveOp(pages, gap) ? gap : null)
      },
      onDrop(e) {
        const pages = pagesOf(e)
        if (!pages) return
        e.preventDefault()
        const op = moveOp(pages, gapAt(e.clientY))
        end()
        if (op) onMove(op)
      },
      onDragLeave(e) {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropAt(null)
      }
    }
  }
}
