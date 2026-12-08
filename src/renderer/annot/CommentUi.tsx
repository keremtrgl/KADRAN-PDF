// The comment UI of a page's selection: the comment box (NotePopover)
// beside the selection frame, and the in-place editor of a free text's text.
//
// A selected note opens its comment box; anything else opens it when asked
// (the bar's "Comment"). A double click on free text with the select tool,
// or "Comment" on it, edits its text in place. Another selection closes the
// box and the editor, and so does a save's rebase for the editor (the id it
// edits may name another annotation then).
import { useCallback, useEffect, useState } from 'react'
import type { AnnotInfo, EditOp, Rotation } from '../engine/types'
import type { EditOutcome } from '../state/docModel'
import type { AnnotCaps } from './caps'
import type { EditContextValue } from './EditContext'
import { FreeTextEditor, type ShownText } from './FreeTextEditor'
import { sendEdit } from './gestures'
import { NOTE_POPOVER_HEIGHT_PX, NOTE_POPOVER_WIDTH_PX, NotePopover } from './NotePopover'
import { useTools } from './toolState'

/** Room between the selection frame and the comment box beside it, in CSS pixels. */
const POPOVER_GAP_PX = 8
/** Parts of the layer where a double click does not edit the free text under them. */
const NO_TEXT_EDIT = '.annot-bar,[data-handle],[data-note-popover],[data-freetext-editor],[data-link]'

/** A box on screen, in CSS pixels inside the page's box. */
export interface ScreenBox {
  left: number
  top: number
  width: number
  height: number
}

export interface CommentUi {
  /** The comment box open beside the selection (`focus`: it takes the focus as it opens). */
  popover: { id: string; focus: boolean } | null
  setPopover(p: { id: string; focus: boolean } | null): void
  /** The free text whose text is being edited in place, with the epoch its id belongs to. */
  editing: { id: string; epoch: number } | null
  /** Starts (an id) or ends (null) editing a free text in place, in the document's current epoch. */
  setEditing(id: string | null): void
}

/**
 * The comment box and in-place editor state of a page's selection. A
 * selected note shows its comment; another selection closes the box and
 * the editor; a new epoch (a save's rebase) closes the editor.
 */
export function useCommentUi(
  ctx: EditContextValue | null,
  docId: string,
  selectedId: string | null,
  selectedKind: AnnotInfo['kind'] | undefined,
  epoch: number
): CommentUi {
  const [popover, setPopover] = useState<{ id: string; focus: boolean } | null>(null)
  const [editing, setEditingState] = useState<{ id: string; epoch: number } | null>(null)
  const setEditing = useCallback(
    (id: string | null): void =>
      setEditingState(id === null ? null : { id, epoch: ctx?.model.store.getState().docs[docId]?.epoch ?? 0 }),
    [ctx, docId]
  )
  useEffect(() => {
    setPopover(selectedId !== null && selectedKind === 'note' ? { id: selectedId, focus: false } : null)
    setEditingState((e) => (e?.id === selectedId ? e : null))
  }, [selectedId, selectedKind])
  // A save rebased the document: the id being edited may name another annotation now.
  useEffect(() => {
    setEditingState((e) => (e && e.epoch !== epoch ? null : e))
  }, [epoch])
  return { popover, setPopover, editing, setEditing }
}

/**
 * A double click on free text with the select tool edits its text in place
 * (when it may be changed and the document is not being saved). `hitAt`
 * finds the annotation under a client point; `canAnnotate` and `selecting`
 * are asked at the time of the double click.
 */
export function useFreeTextDoubleClick(
  rootRef: React.RefObject<HTMLDivElement | null>,
  ctx: EditContextValue | null,
  docId: string,
  page: number,
  hitAt: (clientX: number, clientY: number) => Promise<AnnotInfo | null>,
  allowed: () => { selecting: boolean; editText: (a: AnnotInfo) => boolean },
  setEditing: (id: string | null) => void
): void {
  useEffect(() => {
    const root = rootRef.current
    if (!root || !ctx) return
    const onDoubleClick = (e: MouseEvent): void => {
      if (e.button !== 0 || !allowed().selecting) return
      if ((e.target as Element | null)?.closest?.(NO_TEXT_EDIT)) return
      void hitAt(e.clientX, e.clientY).then((hit) => {
        if (!hit || hit.kind !== 'freetext' || !allowed().editText(hit)) return
        if (ctx.model.store.getState().docs[docId]?.saving) return
        // The double click selected a word of the text under the box too.
        window.getSelection()?.removeAllRanges()
        useTools.getState().select({ docId, page, id: hit.id })
        setEditing(hit.id)
      })
    }
    root.addEventListener('dblclick', onDoubleClick)
    return () => root.removeEventListener('dblclick', onDoubleClick)
  }, [rootRef, ctx, docId, page, hitAt, allowed, setEditing])
}

/** Where the comment box goes: beside the frame on the side that has room, kept inside the page's box. */
export function popoverAnchor(frame: ScreenBox, box: { width: number; height: number }): { x: number; y: number } {
  const right = frame.left + frame.width + POPOVER_GAP_PX
  const left = frame.left - POPOVER_GAP_PX - NOTE_POPOVER_WIDTH_PX
  const x = right + NOTE_POPOVER_WIDTH_PX <= box.width || left < 0 ? right : left
  return {
    x: Math.max(0, Math.min(x, box.width - NOTE_POPOVER_WIDTH_PX)),
    y: Math.max(0, Math.min(frame.top, box.height - NOTE_POPOVER_HEIGHT_PX))
  }
}

export interface InPlaceTextEditorProps {
  ctx: EditContextValue
  docId: string
  page: number
  /** The free text being edited. */
  annot: AnnotInfo
  /** The epoch its id belongs to: the commit is dropped once the document has another. */
  epoch: number
  scale: number
  rotation: Rotation
  busy: boolean
  /** Shows committed text until the canvas shows it (`useHeldText`). */
  hold(text: ShownText): (outcome: EditOutcome) => void
  /** Ends the editing (the editor goes). */
  onDone(): void
}

/** The editor of a free text's text, in place; a changed text is sent as `update {contents}`. */
export function InPlaceTextEditor({
  ctx,
  docId,
  page,
  annot,
  epoch,
  scale,
  rotation,
  busy,
  hold,
  onDone
}: InPlaceTextEditorProps): React.JSX.Element {
  const rect = annot.rect ?? annot.bounds
  const fontSize = annot.fontSize ?? useTools.getState().defaults.fontSize
  const color = annot.color ?? [0, 0, 0]
  return (
    <FreeTextEditor
      rect={rect}
      fontSize={fontSize}
      color={color}
      scale={scale}
      rotation={rotation}
      initial={annot.contents}
      docId={docId}
      busy={busy}
      onCommit={(text) => {
        onDone()
        // Never sent with an id from before a save's rebase (the editor went with it).
        if (text === annot.contents || (ctx.model.store.getState().docs[docId]?.epoch ?? 0) !== epoch) return
        const settle = hold({ rect, fontSize, color, text })
        const op: EditOp = { type: 'update', page, id: annot.id, patch: { contents: text }, at: Date.now() }
        void sendEdit(ctx, docId, op).then(settle)
      }}
      onCancel={onDone}
    />
  )
}

export interface CommentBoxProps {
  ctx: EditContextValue
  docId: string
  page: number
  annot: AnnotInfo
  caps: AnnotCaps
  busy: boolean
  anchor: { x: number; y: number }
  /** The epoch the annotation's id belongs to: a commit is dropped once the document has another. */
  epoch: number
  autoFocus?: boolean
  onClose(): void
}

/** The comment box of the selected annotation; a changed comment is sent as `update {contents}`. */
export function CommentBox({ ctx, docId, page, annot, caps, busy, anchor, epoch, autoFocus, onClose }: CommentBoxProps): React.JSX.Element {
  const commit = (contents: string): Promise<boolean> => {
    // Never sent with an id from before a save's rebase (it may name another annotation now).
    if ((ctx.model.store.getState().docs[docId]?.epoch ?? 0) !== epoch) return Promise.resolve(false)
    return sendEdit(ctx, docId, { type: 'update', page, id: annot.id, patch: { contents }, at: Date.now() }).then((o) => o.ok)
  }
  return (
    <NotePopover
      annot={annot}
      editable={caps.editText && !busy}
      anchor={anchor}
      docId={docId}
      autoFocus={autoFocus}
      onCommit={commit}
      onClose={onClose}
    />
  )
}
