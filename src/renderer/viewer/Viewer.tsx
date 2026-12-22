// The scrolling page area of one tab. Only the pages in or near the viewport
// have elements; the rest of the document is the empty space of a spacer
// that is as large as the whole layout.
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { EditContext, useDocEditState } from '../annot/EditContext'
import { useAnnouncement } from '../annot/AnnotationLayer'
import { useSelectionReset, useTools } from '../annot/toolState'
import { isMarkupTool, useMarkupFromSelection } from '../annot/useMarkupFromSelection'
import type { Edge } from '../commands'
import type { Rotation } from '../engine/types'
import { nextFieldPage } from '../forms/fieldNav'
import type { Match } from '../search/find'
import { pageRev } from '../state/docModel'
import { useSettings } from '../state/settings'
import { useReducedMotion } from '../theme'
import type { Tab } from '../state/tabs'
import type { SearchResults } from '../search/types'
import {
  PAGE_GAP,
  SCROLLBAR_WIDTH,
  accumulateWheel,
  anchorAt,
  computeLayout,
  followScroll,
  pageAtScroll,
  renderScale,
  resolveZoom,
  revealScroll,
  scrollForAnchor,
  stepPage,
  visibleRange,
  zoomStep,
  type Anchor,
  type Layout,
  type PageRect,
  type WheelState
} from './layout'
import { PAGE_STACK_ATTR, useCopyAll, useSelectionPages, VIEWER_DOC_ATTR } from './copyAll'
import { PageStatus } from './PageStatus'
import { PageView } from './PageView'
import type { RenderQueue } from './renderQueue'
import { toView, viewTransform } from './textGeometry'
import { CopyBlockedNotice } from './TextLayer'
import { useTextSelect } from './useTextSelect'

/** Pages drawn beyond the visible ones, on each side. */
const OVERSCAN = 2

export interface ViewerProps {
  /** A tab whose document is open (`status: 'ready'`). */
  tab: Tab
  /** Where the pages get their bitmaps, text and links from. */
  renders: RenderQueue
  /** Reports a new current page or zoom for the tab. */
  onChange(patch: Pick<Partial<Tab>, 'currentPage' | 'zoom'>): void
  /** Reports the zoom on screen (1 is 100%) whenever it is resolved anew. */
  onScale?(scale: number): void
  /** The search matches of this tab's document to highlight, and the current one to bring into view. */
  search?: SearchResults | null
  /**
   * Presentation mode: the page is centred, a click goes to the next page
   * (a link is still followed) and the pointer hides while it rests.
   */
  presentation?: boolean
  /** The pages of a document that have form fields (`EngineClient.fieldPages`); without it no fields are shown. */
  fieldPages?(docId: string): Promise<number[]>
  /**
   * False for the document side by side with the active one: it does not
   * speak to a screen reader (only the active pane announces).
   */
  active?: boolean
  /**
   * The sentence of this document read aloud: its page, its boxes on the
   * page (page space) and a new `key` for every sentence. It is marked, and
   * the view goes to it unless the user scrolled a moment ago.
   */
  reading?: { page: number; rects: [number, number, number, number][]; key: number } | null
}

interface Viewport {
  width: number
  height: number
}

/** Where a point of the content should end up in the viewport after the next layout. */
interface PendingAnchor {
  anchor: Anchor | null
  x: number
  y: number
}

const NO_PAGES: number[] = []

/**
 * Where each tab's view was when its viewer went away (another tab shown),
 * in memory only: the point of the page at the top centre of the viewport.
 * The tab itself keeps only its page; this brings back the place within it.
 */
const placeOfTab = new Map<string, { page: number; anchor: PendingAnchor }>()

/** Forgets the place of a closed tab. */
export function forgetPlace(tabId: string): void {
  placeOfTab.delete(tabId)
}

/** What scrolls the shown viewers to an end of their document, by tab. */
const edgeOfTab = new Map<string, (edge: Edge) => void>()

/** Scrolls the viewer of the tab, when it is shown, to the very beginning or end of the document (Home, End). */
export function goToEdge(tabId: string, edge: Edge): void {
  edgeOfTab.get(tabId)?.(edge)
}

/** Documents whose user was told already that their form cannot be filled in (once each). */
const toldFormLocked = new Set<string>()

/** A press that moved further than this (CSS pixels) before its click was a drag, not a click. */
const CLICK_SLOP_PX = 4

/** How long the pointer has to rest before presentation mode hides it, in milliseconds. */
export const CURSOR_HIDE_MS = 2000

/**
 * True once the pointer has rested `ms` over the element while `active`;
 * moving it again shows it at once.
 */
function usePointerIdle(ref: React.RefObject<HTMLElement | null>, active: boolean, ms: number): boolean {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!active || !el) {
      setIdle(false)
      return
    }
    let timer = setTimeout(() => setIdle(true), ms)
    const onMove = (): void => {
      setIdle(false)
      clearTimeout(timer)
      timer = setTimeout(() => setIdle(true), ms)
    }
    el.addEventListener('pointermove', onMove)
    return () => {
      clearTimeout(timer)
      el.removeEventListener('pointermove', onMove)
    }
  }, [ref, active, ms])
  return idle
}

/** After the user scrolls, the view does not follow the sentence read aloud for this long (milliseconds). */
export const READING_FOLLOW_PAUSE_MS = 3000

/** Keys that scroll the view or turn its page. */
const MOVING_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '])

/**
 * The box on the scrolling content, in CSS pixels, of `rects` (page space)
 * on the page laid out at `rect`; null without rects.
 */
function boxOnScreen(
  rect: PageRect,
  rects: readonly (readonly [number, number, number, number])[],
  scale: number,
  rotation: Rotation
): { x0: number; y0: number; x1: number; y1: number } | null {
  const t = viewTransform(scale, rotation)
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const [x0, y0, x1, y1] of rects) {
    for (const [x, y] of [[x0, y0], [x1, y1]]) {
      const p = toView(t, rect, x, y)
      box.x0 = Math.min(box.x0, rect.x + p.x)
      box.y0 = Math.min(box.y0, rect.y + p.y)
      box.x1 = Math.max(box.x1, rect.x + p.x)
      box.y1 = Math.max(box.y1, rect.y + p.y)
    }
  }
  return box.x0 > box.x1 ? null : box
}

/** CSS pixels per line and per page for wheel events that are not in pixels. */
const WHEEL_LINE = 40
const WHEEL_PAGE = 800

/**
 * The screen's device pixel ratio, kept up to date when it changes (the
 * window moves to another monitor, or the Windows scaling is changed).
 */
export function useDevicePixelRatio(): number {
  const [ratio, setRatio] = useState(() => window.devicePixelRatio || 1)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    // This query stops matching when the ratio changes; the effect then
    // runs again with a query for the new ratio.
    const query = window.matchMedia(`(resolution: ${ratio}dppx)`)
    const onChange = (): void => setRatio(window.devicePixelRatio || 1)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [ratio])
  return ratio
}

/**
 * How a jump to a page scrolls: the setting (Settings.scrollBehavior), but
 * always 'instant' while Windows asks for fewer animations.
 */
export function useScrollBehavior(): 'instant' | 'smooth' {
  const setting = useSettings((state) => state.settings.scrollBehavior)
  return useReducedMotion() ? 'instant' : setting
}

function turnedWidth(size: { width: number; height: number }, rotation: Rotation): number {
  return rotation === 90 || rotation === 270 ? size.height : size.width
}

export function Viewer({
  tab,
  renders,
  onChange,
  onScale,
  search = null,
  presentation = false,
  fieldPages: loadFieldPages,
  active = true,
  reading = null
}: ViewerProps): React.JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState<Viewport | null>(null)
  const [scrollTop, setScrollTop] = useState(0)

  const tabId = tab.id
  const sizes = useMemo(() => tab.info?.pageSizes ?? [], [tab.info])
  const { rotation, viewMode, zoom } = tab
  const currentPage = Math.max(0, Math.min(tab.currentPage, sizes.length - 1))

  // Client size of the scrolling area. The scroll bar's gutter is always
  // reserved, so a scroll bar coming or going does not change it.
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const measure = (): void => {
      const next = { width: root.clientWidth, height: root.clientHeight }
      setViewport((old) => (old && old.width === next.width && old.height === next.height ? old : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  // The page the fit modes go by. Outside single mode it is the widest page,
  // so the scale does not jump while scrolling through pages of mixed sizes.
  const fitPage = useMemo(() => {
    if (viewMode === 'single') return sizes[currentPage]
    let widest = sizes[0]
    for (const size of sizes) {
      if (turnedWidth(size, rotation) > turnedWidth(widest, rotation)) widest = size
    }
    return widest
  }, [sizes, viewMode, rotation, currentPage])

  const scale = useMemo(() => {
    if (!viewport || !fitPage) return 1
    // resolveZoom takes the area including its scroll bar and sets the bar's
    // nominal width aside again; the measured width is the client width.
    const outer = { width: viewport.width + SCROLLBAR_WIDTH, height: viewport.height }
    return resolveZoom(zoom, fitPage, rotation, outer, viewMode)
  }, [zoom, fitPage, rotation, viewport, viewMode])

  // Only a scale resolved against the real viewport is worth reporting.
  useEffect(() => {
    if (viewport) onScale?.(scale)
  }, [scale, viewport, onScale])

  const layoutPage = viewMode === 'single' ? currentPage : 0
  const layout = useMemo<Layout | null>(
    () => (viewport ? computeLayout(sizes, viewMode, scale, rotation, viewport.width, layoutPage) : null),
    [sizes, viewMode, scale, rotation, viewport, layoutPage]
  )

  // A jump to a page animates only where the pages scroll past (not in the
  // single page mode, nor while presenting) and when the settings ask for it.
  const smooth = useScrollBehavior() === 'smooth' && viewMode !== 'single' && !presentation
  // The newest values for the event handlers and effects below.
  const live = useRef({ layout, scale, currentPage, onChange, smooth })
  live.current = { layout, scale, currentPage, onChange, smooth }
  /** The last scroll position seen, kept because a new layout can clamp the real one. */
  const lastScroll = useRef({ left: 0, top: 0 })
  /** The page the scroll position stands for, as last reported or scrolled to. */
  const shownPage = useRef<number | null>(null)
  /**
   * Set while a scroll made to show a requested page has not been seen by
   * onScroll yet: 'once' for one made at once (its one scroll event),
   * 'smooth' for one that animates (its scroll events, until it ends).
   */
  const jumping = useRef<false | 'once' | 'smooth'>(false)
  /** Where a smooth jump goes (scrollTop). */
  const jumpTarget = useRef(0)
  const pendingAnchor = useRef<PendingAnchor | null>(null)
  const previousLayout = useRef<Layout | null>(null)

  /**
   * Scrolls to `left`, `top`: at once, or animated (`animate`). True when
   * the scroll position changes.
   */
  const scrollTo = useCallback((left: number, top: number, animate = false): boolean => {
    const root = rootRef.current
    if (!root) return false
    if (animate) {
      const to = {
        left: Math.max(0, Math.min(left, root.scrollWidth - root.clientWidth)),
        top: Math.max(0, Math.min(top, root.scrollHeight - root.clientHeight))
      }
      if (Math.abs(to.left - root.scrollLeft) < 1 && Math.abs(to.top - root.scrollTop) < 1) return false
      jumpTarget.current = to.top
      root.scrollTo({ ...to, behavior: 'smooth' })
      return true
    }
    // A scroll at once stops an animated one: the scroll events that follow count as usual.
    if (jumping.current === 'smooth') jumping.current = false
    const before = root.scrollTop
    root.scrollLeft = left
    root.scrollTop = top
    lastScroll.current = { left: root.scrollLeft, top: root.scrollTop }
    setScrollTop(root.scrollTop)
    return root.scrollTop !== before
  }, [])

  /**
   * Scrolls to show a page that was asked for, animated when `animate` and
   * the settings say so. The scroll events that follow must not report
   * another page (the last page, for one, cannot reach the top of the
   * viewport).
   */
  const jumpTo = useCallback(
    (left: number, top: number, animate: boolean): void => {
      const animated = animate && live.current.smooth
      if (scrollTo(left, top, animated)) jumping.current = animated ? 'smooth' : 'once'
    },
    [scrollTo]
  )

  /** Scrolls so `page` starts at the top of the viewport (animated: see jumpTo). */
  const showPage = useCallback(
    (page: number, animate = false): void => {
      const target = live.current.layout?.rects.find((r) => r.index === page)
      if (!target) return
      shownPage.current = page
      jumpTo(rootRef.current?.scrollLeft ?? 0, target.y - PAGE_GAP, animate)
    },
    [jumpTo]
  )

  // A new layout (zoom, rotation, view mode, window size): keep what the user
  // was looking at in place. Runs before the browser paints the new layout.
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || !layout) return
    const before = previousLayout.current
    previousLayout.current = layout
    if (!before) {
      // First layout of this tab: back to where it was within its page, or
      // to the top of the page the tab says.
      const place = placeOfTab.get(tabId)
      const back =
        place?.page === live.current.currentPage && place.anchor.anchor
          ? scrollForAnchor(layout.rects, place.anchor.anchor, place.anchor.x, place.anchor.y)
          : null
      if (back) {
        shownPage.current = live.current.currentPage
        jumpTo(back.left, back.top, false)
      } else showPage(live.current.currentPage)
      return
    }
    const pending = pendingAnchor.current ?? {
      // No particular point: keep the top centre of the viewport.
      anchor: anchorAt(before.rects, lastScroll.current.left + root.clientWidth / 2, lastScroll.current.top),
      x: root.clientWidth / 2,
      y: 0
    }
    pendingAnchor.current = null
    const next = pending.anchor && scrollForAnchor(layout.rects, pending.anchor, pending.x, pending.y)
    if (next) scrollTo(next.left, next.top)
    else scrollTo(0, 0)
  }, [layout, scrollTo, showPage, jumpTo, tabId])

  // Going away (another tab shown): the place within the page is kept for when it comes back.
  useLayoutEffect(
    () => () => {
      const rects = live.current.layout?.rects
      const width = rootRef.current?.clientWidth ?? 0
      if (!rects) return
      const { left, top } = lastScroll.current
      placeOfTab.set(tabId, {
        page: live.current.currentPage,
        anchor: { anchor: anchorAt(rects, left + width / 2, top), x: width / 2, y: 0 }
      })
    },
    [tabId]
  )

  // When the user last scrolled or turned the page themselves: the view
  // then stays where they took it for a moment, also while reading aloud.
  const userMovedAt = useRef(-Infinity)
  /** The page the reading's follow asked for (single page mode): not a move of the user's. */
  const followAsked = useRef<number | null>(null)

  // The tab's page was changed from outside (go to page, outline, ...).
  useEffect(() => {
    if (!previousLayout.current || shownPage.current === currentPage) return
    if (followAsked.current === currentPage) followAsked.current = null
    else userMovedAt.current = performance.now()
    showPage(currentPage, true)
  }, [currentPage, layout, showPage])

  // Home and End: the first page starts below a margin, and the top of the
  // last page is not the end.
  useEffect(() => {
    const go = (edge: Edge): void => {
      const { layout: now, currentPage: page, onChange: change } = live.current
      const root = rootRef.current
      if (!root || !now || now.rects.length === 0) return
      const to = edge === 'start' ? 0 : now.rects[now.rects.length - 1].index
      userMovedAt.current = performance.now()
      shownPage.current = to
      jumpTo(root.scrollLeft, edge === 'start' ? 0 : root.scrollHeight, true)
      if (to !== page) change({ currentPage: to })
    }
    edgeOfTab.set(tabId, go)
    return () => {
      if (edgeOfTab.get(tabId) === go) edgeOfTab.delete(tabId)
    }
  }, [tabId, jumpTo])

  // A new current search match: scroll just enough to show it, and make its
  // page the current one. In single page mode its page may first have to
  // be laid out; the effect runs again with the new layout.
  const revealed = useRef<number | null>(null)
  useEffect(() => {
    // No search (the bar was closed): a later one may count its keys from the start again.
    if (!search) revealed.current = null
    const root = rootRef.current
    const match = search?.active
    if (!root || !layout || !search || !match || revealed.current === search.revealKey) return
    const rect = layout.rects.find((r) => r.index === match.page)
    if (!rect) {
      live.current.onChange({ currentPage: match.page })
      return
    }
    revealed.current = search.revealKey
    const box = boxOnScreen(rect, match.rects, scale, rotation)
    if (!box) return
    const next = revealScroll(
      { left: root.scrollLeft, top: root.scrollTop },
      { width: root.clientWidth, height: root.clientHeight },
      box
    )
    shownPage.current = match.page
    // The user went to a match: reading aloud does not take the view away at once.
    userMovedAt.current = performance.now()
    jumpTo(next.left, next.top, true)
    if (match.page !== live.current.currentPage) live.current.onChange({ currentPage: match.page })
  }, [search, layout, scale, rotation, jumpTo])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const moved = (): void => {
      userMovedAt.current = performance.now()
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null
      const typing = target?.isContentEditable || target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT'
      if (MOVING_KEYS.has(e.key) && !e.ctrlKey && !e.altKey && !typing) moved()
    }
    // A press on a scroll bar (beyond the client area); one on the pages selects or clicks.
    const onPointerDown = (e: PointerEvent): void => {
      const box = root.getBoundingClientRect()
      if (e.clientX - box.left - root.clientLeft >= root.clientWidth || e.clientY - box.top - root.clientTop >= root.clientHeight) moved()
    }
    root.addEventListener('wheel', moved, { passive: true })
    root.addEventListener('touchmove', moved, { passive: true })
    root.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      root.removeEventListener('wheel', moved)
      root.removeEventListener('touchmove', moved)
      root.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [])

  // A new sentence read aloud: scroll just enough to show it, and make its
  // page the current one; not while the user has just scrolled. In single
  // page mode its page may first have to be laid out; the effect runs again
  // with the new layout.
  const followed = useRef<number | null>(null)
  useEffect(() => {
    const root = rootRef.current
    if (!reading) followed.current = null
    if (!root || !layout || !reading || followed.current === reading.key) return
    if (performance.now() - userMovedAt.current < READING_FOLLOW_PAUSE_MS) {
      followed.current = reading.key
      return
    }
    const rect = layout.rects.find((r) => r.index === reading.page)
    if (!rect) {
      followAsked.current = reading.page
      live.current.onChange({ currentPage: reading.page })
      return
    }
    followed.current = reading.key
    const box = boxOnScreen(rect, reading.rects, scale, rotation)
    if (!box) return
    // Above the reading bar, which covers the bottom of the viewport.
    const next = followScroll(
      { left: root.scrollLeft, top: root.scrollTop },
      { width: root.clientWidth, height: root.clientHeight },
      box
    )
    shownPage.current = reading.page
    jumpTo(next.left, next.top, true)
    if (reading.page !== live.current.currentPage) live.current.onChange({ currentPage: reading.page })
  }, [reading, layout, scale, rotation, jumpTo])
  const readingMatches = useMemo<Match[]>(
    () => (reading ? [{ page: reading.page, start: 0, end: 0, rects: reading.rects }] : []),
    [reading]
  )

  /** Makes the page the scroll position stands for the current one. */
  const reportPage = (root: HTMLDivElement): void => {
    if (!layout) return
    const page = pageAtScroll(layout.rects, root.scrollTop, root.clientHeight)
    if (page !== shownPage.current) {
      shownPage.current = page
      if (page !== currentPage) onChange({ currentPage: page })
    }
  }

  const onScroll = (): void => {
    const root = rootRef.current
    if (!root || !layout) return
    lastScroll.current = { left: root.scrollLeft, top: root.scrollTop }
    setScrollTop(root.scrollTop)
    if (jumping.current === 'once') {
      jumping.current = false
      return
    }
    // The pages an animated jump passes are not the current one.
    if (jumping.current === 'smooth') return
    reportPage(root)
  }

  // An animated jump ended. Where it went, the page asked for stays the
  // current one; stopped short of that (the user scrolled meanwhile), the
  // page it shows is.
  const onScrollEnd = (): void => {
    const root = rootRef.current
    if (!root || jumping.current !== 'smooth') return
    jumping.current = false
    if (Math.abs(root.scrollTop - jumpTarget.current) >= 1) reportPage(root)
  }

  // Ctrl+wheel zooms around the cursor, one step per notch of a mouse wheel
  // (a touchpad's small deltas are collected first). React's wheel listeners
  // are passive, so the page zoom of the browser could not be prevented from one.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let wheel: WheelState = { delta: 0, time: -Infinity }
    const onWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey) return
      e.preventDefault()
      const { layout: current, scale: from, onChange: report } = live.current
      if (!current || e.deltaY === 0) return
      const unit = e.deltaMode === 1 ? WHEEL_LINE : e.deltaMode === 2 ? WHEEL_PAGE : 1
      const result = accumulateWheel(wheel, e.deltaY * unit, e.timeStamp)
      wheel = result.state
      if (result.dir === 0) return
      const to = zoomStep(from, result.dir)
      if (to === from) return
      const box = root.getBoundingClientRect()
      const x = e.clientX - box.left - root.clientLeft
      const y = e.clientY - box.top - root.clientTop
      pendingAnchor.current = { anchor: anchorAt(current.rects, root.scrollLeft + x, root.scrollTop + y), x, y }
      report({ zoom: { mode: 'percent', value: Math.round(to * 100) } })
    }
    root.addEventListener('wheel', onWheel, { passive: false })
    return () => root.removeEventListener('wheel', onWheel)
  }, [])

  /** An internal link was followed; the effect above scrolls to the page. */
  const goto = useCallback(
    (page: number): void => {
      if (Number.isInteger(page) && page >= 0 && page < sizes.length) live.current.onChange({ currentPage: page })
    },
    [sizes]
  )

  // A click in presentation mode goes to the next page, unless it followed a
  // link, ended a text selection or was a drag.
  const pressedAt = useRef<{ x: number; y: number } | null>(null)
  const onPointerDown = (e: React.PointerEvent): void => {
    pressedAt.current = { x: e.clientX, y: e.clientY }
  }
  const onClick = (e: React.MouseEvent): void => {
    if (!presentation || e.button !== 0) return
    const from = pressedAt.current
    pressedAt.current = null
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > CLICK_SLOP_PX) return
    if ((e.target as Element).closest('[data-link]')) return
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed) return
    const next = stepPage(currentPage, 1, sizes.length, 'single')
    if (next !== currentPage) onChange({ currentPage: next })
  }
  const pointerIdle = usePointerIdle(rootRef, presentation, CURSOR_HIDE_MS)

  const canCopy = tab.info?.permissions.copy !== false
  const canAnnotate = tab.info?.permissions.annotate === true
  const dpr = useDevicePixelRatio()
  const edits = useDocEditState(tab.id)
  const tool = useTools((s) => s.tool)
  const markupTool = canAnnotate && !presentation && isMarkupTool(tool) ? tool : null
  useMarkupFromSelection(rootRef, tab.id, markupTool)

  // A selection names an annotation of one epoch and one page layout of
  // this document: a save that moved the document on, a page op (the page
  // may be another one now), or the document leaving the screen, drops it.
  const docId = tab.id
  const hasSelection = useTools((s) => s.selection?.docId === docId)
  const announcement = useAnnouncement((s) => s.text)
  useSelectionReset(docId, edits.epoch, edits.allRev)

  // The pages with form fields; only they get a form layer. Found again
  // when the pages moved, went or came (a new allRev).
  const [fields, setFields] = useState<{ docId: string; pages: number[] }>({ docId, pages: NO_PAGES })
  useEffect(() => {
    if (!loadFieldPages) return
    let alive = true
    loadFieldPages(docId).then(
      (found) => {
        if (alive) setFields({ docId, pages: found })
      },
      (error: unknown) => console.error('The form fields could not be found:', error)
    )
    return () => {
      alive = false
    }
  }, [loadFieldPages, docId, edits.allRev])
  const fieldPages = fields.docId === docId ? fields.pages : NO_PAGES
  const fieldPageSet = useMemo(() => new Set(fieldPages), [fieldPages])
  const canFill = tab.info?.permissions.form === true
  const notify = useContext(EditContext)?.notify
  // Ctrl+A selects this viewer's pages; Ctrl+C then copies every page's text.
  useCopyAll(rootRef, { docId, pageCount: sizes.length, canCopy, layoutRev: edits.allRev, renders, notify })
  // A form the owner does not let be filled in: its fields are disabled, and the user is told why, once.
  useEffect(() => {
    if (presentation || canFill || fieldPages.length === 0 || !notify || toldFormLocked.has(docId)) return
    toldFormLocked.add(docId)
    notify('form.notPermitted')
  }, [presentation, canFill, fieldPages, notify, docId])

  // Tab past a page's last field (Shift+Tab before its first) goes on to the
  // next page with fields that has one to fill in. The focus stays where it
  // is until such a field takes it; when there is none, the view goes back.
  const [focusRequest, setFocusRequest] = useState<{
    page: number
    edge: 'first' | 'last'
    dir: 1 | -1
    from: number
  } | null>(null)
  const liveFields = useRef({ fieldPages, canFill, focusRequest })
  liveFields.current = { fieldPages, canFill, focusRequest }
  const goToPage = useCallback(
    (page: number): void => {
      showPage(page)
      if (page !== live.current.currentPage) live.current.onChange({ currentPage: page })
    },
    [showPage]
  )
  const onTabOut = useCallback(
    (page: number, dir: 1 | -1): boolean => {
      // No field of the document can take the focus.
      if (!liveFields.current.canFill) return false
      const next = nextFieldPage(liveFields.current.fieldPages, page, dir)
      if (next === null) return false
      setFocusRequest({ page: next, edge: dir === 1 ? 'first' : 'last', dir, from: page })
      goToPage(next)
      return true
    },
    [goToPage]
  )
  const onFieldFocused = useCallback(
    (found: boolean): void => {
      const request = liveFields.current.focusRequest
      if (found || !request) {
        setFocusRequest(null)
        return
      }
      // That page has no field to fill in (all read-only): on to the next one.
      const next = nextFieldPage(liveFields.current.fieldPages, request.page, request.dir)
      if (next === null) {
        setFocusRequest(null)
        goToPage(request.from)
        return
      }
      setFocusRequest({ ...request, page: next })
      goToPage(next)
    },
    [goToPage]
  )
  const formsInteractive = !canAnnotate || tool === 'select'
  const selectionPages = useSelectionPages(rootRef)
  // A press selects the text nearest to it, except where a tool draws.
  useTextSelect(rootRef, markupTool !== null || (canCopy && (presentation || formsInteractive)))

  let pages: React.JSX.Element[] = []
  if (layout && viewport) {
    const [first, last] = visibleRange(layout.rects, scrollTop, viewport.height, OVERSCAN)
    // The pages really in view; their renders go before the overscan's.
    const [firstInView, lastInView] = visibleRange(layout.rects, scrollTop, viewport.height, 0)
    // The pages that hold an end of the text selection stay too (at most
    // two more), so the selection is not lost when they scroll away. A copy
    // of a selection over several pages takes their text from the engine
    // (useCopyAll), so the pages between need not stay.
    const shown: number[] = []
    for (let k = first; k <= last; k++) shown.push(k)
    for (const page of selectionPages) {
      const k = layout.rects.findIndex((rect) => rect.index === page)
      if (k >= 0 && (k < first || k > last)) shown.push(k)
    }
    shown.sort((a, b) => a - b)
    pages = shown.map((k) => {
      const rect = layout.rects[k]
      const i = k - first
      const rev = pageRev(edits, rect.index)
      return (
        <PageView
          key={rect.index}
          docId={tab.id}
          rect={rect}
          scale={scale}
          renderScale={renderScale(sizes[rect.index], scale, dpr)}
          rotation={rotation}
          rev={rev}
          version={`${edits.epoch}:${rev}`}
          layoutRev={edits.allRev}
          visible={first + i >= firstInView && first + i <= lastInView}
          // A markup tool selects text also where copying is not permitted
          // (CopyBlockedNotice still stops every copy from these pages).
          selectable={canCopy || markupTool !== null}
          marking={markupTool !== null}
          renders={renders}
          onGoto={goto}
          matches={search?.byPage.get(rect.index)}
          activeMatch={search?.active?.page === rect.index ? search.active : null}
          speech={reading?.page === rect.index ? readingMatches : undefined}
          annotations={presentation ? undefined : { canAnnotate, size: sizes[rect.index] }}
          forms={
            presentation || !fieldPageSet.has(rect.index)
              ? undefined
              : {
                  canFill,
                  interactive: formsInteractive,
                  focusEdge: focusRequest?.page === rect.index ? focusRequest.edge : null,
                  onFocused: onFieldFocused,
                  onTabOut
                }
          }
        />
      )
    })
  }

  return (
    <>
      <div
        ref={rootRef}
        {...{ [VIEWER_DOC_ATTR]: tab.id }}
        data-current-page={currentPage}
        data-view-mode={viewMode}
        data-presentation={presentation ? '' : undefined}
        // Hides the pointer over the pages, links and text too (app.css).
        data-pointer-idle={pointerIdle ? '' : undefined}
        onScroll={onScroll}
        onScrollEnd={onScrollEnd}
        onPointerDown={onPointerDown}
        onClick={onClick}
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'auto',
          // No room kept for a scroll bar under a presented page.
          scrollbarGutter: presentation ? 'auto' : 'stable'
        }}
      >
        {layout && (
          <div
            {...{ [PAGE_STACK_ATTR]: '' }}
            style={{
              position: 'relative',
              width: layout.totalWidth,
              height: layout.totalHeight,
              // A presented page sits in the middle of the screen.
              marginTop: presentation && viewport ? Math.max(0, (viewport.height - layout.totalHeight) / 2) : undefined
            }}
          >
            {pages}
          </div>
        )}
      </div>
      {!canCopy && <CopyBlockedNotice root={rootRef} />}
      {/* Tells a screen reader the page it came to, once it settles. */}
      <PageStatus page={currentPage} total={sizes.length} active={active} />
      {/* Tells a screen reader what was selected (and when it cannot be changed). */}
      <div aria-live="polite" className="sr-only" data-annot-status="">
        {active && hasSelection ? announcement : ''}
      </div>
    </>
  )
}
