// The annotation layer of one page: selecting an annotation with a click,
// and moving, resizing, recolouring and deleting the selected one, and
// changing its comment (CommentUi.tsx). Every annotation the page has
// counts, also those another program (Adobe, say) made. The annotations
// themselves are drawn on the canvas by the engine; this layer draws only
// the selection frame, its handles, its bar and the comment box. With the
// note or the text box tool it places a new note or text box, with the
// signature or image tool the image waiting to be placed (StampTool.tsx).
//
// A page loads its annotations once the pointer has rested on it a moment
// (or pressed on it, or one of them is selected), so scrolling through a
// document costs the engine nothing more. A drag only moves the frame; the
// edit is sent when it ends, and the frame stays where it was dropped until
// the page's new annotations arrive (or snaps back when the edit was
// refused). Meanwhile no new drag starts: it would start from geometry the
// edit is about to change (see preview.ts).
//
// The selection outlives scrolling and layout changes (zoom, rotation),
// but the keys act on it only while its page is in view, so they never
// change what the user cannot see.
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { flushSync } from 'react-dom'
import { create } from 'zustand'
import type { AnnotInfo, Box, EditOp, PageSize, Point, Rotation } from '../engine/types'
import { PX_PER_POINT } from '../viewer/layout'
import { fromView, toView, viewTransform } from '../viewer/textGeometry'
import { annotCaps, lockReason, type AnnotCaps } from './caps'
import { CommentBox, InPlaceTextEditor, popoverAnchor, useCommentUi, useFreeTextDoubleClick } from './CommentUi'
import { DrawTool, isDrawTool, type DrawnSignal } from './DrawTool'
import { EditContext, useDocEditState, type EditContextValue } from './EditContext'
import { FreeTextTool, HeldText, useHeldText } from './FreeTextEditor'
import {
  HANDLES,
  clampBox,
  clampMove,
  clampPoint,
  fitOnPage,
  handlePoint,
  hitTest,
  resizeBox,
  screenToPage,
  viewBox,
  type Handle
} from './geometry'
import { afterSave, changed, editsInFlight, nextToken, report, setOpenGesture, track } from './gestures'
import { NoteTool } from './NotePopover'
import {
  NO_NUDGE,
  afterEdit,
  afterList,
  canBegin,
  nudgeOffset,
  previewBounds,
  shiftBox,
  visiblePreview,
  type NudgeState,
  type Preview,
  type Shown
} from './preview'
import { SelectionBar } from './SelectionBar'
import { StampTool } from './StampTool'
import { keepThroughSave, useTools } from './toolState'

/** A press that moved further than this (CSS pixels) was a drag, not a click. */
const CLICK_SLOP_PX = 4
/** How near (CSS pixels, about) a click must come to a thin annotation to hit it. */
const HIT_PX = 3
/** Room between an annotation and its selection frame, in CSS pixels. */
const FRAME_PAD_PX = 3
/** Size of a resize handle, in CSS pixels. */
const HANDLE_PX = 8
/** How long the pointer must rest on a page before its annotations are loaded (not while scrolling past). */
const DWELL_MS = 150
/** A failed load of a page's annotations is tried once more after this long. */
const RETRY_MS = 500
/**
 * Arrow-key moves are sent when the key is released; this long after the
 * last press they are sent anyway (the key-up was lost, say). Longer than
 * the keyboard's delay before a held key repeats.
 */
const NUDGE_IDLE_MS = 700

// ---------------------------------------------------------------------------
// What the layers share: the selection on screen, the arrow-key moves and
// what the screen reader is told (edits on their way and open gestures are
// in gestures.ts).

/** The selected annotation as its layer shows it; set only while its page is in view. */
interface OnScreen {
  ctx: EditContextValue
  docId: string
  page: number
  annot: AnnotInfo
  /** The version of the page's annotations `annot` comes from. */
  version: string
  caps: AnnotCaps
  size: PageSize
}

let onScreen: OnScreen | null = null

/** The selected annotation of the document, when its page shows it. */
function shownSelection(docId: string): OnScreen | null {
  const sel = useTools.getState().selection
  const s = onScreen
  if (!s || !sel || s.docId !== docId || sel.docId !== docId || s.page !== sel.page || s.annot.id !== sel.id) return null
  return s
}

const useNudge = create<NudgeState>()(() => NO_NUDGE)
let nudgeTimer: ReturnType<typeof setTimeout> | undefined
let nudgeCtx: EditContextValue | null = null

/** What the screen reader is told about the selection (Viewer shows it in a polite live region). */
export const useAnnouncement = create<{ text: string }>()(() => ({ text: '' }))

// Arrow-key moves being collected are an open edit of their document: a
// save or a close sends them first (commitGestures).
useNudge.subscribe((s) => setOpenGesture(commitNudge, s.pending?.docId ?? null))

/**
 * Sends the arrow-key moves collected so far as one edit (one undo step).
 * The window calls it when an arrow key is released, a save calls it first.
 */
export function commitNudge(): void {
  clearTimeout(nudgeTimer)
  const { pending } = useNudge.getState()
  const ctx = nudgeCtx
  if (!pending) return
  if (!ctx || (pending.dx === 0 && pending.dy === 0)) {
    useNudge.setState({ pending: null })
    return
  }
  const token = nextToken()
  const s = onScreen
  const version = s && s.docId === pending.docId && s.annot.id === pending.id ? s.version : ''
  const { docId, page, id, dx, dy } = pending
  useNudge.setState({ pending: null, held: { ...pending, version, token } })
  void track(docId, ctx.model.edit(docId, { type: 'move', page, id, dx, dy, at: Date.now() })).then((outcome) => {
    if (!changed(outcome) && useNudge.getState().held?.token === token) useNudge.setState({ held: null })
    report(ctx, outcome)
  })
}

/**
 * Deletes the selected annotation of the document (the Delete key). False
 * when nothing of the document is selected on screen, or it cannot be
 * deleted (locked, or annotating is not permitted): the key is left alone
 * then. While the document is being saved the key is used up and nothing
 * happens.
 */
export function deleteSelected(docId: string): boolean {
  const s = shownSelection(docId)
  if (!s || !s.caps.remove) return false
  if (s.ctx.model.store.getState().docs[docId]?.saving) return true
  commitNudge()
  const sel = useTools.getState().selection
  const { ctx, page, annot } = s
  void track(docId, ctx.model.edit(docId, { type: 'delete', targets: [{ page, id: annot.id }] })).then((outcome) => {
    if (outcome.ok && useTools.getState().selection === sel) useTools.getState().select(null)
    report(ctx, outcome)
  })
  return true
}

/**
 * Moves the selected annotation of the document by (dx, dy) points in the
 * screen's directions (the arrow keys), turned by the view rotation and
 * kept on the page. The presses of a held key are collected and sent as one
 * move by `commitNudge`. False when nothing of the document is selected on
 * screen, or it cannot be moved: the arrow then pages or scrolls as usual.
 */
export function nudgeSelected(docId: string, rotation: Rotation, dx: number, dy: number): boolean {
  const s = shownSelection(docId)
  if (!s || !s.caps.move) return false
  if (s.ctx.model.store.getState().docs[docId]?.saving) return true
  const target = { docId, page: s.page, id: s.annot.id }
  let state = useNudge.getState()
  if (state.pending && (state.pending.docId !== docId || state.pending.id !== target.id)) {
    commitNudge()
    state = useNudge.getState()
  }
  nudgeCtx = s.ctx
  // At 1/PX_PER_POINT one CSS pixel is one point.
  const [px, py] = screenToPage(1 / PX_PER_POINT, rotation, dx, dy)
  // What is shown already: a move on its way, and the presses collected so far.
  const [sx, sy] = nudgeOffset(state, target, s.version)
  const [hx, hy] = nudgeOffset({ held: state.held, pending: null }, target, s.version)
  const [mx, my] = clampMove(s.annot.bounds, sx + px, sy + py, s.size)
  useNudge.setState({ pending: { ...target, dx: mx - hx, dy: my - hy } })
  clearTimeout(nudgeTimer)
  nudgeTimer = setTimeout(commitNudge, NUDGE_IDLE_MS)
  return true
}

// ---------------------------------------------------------------------------
// The layer.

/** The epoch of a page version ("epoch:rev"). */
const epochOf = (version: string): number => Number(version.split(':')[0])

/** What is being dragged: the annotation itself, a resize handle, or an end (0, 1) of a line. */
type Grip = 'body' | Handle | 0 | 1

interface Gesture {
  grip: Grip
  annot: AnnotInfo
  /** Where the press was, in client pixels. */
  x: number
  y: number
  pointerId: number
  el: Element
  preview: Preview | null
}

/** The box a resize changes: the annotation's own /Rect where it has one. */
const resizable = (a: AnnotInfo): Box => a.rect ?? a.bounds

/** The resize cursor of a handle at (x, y) of a frame centred on (cx, cy), all on screen. */
function handleCursor(x: number, y: number, cx: number, cy: number): string {
  const dx = Math.sign(Math.round(x - cx))
  const dy = Math.sign(Math.round(y - cy))
  if (dx !== 0 && dy !== 0) return dx === dy ? 'nwse-resize' : 'nesw-resize'
  return dx !== 0 ? 'ew-resize' : 'ns-resize'
}

export interface AnnotationLayerProps {
  docId: string
  page: number
  /** The page's version ("epoch:rev"), which its annotations are loaded by. */
  version: string
  /** The zoom of the page; 1 is 100%. */
  scale: number
  rotation: Rotation
  /** The page's size in PDF points (page space). */
  size: PageSize
  /** The page's box on screen, in CSS pixels. */
  box: { width: number; height: number }
  /** The page's root element: clicks and pointer moves over the whole page are watched there. */
  rootRef: React.RefObject<HTMLDivElement | null>
  /** The document's owner permits annotating. */
  canAnnotate: boolean
  /** True while the page is in the viewport; the keys act on its selection only then. */
  visible: boolean
  /** True while the page is in the viewport (asked when its loads are scheduled). */
  urgent(): boolean
  /** What the page's canvas shows (the drawing tools hold what they drew until it shows their edit). */
  drawn?: DrawnSignal
}

export function AnnotationLayer({
  docId,
  page,
  version,
  scale,
  rotation,
  size,
  box,
  rootRef,
  canAnnotate,
  visible,
  urgent,
  drawn
}: AnnotationLayerProps): React.JSX.Element | null {
  const { t } = useTranslation()
  const ctx = useContext(EditContext)
  const edit = useDocEditState(docId)
  const tool = useTools((s) => s.tool)
  const pendingImage = useTools((s) => s.pendingImage)
  const selectedId = useTools((s) =>
    s.selection && s.selection.docId === docId && s.selection.page === page ? s.selection.id : null
  )
  const nudge = useNudge()
  // The pointer rested on the page: its annotations are worth loading.
  const [wanted, setWanted] = useState(false)
  const [list, setList] = useState<{ version: string; annots: AnnotInfo[] } | null>(null)
  // A load that failed (and was retried) asks again when this goes up.
  const [attempt, setAttempt] = useState(0)
  const [shown, setShown] = useState<Shown | null>(null)
  const drawing = canAnnotate && isDrawTool(tool) ? tool : null
  const need = wanted || selectedId !== null
  const fresh = list !== null && list.version === version

  // The newest values for the listeners and callbacks below.
  const live = useRef({ list, version, tool, scale, rotation, size, fresh, urgent, canAnnotate })
  live.current = { list, version, tool, scale, rotation, size, fresh, urgent, canAnnotate }
  /**
   * Takes over the page's annotations of `version`. After a save they may
   * have other ids: the selected one, whose text is open for typing (any
   * other selection is dropped, see useSelectionReset), is found again and
   * what is open for it stays open, all in one render.
   */
  const carry = useRef<(from: string, to: string) => void>(() => {})
  const take = useCallback(
    (nextVersion: string, annots: AnnotInfo[]): void => {
      const { list: old } = live.current
      const { selection, select } = useTools.getState()
      const mine = selection?.docId === docId && selection.page === page ? selection : null
      if (!mine || !old || epochOf(old.version) === epochOf(nextVersion)) {
        setList({ version: nextVersion, annots })
        return
      }
      const was = old.annots.find((a) => a.id === mine.id)
      const now = was && afterSave(annots, was, old.annots)
      flushSync(() => {
        setList({ version: nextVersion, annots })
        if (now) carry.current(mine.id, now.id)
        if (now?.id !== mine.id) select(now ? { docId, page, id: now.id } : null)
      })
    },
    [docId, page]
  )
  /** Aborted when the layer goes: loads it started are cancelled then. */
  const lifetime = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!ctx || !need) return
    const controller = new AbortController()
    let retry: ReturnType<typeof setTimeout> | undefined
    ctx.renders.annots(docId, page, version, controller.signal, () => live.current.urgent()).then(
      (annots) => {
        if (!controller.signal.aborted) take(version, annots)
      },
      (error: unknown) => {
        if (controller.signal.aborted || (error as { name?: unknown } | null)?.name === 'AbortError') return
        console.error(`The annotations of page ${page + 1} could not be loaded:`, error)
        // Once more a little later; after that, the next click loads them.
        if (attempt === 0) retry = setTimeout(() => setAttempt(1), RETRY_MS)
      }
    )
    return () => {
      clearTimeout(retry)
      controller.abort()
    }
  }, [ctx, need, docId, page, version, attempt, take])

  /**
   * The page's annotations of its current version, loaded now if need be
   * (and kept, so a failed load of the effect above does not leave the layer
   * without them); null when that failed or the layer went.
   */
  const current = useCallback(async (): Promise<AnnotInfo[] | null> => {
    const { list: loaded, version: wantedVersion, fresh: ready } = live.current
    if (ready && loaded) return loaded.annots
    const signal = lifetime.current?.signal
    if (!ctx || !signal || signal.aborted) return null
    try {
      const annots = await ctx.renders.annots(docId, page, wantedVersion, signal, () => true)
      if (live.current.version === wantedVersion) take(wantedVersion, annots)
      return annots
    } catch {
      return null
    }
  }, [ctx, docId, page, take])

  /** The page point under a client point. */
  const pointAt = useCallback(
    (clientX: number, clientY: number): Point | null => {
      const root = rootRef.current
      if (!root) return null
      const r = root.getBoundingClientRect()
      const { scale: s, rotation: rot } = live.current
      const p = fromView(viewTransform(s, rot), r, clientX - r.left, clientY - r.top)
      return [p.x, p.y]
    },
    [rootRef]
  )

  /** The annotation under a client point, in the page's current version; null when there is none or the page changed meanwhile. */
  const hitAt = useCallback(
    async (clientX: number, clientY: number): Promise<AnnotInfo | null> => {
      const point = pointAt(clientX, clientY)
      const clickedVersion = live.current.version
      if (!point) return null
      const annots = await current()
      if (!annots || live.current.version !== clickedVersion) return null
      const id = hitTest(annots, point, HIT_PX / live.current.scale)
      return annots.find((a) => a.id === id) ?? null
    },
    [pointAt, current]
  )
  /** Whether a double click may edit free text in place, asked when it happens. */
  const textEditAllowed = useCallback(
    () => ({
      selecting: live.current.tool === 'select',
      editText: (a: AnnotInfo) => annotCaps(a, live.current.canAnnotate).editText
    }),
    []
  )

  // Clicks and pointer moves anywhere on the page. A click selects what is
  // under it, unless it was a drag, followed a link, ended a text selection
  // or landed on the frame or the bar; a click on empty space drops the
  // document's selection.
  useEffect(() => {
    const root = rootRef.current
    if (!root || !ctx) return
    let pressed: { x: number; y: number } | null = null
    let frame = 0
    let dwell: ReturnType<typeof setTimeout> | undefined
    let last: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent): void => {
      pressed = { x: e.clientX, y: e.clientY }
      setWanted(true)
    }
    const onClick = (e: MouseEvent): void => {
      const from = pressed
      pressed = null
      if (e.button !== 0 || live.current.tool !== 'select') return
      if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > CLICK_SLOP_PX) return
      if ((e.target as Element | null)?.closest?.('[data-annot-ui],[data-link]')) return
      const textSelection = window.getSelection()
      if (textSelection && !textSelection.isCollapsed) return
      const point = pointAt(e.clientX, e.clientY)
      const clickedVersion = live.current.version
      if (!point) return
      void current().then((annots) => {
        if (!annots || live.current.version !== clickedVersion) return
        const id = hitTest(annots, point, HIT_PX / live.current.scale)
        const { select, selection } = useTools.getState()
        if (id !== null) select({ docId, page, id })
        else if (selection?.docId === docId) select(null)
      })
    }
    const onMove = (e: PointerEvent): void => {
      if (e.buttons !== 0) return
      // A pointer that rests a moment on the page, not one the page scrolled under.
      clearTimeout(dwell)
      dwell = setTimeout(() => setWanted(true), DWELL_MS)
      last = { x: e.clientX, y: e.clientY }
      // At most one hit test per frame, for the pointer over an annotation.
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const { tool: activeTool, fresh: ready, list: loaded, scale: s } = live.current
        const point = last && pointAt(last.x, last.y)
        const over = activeTool === 'select' && ready && loaded !== null && point !== null
        root.toggleAttribute('data-annot-hover', over && hitTest(loaded.annots, point, HIT_PX / s) !== null)
      })
    }
    const onLeave = (): void => {
      clearTimeout(dwell)
      last = null
      root.removeAttribute('data-annot-hover')
    }
    root.addEventListener('pointerdown', onDown)
    root.addEventListener('click', onClick)
    root.addEventListener('pointermove', onMove)
    root.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(dwell)
      root.removeEventListener('pointerdown', onDown)
      root.removeEventListener('click', onClick)
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerleave', onLeave)
      root.removeAttribute('data-annot-hover')
    }
  }, [rootRef, ctx, docId, page, pointAt, current])

  const selected = selectedId !== null && list ? list.annots.find((a) => a.id === selectedId) : undefined
  const caps = selected ? annotCaps(selected, canAnnotate) : null

  // After a save the ids here are the old ones until the page's annotations are loaded again.
  const idsHold = list !== null && epochOf(list.version) === edit.epoch
  const { popover, setPopover, editing, setEditing, carry: carryUi } = useCommentUi(selectedId, selected?.kind)
  carry.current = carryUi
  const typing = selectedId !== null && (popover?.id === selectedId || editing?.id === selectedId)
  useLayoutEffect(() => {
    if (!typing || selectedId === null) return
    return keepThroughSave({ docId, page, id: selectedId })
  }, [typing, docId, page, selectedId])
  // The page goes before the selection was found again: its id may be another one's.
  const idsHeld = useRef(idsHold)
  idsHeld.current = idsHold
  useEffect(
    () => () => {
      const { selection, select } = useTools.getState()
      if (!idsHeld.current && selection?.docId === docId && selection.page === page) select(null)
    },
    [docId, page]
  )
  useFreeTextDoubleClick(rootRef, ctx, docId, page, hitAt, textEditAllowed, setEditing)
  const { held: heldText, hold: holdText } = useHeldText(ctx, docId, page, drawn)

  // The selected annotation is gone from the page (deleted, or undone).
  useEffect(() => {
    if (!fresh || selectedId === null || !list || list.annots.some((a) => a.id === selectedId)) return
    const { selection, select } = useTools.getState()
    if (selection?.docId === docId && selection.page === page && selection.id === selectedId) select(null)
  }, [fresh, list, selectedId, docId, page])

  // What the keys act on (only while the page is in view), and what the
  // screen reader is told. Before the frame is painted, so a key pressed
  // as soon as the selection shows acts on it.
  useLayoutEffect(() => {
    if (!ctx || !selected || !caps || !visible || !idsHold) return
    const entry: OnScreen = { ctx, docId, page, annot: selected, version: list?.version ?? '', caps, size }
    onScreen = entry
    return () => {
      if (onScreen === entry) onScreen = null
    }
  })
  const label = selected ? t('annot.selected', { kind: t(`annot.kind.${selected.kind}`) }) : ''
  const reason = selected ? lockReason(selected, canAnnotate) : null
  const lockText = reason ? t(reason) : ''
  useEffect(() => {
    if (label) useAnnouncement.setState({ text: lockText ? `${label}. ${lockText}` : label })
  }, [selectedId, label, lockText])

  // A dropped frame, or arrow-key moves sent, wait for the page's new annotations, then give way to them.
  useEffect(() => {
    setShown((s) => afterList(s, list?.version))
    const { held } = useNudge.getState()
    if (held && held.docId === docId && held.page === page && list && held.version !== list.version) {
      useNudge.setState({ held: null })
    }
  }, [list, docId, page])

  // ---- Dragging.
  const gesture = useRef<Gesture | null>(null)
  const endRef = useRef<(commit: boolean) => void>(() => {})
  const [commitOpen] = useState(() => () => endRef.current(true))

  const send = useCallback(
    async (op: EditOp, preview: Preview, heldVersion: string): Promise<void> => {
      if (!ctx) return
      const token = nextToken()
      setShown({ preview, held: heldVersion, token })
      const outcome = await track(docId, ctx.model.edit(docId, op))
      // Refused (a save made it stale, say): the frame snaps back, unless a newer one is shown by then.
      setShown((s) => afterEdit(s, token, { ok: outcome.ok, changed: changed(outcome) }))
      report(ctx, outcome)
    },
    [ctx, docId]
  )

  endRef.current = (commit: boolean): void => {
    const g = gesture.current
    if (!g) return
    gesture.current = null
    setOpenGesture(commitOpen, null)
    try {
      if (g.el.hasPointerCapture(g.pointerId)) g.el.releasePointerCapture(g.pointerId)
    } catch {
      // The element is gone already.
    }
    const loaded = live.current.list
    if (!commit || !g.preview || !loaded) {
      setShown(null)
      return
    }
    const { preview, annot } = g
    const at = Date.now()
    const op: EditOp =
      preview.kind === 'move'
        ? { type: 'move', page, id: annot.id, dx: preview.dx, dy: preview.dy, at }
        : preview.kind === 'resize'
          ? { type: 'resize', page, id: annot.id, rect: preview.rect, at }
          : { type: 'update', page, id: annot.id, patch: { line: preview.line }, at }
    void send(op, preview, loaded.version)
  }

  // A gesture never outlives the layer, its selection, its tool, nor the
  // version of the page it started on (an undo meanwhile, say).
  useEffect(() => () => endRef.current(false), [])
  useEffect(() => endRef.current(false), [version, selectedId, tool])

  const begin = (e: React.PointerEvent, grip: Grip): void => {
    if (e.button !== 0 || !selected || !caps) return
    // Arrow-key moves of this document still being collected, or sent and still shown, count as an edit on its way.
    const { pending, held } = useNudge.getState()
    const nudging = pending?.docId === docId || (held?.docId === docId && held.page === page && held.version === list?.version)
    const allowed =
      !nudging &&
      canBegin({
        fresh,
        saving: edit.saving,
        dragging: gesture.current !== null,
        shown,
        inFlight: editsInFlight(docId)
      })
    if (!allowed || !(grip === 'body' || typeof grip === 'number' ? caps.move : caps.resize)) return
    // No text selection and no focus change from this press.
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = { grip, annot: selected, x: e.clientX, y: e.clientY, pointerId: e.pointerId, el: e.currentTarget, preview: null }
    setOpenGesture(commitOpen, docId)
  }

  const drag = (e: React.PointerEvent): void => {
    const g = gesture.current
    if (!g || e.pointerId !== g.pointerId) return
    if (!g.preview && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= CLICK_SLOP_PX) return
    const { scale: s, rotation: rot, size: pageSize } = live.current
    let preview: Preview | null = null
    if (g.grip === 'body') {
      const [dx, dy] = screenToPage(s, rot, e.clientX - g.x, e.clientY - g.y)
      const [mx, my] = clampMove(g.annot.bounds, dx, dy, pageSize)
      preview = { kind: 'move', dx: mx, dy: my }
    } else {
      const raw = pointAt(e.clientX, e.clientY)
      if (!raw) return
      const p = clampPoint(raw, pageSize)
      if (typeof g.grip === 'number') {
        const line = g.annot.line
        if (!line) return
        const next: [Point, Point] = [line[0], line[1]]
        next[g.grip] = p
        preview = { kind: 'line', line: next }
      } else {
        // A stamp is a picture: it keeps its proportions; anything else does with Shift.
        const keep = e.shiftKey || g.annot.kind === 'stamp'
        const from = resizable(g.annot)
        const rect = resizeBox(from, g.grip, p, keep)
        preview = { kind: 'resize', rect: keep ? fitOnPage(rect, g.grip, from, pageSize) : rect }
      }
    }
    g.preview = preview
    setShown({ preview, held: null, token: 0 })
  }

  if (ctx && drawing && drawn) {
    return (
      <DrawTool
        key={drawing}
        tool={drawing}
        ctx={ctx}
        docId={docId}
        page={page}
        scale={scale}
        rotation={rotation}
        size={size}
        box={box}
        annots={fresh && list ? list.annots : null}
        load={current}
        drawn={drawn}
      />
    )
  }
  if (ctx && canAnnotate && tool === 'note') {
    return <NoteTool ctx={ctx} docId={docId} page={page} scale={scale} rotation={rotation} size={size} box={box} />
  }
  if (ctx && canAnnotate && tool === 'freetext') {
    return (
      <FreeTextTool ctx={ctx} docId={docId} page={page} scale={scale} rotation={rotation} size={size} box={box} drawn={drawn} />
    )
  }
  if (ctx && canAnnotate && (tool === 'signature' || tool === 'image') && pendingImage) {
    return (
      <StampTool
        ctx={ctx}
        docId={docId}
        page={page}
        scale={scale}
        rotation={rotation}
        size={size}
        box={box}
        image={pendingImage}
        kind={tool}
      />
    )
  }
  const heldShown = heldText.length > 0 && <HeldText items={heldText} scale={scale} rotation={rotation} />
  if (!ctx || !selected || !caps || tool !== 'select') return heldShown ? <div className="annot-layer">{heldShown}</div> : null

  const busy = edit.saving || !idsHold
  const t0 = viewTransform(scale, rotation)
  // A dropped preview never shows on top of the annotations its edit brought;
  // arrow-key moves show while no drag does.
  let preview = visiblePreview(shown, list?.version)
  if (!preview) {
    const [dx, dy] = nudgeOffset(nudge, { docId, page, id: selected.id }, list?.version)
    if (dx !== 0 || dy !== 0) preview = { kind: 'move', dx, dy }
  }
  const bounds = previewBounds(selected, preview)
  const v = viewBox(t0, box, clampBox(bounds, size))
  const frame = {
    left: v.left - FRAME_PAD_PX,
    top: v.top - FRAME_PAD_PX,
    width: v.width + 2 * FRAME_PAD_PX,
    height: v.height + 2 * FRAME_PAD_PX
  }
  const movable = caps.move && !busy
  const cx = v.left + v.width / 2
  const cy = v.top + v.height / 2

  /** A handle on the screen point of page point `p`, kept on the page. */
  const handleAt = (key: string, p: Point, cursor: string | null, grip: Grip): React.JSX.Element => {
    const at = toView(t0, box, p[0], p[1])
    const x = Math.max(0, Math.min(box.width, at.x))
    const y = Math.max(0, Math.min(box.height, at.y))
    return (
      <div
        key={key}
        data-annot-ui=""
        data-handle={key}
        className="annot-handle"
        style={{
          left: x - HANDLE_PX / 2,
          top: y - HANDLE_PX / 2,
          width: HANDLE_PX,
          height: HANDLE_PX,
          cursor: cursor ?? handleCursor(x, y, cx, cy)
        }}
        onPointerDown={(e) => begin(e, grip)}
      />
    )
  }

  const handles: React.JSX.Element[] = []
  if (movable && caps.resize) {
    const target = preview?.kind === 'resize' ? preview.rect : resizable(selected)
    const placed = preview?.kind === 'move' ? shiftBox(target, preview.dx, preview.dy) : target
    for (const h of HANDLES) handles.push(handleAt(h, handlePoint(placed, h), null, h))
  } else if (movable && selected.kind === 'line' && selected.line) {
    const line =
      preview?.kind === 'line'
        ? preview.line
        : preview?.kind === 'move'
          ? selected.line.map(([x, y]): Point => [x + preview.dx, y + preview.dy])
          : selected.line
    handles.push(handleAt('start', line[0], 'crosshair', 0), handleAt('end', line[1], 'crosshair', 1))
  }

  if (editing?.id === selected.id && selected.kind === 'freetext') {
    return (
      <div data-annot-layer="" className="annot-layer">
        {heldShown}
        <InPlaceTextEditor
          key={editing.key}
          ctx={ctx}
          docId={docId}
          page={page}
          annot={selected}
          epoch={epochOf(list?.version ?? '')}
          annots={list?.annots}
          scale={scale}
          rotation={rotation}
          hold={holdText}
          onDone={() => setEditing(null)}
        />
      </div>
    )
  }

  // The comment box beside the frame, on the side of it that has room.
  const popoverAt = popover?.id === selected.id ? popoverAnchor(frame, box) : null
  const openComment = (): void => {
    if (selected.kind === 'freetext') {
      if (caps.editText && !busy) setEditing(selected.id)
    } else setPopover({ id: selected.id, focus: true })
  }

  const recolor = (color: [number, number, number]): void => {
    if (busy) return
    void track(docId, ctx.model.edit(docId, { type: 'update', page, id: selected.id, patch: { color }, at: Date.now() })).then(
      (outcome) => report(ctx, outcome)
    )
  }

  return (
    <div
      data-annot-layer=""
      className="annot-layer"
      onPointerMove={drag}
      onPointerUp={() => endRef.current(true)}
      onPointerCancel={() => endRef.current(false)}
      onLostPointerCapture={() => endRef.current(false)}
    >
      <div
        data-annot-ui=""
        data-annot-selection={selected.id}
        data-locked={selected.locked ? '' : undefined}
        role="group"
        aria-label={label}
        className={movable ? 'annot-frame annot-frame-movable' : 'annot-frame'}
        style={{ ...frame, pointerEvents: movable ? 'auto' : 'none' }}
        onPointerDown={(e) => begin(e, 'body')}
      />
      {handles}
      {heldShown}
      <SelectionBar
        annot={selected}
        caps={caps}
        frame={frame}
        busy={busy}
        lockText={lockText}
        onRecolor={recolor}
        onDelete={() => deleteSelected(docId)}
        onComment={openComment}
        commentOpen={popoverAt !== null}
      />
      {popoverAt && popover && (
        <CommentBox
          key={popover.key}
          ctx={ctx}
          docId={docId}
          page={page}
          annot={selected}
          caps={caps}
          anchor={popoverAt}
          epoch={epochOf(list?.version ?? '')}
          annots={list?.annots}
          autoFocus={popover.focus}
          onClose={() => setPopover(null)}
        />
      )}
    </div>
  )
}
