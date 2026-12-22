// The comment UI of a page's selection: the comment box (NotePopover)
// beside the selection frame, and the in-place editor of a free text's text.
//
// A selected note opens its comment box; anything else opens it when asked
// (the bar's "Comment"). A double click on free text with the select tool,
// or "Comment" on it, edits its text in place. Another selection closes the
// box and the editor. A save leaves them open: the layer finds the
// annotation again in the saved document (`carry`), and text committed
// meanwhile goes to it too.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnnotInfo, EditOp, Rotation } from '../engine/types'
import type { EditOutcome } from '../state/docModel'
import type { AnnotCaps } from './caps'
import type { EditContextValue } from './EditContext'
import { FreeTextEditor, type ShownText } from './FreeTextEditor'
import { findAfterSave, nextToken, sendAcrossSaves } from './gestures'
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
  /**
   * The comment box open beside the selection (`focus`: it takes the focus
   * as it opens). `key` stays the same while it is open.
   */
  popover: { id: string; focus: boolean; key: number } | null
  setPopover(p: { id: string; focus: boolean } | null): void
  /** The free text whose text is being edited in place; `key` stays the same meanwhile. */
  editing: { id: string; key: number } | null
  /** Starts (an id) or ends (null) editing a free text in place. */
  setEditing(id: string | null): void
  /** A save gave the selected annotation another id: what is open for it stays open. Called along with the new selection. */
  carry(from: string, to: string): void
}

/**
 * The comment box and in-place editor state of a page's selection. A
 * selected note shows its comment; another selection closes the box and
 * the editor.
 */
export function useCommentUi(selectedId: string | null, selectedKind: AnnotInfo['kind'] | undefined): CommentUi {
  const [popover, setPopoverState] = useState<CommentUi['popover']>(null)
  const [editing, setEditingState] = useState<CommentUi['editing']>(null)
  const setPopover = useCallback(
    (p: { id: string; focus: boolean } | null): void => setPopoverState(p && { ...p, key: nextToken() }),
    []
  )
  const setEditing = useCallback((id: string | null): void => setEditingState(id === null ? null : { id, key: nextToken() }), [])
  /** The selection that is the same annotation as the one before. */
  const carried = useRef<string | null>(null)
  const carry = useCallback((from: string, to: string): void => {
    if (from !== to) carried.current = to
    setPopoverState((p) => (p?.id === from ? { ...p, id: to } : p))
    setEditingState((e) => (e?.id === from ? { ...e, id: to } : e))
  }, [])
  useEffect(() => {
    const same = carried.current !== null && carried.current === selectedId
    carried.current = null
    if (same) return
    setPopover(selectedId !== null && selectedKind === 'note' ? { id: selectedId, focus: false } : null)
    setEditingState((e) => (e?.id === selectedId ? e : null))
  }, [selectedId, selectedKind, setPopover])
  return { popover, setPopover, editing, setEditing, carry }
}

/**
 * Sends the text of an annotation (its comment, or a free text's own) as
 * `update {contents}`. `epoch` is the one its id belongs to: once a save
 * gave the document another, the annotation is looked for there.
 */
function sendText(
  { ctx, docId, page, annot, epoch, annots }: { ctx: EditContextValue; docId: string; page: number; annot: AnnotInfo; epoch: number; annots?: AnnotInfo[] },
  contents: string
): Promise<EditOutcome | null> {
  const op = (id: string): EditOp => ({ type: 'update', page, id, patch: { contents }, at: Date.now() })
  const holds = (): boolean => (ctx.model.store.getState().docs[docId]?.epoch ?? 0) === epoch
  return sendAcrossSaves(ctx, docId, holds() ? op(annot.id) : null, async () => {
    const id = holds() ? annot.id : (await findAfterSave(ctx, docId, page, annot, annots))?.id
    return id === undefined ? null : op(id)
  })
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
  /** The epoch its id belongs to. */
  epoch: number
  /** The page's annotations it comes from. */
  annots?: AnnotInfo[]
  scale: number
  rotation: Rotation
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
  annots,
  scale,
  rotation,
  hold,
  onDone
}: InPlaceTextEditorProps): React.JSX.Element {
  const rect = annot.rect ?? annot.bounds
  const fontSize = annot.fontSize ?? useTools.getState().defaults.fontSize
  const color = annot.color ?? [0, 0, 0]
  /** The text as last sent. */
  const sent = useRef(annot.contents)
  return (
    <FreeTextEditor
      rect={rect}
      fontSize={fontSize}
      color={color}
      scale={scale}
      rotation={rotation}
      initial={annot.contents}
      docId={docId}
      onCommit={(text, stays) => {
        if (!stays) onDone()
        if (text === sent.current) return
        sent.current = text
        const settle = hold({ rect, fontSize, color, text })
        void sendText({ ctx, docId, page, annot, epoch, annots }, text).then((o) => settle(o ?? { ok: false, reason: 'stale' }))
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
  anchor: { x: number; y: number }
  /** The epoch the annotation's id belongs to. */
  epoch: number
  /** The page's annotations it comes from. */
  annots?: AnnotInfo[]
  autoFocus?: boolean
  onClose(): void
}

/** The comment box of the selected annotation; a changed comment is sent as `update {contents}`. */
export function CommentBox({ ctx, docId, page, annot, caps, anchor, epoch, annots, autoFocus, onClose }: CommentBoxProps): React.JSX.Element {
  const commit = (contents: string): Promise<boolean> =>
    sendText({ ctx, docId, page, annot, epoch, annots }, contents).then((o) => o?.ok === true)
  return (
    <NotePopover
      annot={annot}
      editable={caps.editText}
      anchor={anchor}
      docId={docId}
      autoFocus={autoFocus}
      onCommit={commit}
      onClose={onClose}
    />
  )
}
