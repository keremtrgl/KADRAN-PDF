// What the user may do with an annotation, by its kind and lock. The
// engine refuses what is not allowed anyway; this decides what the UI offers.
import type { AnnotInfo, AnnotKind } from '../engine/types'

export interface AnnotCaps {
  move: boolean
  resize: boolean
  recolor: boolean
  editText: boolean
  remove: boolean
}

const NONE: AnnotCaps = { move: false, resize: false, recolor: false, editText: false, remove: false }

/** The kinds the engine resizes (see engine/annots.ts `checkResize`). */
const RESIZABLE: ReadonlySet<AnnotKind> = new Set<AnnotKind>(['rect', 'ellipse', 'freetext', 'stamp'])

/**
 * `canAnnotate`: the document's owner permits annotating. A locked
 * annotation (or an unknown one, which the engine reports locked) allows
 * nothing. A stamp's look is its image, so it takes no colour; an unknown
 * kind ('other') is not drawn by this app, so it takes none either.
 */
/**
 * The i18n key of why the annotation cannot be changed, or null when it
 * can: its own lock goes first, then the document's lack of permission.
 */
export function lockReason(a: AnnotInfo, canAnnotate: boolean): 'annot.locked' | 'annot.notPermitted' | null {
  if (a.locked) return 'annot.locked'
  return canAnnotate ? null : 'annot.notPermitted'
}

export function annotCaps(a: AnnotInfo, canAnnotate: boolean): AnnotCaps {
  if (a.locked || !canAnnotate) return NONE
  return {
    move: true,
    resize: RESIZABLE.has(a.kind),
    recolor: a.kind !== 'stamp' && a.kind !== 'other',
    editText: a.kind !== 'stamp',
    remove: true
  }
}
