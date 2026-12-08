// The sidebar's list of page thumbnails, which is also the page organizer:
// pages are selected with Ctrl and Shift (or Up/Down, Home/End), moved by
// dragging (or Ctrl+Up/Down), and changed with the tools above the list,
// the context menu, and the Delete key. Only the thumbnails in or near the
// visible part of the list have elements, so a long document stays cheap.
// They are drawn at THUMBNAIL_SCALE through the render queue, after all the
// work of the pages in the viewer.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDocEditState } from '../annot/EditContext'
import type { PageSize, Rotation } from '../engine/types'
import type { PageActionResult, PageActions } from '../pages/pageActions'
import { PageMenu } from '../pages/PageMenu'
import { PageToolbar, type PageToolsState } from '../pages/PageToolbar'
import { blankPlace, dropTarget, moveOp, pageTargets, select, type PageSelection } from '../pages/selection'
import { usePageDrag } from '../pages/usePageDrag'
import { matchOrganizerKey } from '../shortcuts'
import { pageRev } from '../state/docModel'
import { visibleRange, type PageRect } from '../viewer/layout'
import type { RenderQueue } from '../viewer/renderQueue'

/** Width of a thumbnail on screen, in CSS pixels. */
const THUMB_WIDTH = 120
/** Height of the page number under a thumbnail. */
const LABEL_HEIGHT = 20
/** Space above the first thumbnail and below each one. */
const GAP = 12
/** Thumbnails drawn beyond the visible ones, on each side. */
const OVERSCAN = 3

export interface ThumbnailsProps {
  docId: string
  pageSizes: PageSize[]
  rotation: Rotation
  /** 0-based. */
  currentPage: number
  renders: RenderQueue
  /** Called with the 0-based page that was clicked. */
  onGoto(page: number): void
  /** The selected pages; the tools act on them, or on the current page when none is. */
  selection: PageSelection
  onSelect(selection: PageSelection): void
  /** The pages may be changed now: permitted, and no save holds the document. */
  canEdit: boolean
  /** Why they may not, shown in the tools' tooltips; null when there is nothing to say. */
  disabledReason: string | null
  /** The owner rights that extracting needs. */
  canExtract: boolean
  actions: PageActions
}

const all = (count: number): number[] => Array.from({ length: count }, (_, k) => k)

export function Thumbnails({
  docId,
  pageSizes,
  rotation,
  currentPage,
  renders,
  onGoto,
  selection,
  onSelect,
  canEdit,
  disabledReason,
  canExtract,
  actions
}: ThumbnailsProps): React.JSX.Element {
  const { t } = useTranslation()
  const rootRef = useRef<HTMLDivElement>(null)
  const organizerRef = useRef<HTMLDivElement>(null)
  // The document shown now, for a key's op that lands after a switch to another one.
  const shownDoc = useRef(docId)
  shownDoc.current = docId
  const [scrollTop, setScrollTop] = useState(0)
  const [height, setHeight] = useState(0)
  // The context menu: where it was asked for and the pages it acts on.
  const [menu, setMenu] = useState<{ x: number; y: number; pages: number[]; from: HTMLElement | null } | null>(null)
  // The thumbnail the keys go from (the list's one tab stop), and one to give the focus once it is drawn.
  const [tabStop, setTabStop] = useState<number | null>(null)
  const [focusTarget, setFocusTarget] = useState<number | null>(null)
  const edits = useDocEditState(docId)
  const count = pageSizes.length

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const measure = (): void => setHeight(root.clientHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  // One rectangle per thumbnail with its page number, top to bottom.
  const items = useMemo(() => {
    const turned = rotation === 90 || rotation === 270
    let y = GAP
    const rects: PageRect[] = pageSizes.map((size, index) => {
      const w = turned ? size.height : size.width
      const h = turned ? size.width : size.height
      const boxHeight = w > 0 ? Math.round((THUMB_WIDTH * h) / w) : THUMB_WIDTH
      const rect = { index, x: 0, y, width: THUMB_WIDTH, height: boxHeight + LABEL_HEIGHT }
      y += rect.height + GAP
      return rect
    })
    return { rects, total: y }
  }, [pageSizes, rotation])

  /** Scrolls the list so that the thumbnail of `page` is in sight (and drawn). */
  const reveal = (page: number): void => {
    const root = rootRef.current
    const rect = items.rects[page]
    if (!root || !rect) return
    if (rect.y < root.scrollTop) root.scrollTop = rect.y - GAP
    else if (rect.y + rect.height > root.scrollTop + root.clientHeight) {
      root.scrollTop = rect.y + rect.height + GAP - root.clientHeight
    }
    setScrollTop(root.scrollTop)
  }

  // The current page changed (scrolling the document, a click here): keep
  // its thumbnail in sight.
  useEffect(() => reveal(currentPage), [currentPage, items])

  // The focus goes to a thumbnail once it is drawn (after a key moved it there, or its pages changed).
  // Not drawn yet: it is scrolled into sight once, and given up on if still not drawn after that.
  const revealedFor = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (focusTarget === null) return
    const page = Math.min(focusTarget, count - 1)
    const el = page < 0 ? null : rootRef.current?.querySelector<HTMLElement>(`[data-thumbnail="${page}"]`)
    if (el || page < 0 || revealedFor.current === page) {
      el?.focus()
      revealedFor.current = null
      setFocusTarget(null)
    } else {
      revealedFor.current = page
      reveal(page)
    }
  })

  // The pages moved, went or came: the menu's pages are not the ones it was opened on.
  useEffect(() => setMenu(null), [edits.orderRev])

  // What the tools act on: the selection, or else the current page.
  const selected = selection.pages.filter((p) => p < count)
  const targets = pageTargets(selection.pages, currentPage, count)
  const tools = (pages: number[]): PageToolsState => ({
    canEdit: canEdit && pages.length > 0,
    disabledReason,
    canExtract: canExtract && pages.length > 0,
    allTargeted: pages.length >= count
  })
  /** The page actions on `pages`; a new blank page is as large as the selected page next to it, or the last page. */
  const act = (pages: number[], sized: boolean) => ({
    onRotate: (by: 90 | 270) => void actions.rotate(docId, pages, by),
    onDelete: () => void actions.remove(docId, pages),
    onInsertFile: () => void actions.insertFromFile(docId, Math.max(...pages) + 1),
    onExtract: () => void actions.extract(docId, pages),
    blank: (where: 'before' | 'after') => {
      const { at, like } = blankPlace(pages, sized, count, where === 'before')
      void actions.insertBlank(docId, at, like)
    }
  })
  const toolbar = act(targets, selected.length > 0)
  const stop = Math.max(0, Math.min(tabStop ?? currentPage, count - 1))
  const focusOn = (page: number): void => {
    setTabStop(page)
    setFocusTarget(page)
  }
  /**
   * After a key's page op: `then` runs only when the op was made, this
   * document is still the one shown, and the focus is still in the organizer
   * (not taken elsewhere meanwhile).
   */
  const afterKeyOp = (result: PageActionResult, then: () => void): void => {
    if (result === null || !('ok' in result) || !result.ok || shownDoc.current !== docId) return
    if (organizerRef.current?.contains(document.activeElement)) then()
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const target = e.target as Element
    // The menu's keys are its own.
    if (target.closest?.('[role="menu"]')) return
    const key = matchOrganizerKey(e.nativeEvent)
    if (key === null) return
    const inList = target.closest?.('[role="listbox"]') != null
    // The arrows, Home and End of the tools strip are not the list's.
    if (key !== 'deletePages' && key !== 'selectAllPages' && !inList) return
    // Never also the window's keys (Delete: the selected annotation of the viewer; Home/End: paging).
    e.preventDefault()
    const from = target instanceof HTMLElement && target.dataset.thumbnail ? Number(target.dataset.thumbnail) : stop
    switch (key) {
      case 'selectAllPages':
        onSelect({ pages: all(count), anchor: selection.anchor ?? 0 })
        return
      case 'deletePages': {
        const state = tools(selected)
        if (selected.length === 0 || !state.canEdit || state.allTargeted) return
        // Its thumbnail goes: the focus waits in the list, then goes to the page now in its place.
        rootRef.current?.focus()
        const near = Math.min(...selected)
        void actions.remove(docId, selected).then((result) => afterKeyOp(result, () => focusOn(near)))
        return
      }
      case 'movePagesUp':
      case 'movePagesDown': {
        if (selected.length === 0 || !tools(selected).canEdit) return
        const gap = key === 'movePagesUp' ? Math.min(...selected) - 1 : Math.max(...selected) + 2
        const op = gap < 0 || gap > count ? null : moveOp(selected, gap)
        if (!op) return
        // The focused page goes along: it keeps the focus where it ends up.
        const k = op.pages.indexOf(from)
        const lands = op.to + Math.max(0, k)
        void actions.move(docId, op.pages, op.to).then((result) =>
          afterKeyOp(result, () => {
            focusOn(lands)
            onGoto(lands)
          })
        )
        return
      }
      default: {
        if (count === 0) return
        const to =
          key === 'focusFirst' ? 0 : key === 'focusLast' ? count - 1 : Math.max(0, Math.min(count - 1, from + (key === 'focusPrev' ? -1 : 1)))
        const base = selection.anchor === null ? { pages: [from], anchor: from } : selection
        onSelect(e.shiftKey ? select(base, to, { ctrl: false, shift: true }) : select(selection, to, { ctrl: false, shift: false }))
        onGoto(to)
        focusOn(to)
      }
    }
  }

  const onClick = (page: number, e: React.MouseEvent): void => {
    onSelect(select(selection, page, { ctrl: e.ctrlKey, shift: e.shiftKey }))
    onGoto(page)
  }

  const onContextMenu = (page: number, e: React.MouseEvent<HTMLElement>): void => {
    e.preventDefault()
    let pages = selected
    if (!selected.includes(page)) {
      pages = [page]
      onSelect(select(selection, page, { ctrl: false, shift: false }))
    }
    // From the keyboard (the menu key, Shift+F10) there is no pointer: next to the thumbnail.
    const box = e.currentTarget.getBoundingClientRect()
    const fromKeys = e.clientX === 0 && e.clientY === 0
    setMenu({
      x: fromKeys ? box.left + box.width / 2 : e.clientX,
      y: fromKeys ? box.top + box.height / 2 : e.clientY,
      pages,
      from: e.currentTarget
    })
  }

  const drag = usePageDrag(
    (clientY) => {
      const root = rootRef.current
      const y = clientY - (root?.getBoundingClientRect().top ?? 0) + (root?.scrollTop ?? 0)
      return dropTarget(
        y,
        items.rects.map((r) => ({ top: r.y, height: r.height }))
      )
    },
    (op) => void actions.move(docId, op.pages, op.to)
  )
  const onDragStart = (page: number, e: React.DragEvent): void => {
    let pages = selected
    if (!selected.includes(page)) {
      pages = [page]
      onSelect(select(selection, page, { ctrl: false, shift: false }))
    }
    drag.start(pages, e)
  }
  const lineTop =
    drag.dropAt === null
      ? null
      : drag.dropAt < items.rects.length
        ? items.rects[drag.dropAt].y - GAP / 2
        : items.total - GAP / 2

  const chosen = new Set(selected)
  const [first, last] = height > 0 ? visibleRange(items.rects, scrollTop, height, OVERSCAN) : [0, -1]
  const menuPages = menu?.pages.filter((p) => p < count) ?? []
  const menuActs = act(menuPages, true)
  return (
    <div ref={organizerRef} className="page-organizer" onKeyDown={onKeyDown}>
      <PageToolbar
        {...tools(targets)}
        onRotate={toolbar.onRotate}
        onDelete={toolbar.onDelete}
        onInsertBlank={() => toolbar.blank('after')}
        onInsertFile={toolbar.onInsertFile}
        onExtract={toolbar.onExtract}
      />
      <div
        ref={rootRef}
        className="thumbnails"
        role="listbox"
        aria-multiselectable="true"
        aria-label={t('sidebar.pages')}
        // The list's tab stop when the thumbnail that is one is not drawn.
        tabIndex={stop >= first && stop <= last ? -1 : 0}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        {...drag.listProps}
      >
        <div style={{ position: 'relative', height: items.total }}>
          {items.rects.slice(first, last + 1).map((rect) => (
            <Thumbnail
              key={rect.index}
              docId={docId}
              rect={rect}
              rev={pageRev(edits, rect.index)}
              rotation={rotation}
              active={rect.index === currentPage}
              selected={chosen.has(rect.index)}
              tabStop={rect.index === stop}
              draggable={canEdit}
              renders={renders}
              onClick={onClick}
              onContextMenu={onContextMenu}
              onDragStart={onDragStart}
              onDragEnd={drag.end}
              onFocus={setTabStop}
              onFocusLost={() => rootRef.current?.focus()}
            />
          ))}
          {lineTop !== null && (
            <div className="thumbnail-drop-line" data-drop-line="" aria-hidden="true" style={{ top: lineTop }} />
          )}
        </div>
      </div>
      {menu && menuPages.length > 0 && (
        <PageMenu
          at={menu}
          {...tools(menuPages)}
          onRotate={menuActs.onRotate}
          onDelete={menuActs.onDelete}
          onInsertBlank={menuActs.blank}
          onInsertFile={menuActs.onInsertFile}
          onExtract={menuActs.onExtract}
          onClose={(refocus) => {
            setMenu(null)
            if (refocus) (menu.from?.isConnected ? menu.from : rootRef.current)?.focus()
          }}
        />
      )}
    </div>
  )
}

interface ThumbnailProps {
  docId: string
  rect: PageRect
  /** The page's revision: a new one redraws the thumbnail. */
  rev: number
  rotation: Rotation
  active: boolean
  selected: boolean
  /** The list's one tab stop (the others are reached with the arrow keys). */
  tabStop: boolean
  draggable: boolean
  renders: RenderQueue
  onClick(page: number, e: React.MouseEvent): void
  onContextMenu(page: number, e: React.MouseEvent<HTMLElement>): void
  onDragStart(page: number, e: React.DragEvent): void
  onDragEnd(): void
  onFocus(page: number): void
  /** It is removed (scrolled out of the list) while it has the focus. */
  onFocusLost(): void
}

function Thumbnail({
  docId,
  rect,
  rev,
  rotation,
  active,
  selected,
  tabStop,
  draggable,
  renders,
  onClick,
  onContextMenu,
  onDragStart,
  onDragEnd,
  onFocus,
  onFocusLost
}: ThumbnailProps): React.JSX.Element {
  const { t } = useTranslation()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const page = rect.index

  // Removed with the focus on it: the focus would fall to the page, and the
  // arrow keys with it to the viewer. It stays in the list instead. (This
  // runs while the button is still in the document.)
  const lost = useRef(onFocusLost)
  lost.current = onFocusLost
  useLayoutEffect(() => {
    const button = buttonRef.current
    return () => {
      if (button && document.activeElement === button) lost.current()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    renders.thumbnail(docId, page, rev, rotation, controller.signal).then(
      (bmp) => {
        const canvas = canvasRef.current
        if (!canvas || controller.signal.aborted) return
        canvas.width = bmp.width
        canvas.height = bmp.height
        canvas.getContext('2d')?.drawImage(bmp, 0, 0)
        canvas.dataset.rendered = 'true'
      },
      (error: unknown) => {
        if (controller.signal.aborted || (error as { name?: unknown } | null)?.name === 'AbortError') return
        console.error(`The thumbnail of page ${page + 1} could not be rendered:`, error)
      }
    )
    return () => controller.abort()
  }, [docId, page, rev, rotation, renders])

  const classes = ['thumbnail', active && 'thumbnail-active', selected && 'thumbnail-selected'].filter(Boolean)
  return (
    <button
      ref={buttonRef}
      type="button"
      role="option"
      data-thumbnail={page}
      aria-label={t('sidebar.thumbnail', { page: page + 1 })}
      aria-current={active ? 'page' : undefined}
      aria-selected={selected}
      className={classes.join(' ')}
      style={{ top: rect.y, height: rect.height }}
      tabIndex={tabStop ? 0 : -1}
      draggable={draggable}
      onClick={(e) => onClick(page, e)}
      onContextMenu={(e) => onContextMenu(page, e)}
      onDragStart={(e) => onDragStart(page, e)}
      onDragEnd={onDragEnd}
      onFocus={() => onFocus(page)}
    >
      <canvas
        ref={canvasRef}
        className="thumbnail-canvas"
        style={{ width: THUMB_WIDTH, height: rect.height - LABEL_HEIGHT }}
      />
      <span className="thumbnail-label" aria-hidden="true">
        {page + 1}
      </span>
    </button>
  )
}
