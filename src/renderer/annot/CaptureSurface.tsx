// A surface over the whole page that takes the pointer while a drawing tool
// is in use (pen, eraser, and the shapes of Task 13). It captures the
// pointer from the press to the release and hands on every point in page
// space (PDF points, as `fromView` gives them), the coalesced points of each
// move included, so a fast stroke keeps its shape. Esc, a cancelled pointer
// or a lost capture cancels the gesture.
import { useEffect, useRef } from 'react'
import type { Point, Rotation } from '../engine/types'
import { fromView, viewTransform } from '../viewer/textGeometry'

export interface CaptureSurfaceProps {
  /** The page's box on screen, in CSS pixels. */
  pageBox: { width: number; height: number }
  /** The zoom of the page; 1 is 100%. */
  scale: number
  rotation: Rotation
  onStart(p: Point, e: PointerEvent): void
  /** The points since the last call (coalesced events), in page space. */
  onMove(points: Point[], e: PointerEvent): void
  onEnd(p: Point, e: PointerEvent): void
  onCancel(): void
  /** Shown as data-annots-ready (the tool has what it needs; tests wait for it). */
  ready?: boolean
  /** Drawn on top of the surface (what is being drawn); takes no pointer. */
  children?: React.ReactNode
}

export function CaptureSurface(props: CaptureSurfaceProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  // The newest props for the listeners, which stay the same while the surface is there.
  const live = useRef(props)
  live.current = props

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let active: number | null = null

    /** The page points of client points; the surface is measured once for all of them. */
    const points = (events: MouseEvent[]): Point[] => {
      const { pageBox, scale, rotation } = live.current
      const r = el.getBoundingClientRect()
      const t = viewTransform(scale, rotation)
      return events.map((e) => {
        const p = fromView(t, pageBox, e.clientX - r.left, e.clientY - r.top)
        return [p.x, p.y]
      })
    }
    const at = (e: MouseEvent): Point => points([e])[0]
    const release = (pointerId: number): void => {
      try {
        if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId)
      } catch {
        // Gone already.
      }
    }
    /** Ends the gesture going on, if any, without a release; true when there was one. */
    const cancel = (): boolean => {
      if (active === null) return false
      const id = active
      active = null
      release(id)
      live.current.onCancel()
      return true
    }

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0 || active !== null) return
      // No text selection, no focus change and no scrolling from this press.
      e.preventDefault()
      active = e.pointerId
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        // Not a live pointer (a synthetic event): the moves still come to the surface.
      }
      live.current.onStart(at(e), e)
    }
    const onMove = (e: PointerEvent): void => {
      if (active === null || e.pointerId !== active) return
      const coalesced = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : []
      const events = coalesced.length > 0 ? coalesced : [e]
      live.current.onMove(points(events), e)
    }
    const onUp = (e: PointerEvent): void => {
      if (active === null || e.pointerId !== active) return
      active = null
      release(e.pointerId)
      live.current.onEnd(at(e), e)
    }
    const onCancel = (e: PointerEvent): void => {
      if (active !== null && e.pointerId === active) cancel()
    }
    const onKey = (e: KeyboardEvent): void => {
      // Only the gesture ends; the window's Esc (back to the select tool) does not run.
      if (e.key === 'Escape' && cancel()) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    }

    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onCancel)
    el.addEventListener('lostpointercapture', onCancel)
    window.addEventListener('keydown', onKey, true)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
      el.removeEventListener('lostpointercapture', onCancel)
      window.removeEventListener('keydown', onKey, true)
      cancel()
    }
  }, [])

  return (
    <div
      ref={ref}
      data-capture-surface=""
      data-annot-ui=""
      data-annots-ready={props.ready ? '' : undefined}
      className="capture-surface"
      style={{ position: 'absolute', inset: 0, touchAction: 'none', cursor: 'crosshair' }}
    >
      {props.children}
    </div>
  )
}
