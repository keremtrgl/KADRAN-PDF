// What the annotation layer shows of a change before the engine has made
// it: the frame of a drag, a frame dropped while its edit is on its way, and
// arrow-key moves that are being collected. Pure: no DOM, no React, so the
// rules of when a preview shows, gives way or blocks a new gesture can be
// tested on their own.
import type { AnnotId, AnnotInfo, Box, Point } from '../engine/types'

/** What a drag shows before its edit is made. */
export type Preview =
  | { kind: 'move'; dx: number; dy: number }
  | { kind: 'resize'; rect: Box }
  | { kind: 'line'; line: [Point, Point] }

/**
 * A preview on screen. `held`: the version of the page's annotations it was
 * dropped on (its edit, numbered `token`, was sent); it shows until another
 * version arrives. Null (and token 0) while dragging.
 */
export interface Shown {
  preview: Preview
  held: string | null
  token: number
}

export function shiftBox([x0, y0, x1, y1]: Box, dx: number, dy: number): Box {
  return [x0 + dx, y0 + dy, x1 + dx, y1 + dy]
}

/** The bounds the annotation would have with the preview applied. */
export function previewBounds(a: AnnotInfo, p: Preview | null): Box {
  if (!p) return a.bounds
  if (p.kind === 'move') return shiftBox(a.bounds, p.dx, p.dy)
  if (p.kind === 'resize') return p.rect
  const pad = a.borderWidth / 2
  const [[ax, ay], [bx, by]] = p.line
  return [Math.min(ax, bx) - pad, Math.min(ay, by) - pad, Math.max(ax, bx) + pad, Math.max(ay, by) + pad]
}

/** The preview to draw over the annotations of `listVersion`: never one dropped on another version. */
export function visiblePreview(shown: Shown | null, listVersion: string | undefined): Preview | null {
  if (!shown) return null
  return shown.held === null || shown.held === listVersion ? shown.preview : null
}

/** A dropped preview gives way once another version of the page's annotations has arrived. */
export function afterList(shown: Shown | null, listVersion: string | undefined): Shown | null {
  return shown && shown.held !== null && shown.held !== listVersion ? null : shown
}

/**
 * The edit numbered `token` is over: a preview it held snaps back when it
 * failed or changed nothing. Any other preview (a newer drag, or the frame
 * of a newer edit) stays.
 */
export function afterEdit(shown: Shown | null, token: number, outcome: { ok: boolean; changed: boolean }): Shown | null {
  if (!shown || shown.token !== token) return shown
  return outcome.ok && outcome.changed ? shown : null
}

/**
 * Whether a new drag may start. Not while the page's annotations are of an
 * older version (`fresh`), the document is being saved, another drag goes
 * on, a dropped frame still waits for its edit, or any edit of the document
 * is on its way: the drag would start from geometry the edit is about to
 * change, and an absolute change (a resize, a line's end) would undo it.
 */
export function canBegin(s: {
  fresh: boolean
  saving: boolean
  dragging: boolean
  shown: Shown | null
  inFlight: number
}): boolean {
  return s.fresh && !s.saving && !s.dragging && (s.shown === null || s.shown.held === null) && s.inFlight === 0
}

/** The annotation an arrow-key move is for. */
export interface NudgeTarget {
  docId: string
  page: number
  id: AnnotId
}

/**
 * Arrow-key moves of the selection. `pending`: collected while the key is
 * held, not sent yet. `held`: sent (edit `token`) on top of the page's
 * annotations of `version`, shown until another version arrives.
 */
export interface NudgeState {
  pending: (NudgeTarget & { dx: number; dy: number }) | null
  held: (NudgeTarget & { dx: number; dy: number; version: string; token: number }) | null
}

export const NO_NUDGE: NudgeState = { pending: null, held: null }

const sameTarget = (a: NudgeTarget, b: NudgeTarget): boolean =>
  a.docId === b.docId && a.page === b.page && a.id === b.id

/** How far the arrow keys have moved the target on top of the annotations of `listVersion`. */
export function nudgeOffset(state: NudgeState, target: NudgeTarget, listVersion: string | undefined): Point {
  let dx = 0
  let dy = 0
  const { held, pending } = state
  if (held && sameTarget(held, target) && held.version === listVersion) {
    dx += held.dx
    dy += held.dy
  }
  if (pending && sameTarget(pending, target)) {
    dx += pending.dx
    dy += pending.dy
  }
  return [dx, dy]
}
