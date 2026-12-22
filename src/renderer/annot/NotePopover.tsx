// Sticky notes and the comments of annotations.
//
// NotePopover is the small box beside a selected annotation that shows its
// author, its date and its comment, and lets the user change the comment.
// The comment is plain text everywhere: it is shown as a textarea's value,
// never as markup (a comment from a file is untrusted).
//
// NoteTool is the note tool on a page: a click makes an empty sticky note
// there (Adobe keeps an empty note too) and selects it with the select tool,
// which opens its box with the focus in it.
import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../../shared/ui/IconButton'
import { MAX_TEXT } from '../engine/ops'
import type { AnnotId, AnnotInfo, EditOp, PageSize, Point, Rotation } from '../engine/types'
import { CaptureSurface } from './CaptureSurface'
import type { EditContextValue } from './EditContext'
import { sendEdit, setOpenGesture } from './gestures'
import { useTools } from './toolState'

/** The size of the box, in CSS pixels; the layer keeps it on the page with these. */
export const NOTE_POPOVER_WIDTH_PX = 240
export const NOTE_POPOVER_HEIGHT_PX = 160
/** The size of a new note's icon, in PDF points (the engine makes its /Rect this size). */
export const NOTE_ICON_PT = 20

export interface NotePopoverProps {
  annot: AnnotInfo
  /** False shows the comment read-only (the annotation is locked, say). */
  editable: boolean
  /** Where the box's top-left corner goes, in CSS pixels inside the page's box. */
  anchor: { x: number; y: number }
  /**
   * Called with the new comment when a changed one is committed. It may
   * resolve to whether the edit was made: when it was not, the comment
   * counts as changed again (still shown, committed again next time).
   */
  onCommit(contents: string): void | Promise<boolean>
  onClose(): void
  /**
   * The document: while the comment differs from the annotation's it is an
   * open edit of it, which a save or a close commits first (commitGestures).
   */
  docId?: string
  /** Puts the focus in the comment when the box opens (it does anyway for the note the note tool just made). */
  autoFocus?: boolean
}

export function NotePopover({ annot, editable, anchor, onCommit, onClose, docId, autoFocus }: NotePopoverProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const [draft, setDraft] = useState(annot.contents)
  // The comment as last committed or taken from the annotation: the draft is a change when it differs.
  const [base, setBase] = useState(annot.contents)
  const live = useRef({ draft, base, editable, onCommit })
  live.current = { draft, base, editable, onCommit }
  const ref = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  /** Commits the draft when it is a change. */
  const flushRef = useRef<() => void>(() => {})
  /** Commits on their way: the annotation's comment is an older one until they are done. */
  const sending = useRef(0)
  const [commitOpen] = useState(() => () => flushRef.current())
  flushRef.current = (): void => {
    const now = live.current
    if (!now.editable || now.draft === now.base) return
    const before = now.base
    const text = now.draft
    // Taken as committed at once, so it is not sent twice while it is on its way.
    now.base = text
    setBase(text)
    setOpenGesture(commitOpen, null)
    const done = now.onCommit(text)
    if (!done) return
    sending.current++
    void done.then((ok) => {
      sending.current--
      if (ok || live.current.base !== text) return
      live.current.base = before
      setBase(before)
    })
  }

  const dirty = editable && draft !== base
  useEffect(() => setOpenGesture(commitOpen, dirty && docId ? docId : null), [commitOpen, dirty, docId])
  // A changed comment is committed when the box goes (its annotation was deselected, say).
  useEffect(
    () => () => {
      flushRef.current()
      setOpenGesture(commitOpen, null)
    },
    [commitOpen]
  )

  // The annotation's comment changed (an undo, or the commit arrived): taken
  // over unless the user is changing it.
  useEffect(() => {
    const now = live.current
    if (now.draft !== now.base || sending.current > 0) return
    now.draft = annot.contents
    now.base = annot.contents
    setDraft(annot.contents)
    setBase(annot.contents)
  }, [annot.contents])

  useLayoutEffect(() => {
    // The note the note tool just made takes the focus too, so the user types its comment straight away.
    if (autoFocus || (docId !== undefined && takeFreshNote(docId, annot.id))) area.current?.focus()
    // The box goes while it has the focus: the document area takes it, so the keys keep working.
    const box = ref.current
    return () => {
      if (!box?.contains(document.activeElement)) return
      queueMicrotask(() => {
        const now = document.activeElement
        if (!now || now === document.body || !now.isConnected) document.querySelector<HTMLElement>('.app-content')?.focus()
      })
    }
  }, [])

  const close = (): void => {
    flushRef.current()
    onClose()
  }
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      // The change is thrown away; the window's Esc (deselect, leave the tool) does not run.
      e.preventDefault()
      e.stopPropagation()
      live.current.draft = live.current.base
      setDraft(live.current.base)
      setOpenGesture(commitOpen, null)
      onClose()
    } else if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault()
      close()
    }
  }

  const date =
    annot.modified !== null
      ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(annot.modified)
      : ''
  return (
    <div
      ref={ref}
      data-note-popover=""
      data-annot-ui=""
      className="note-popover"
      role="dialog"
      aria-label={t('annot.note.title')}
      style={{ left: anchor.x, top: anchor.y, width: NOTE_POPOVER_WIDTH_PX, height: NOTE_POPOVER_HEIGHT_PX }}
      onKeyDown={onKeyDown}
    >
      <div className="note-popover-head">
        <span className="note-popover-author">{annot.author || t(`annot.kind.${annot.kind}`)}</span>
        {date && <span className="note-popover-date">{date}</span>}
        <IconButton icon={X} label={t('annot.note.close')} onClick={close} />
      </div>
      <textarea
        ref={area}
        className="note-popover-text"
        aria-label={t('annot.note.label')}
        value={draft}
        readOnly={!editable}
        maxLength={MAX_TEXT}
        spellCheck={false}
        onChange={(e) => {
          live.current.draft = e.target.value
          setDraft(e.target.value)
        }}
        onBlur={() => flushRef.current()}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------

/** The note just made with the note tool: its box gets the focus when it opens. */
let freshNote: { docId: string; id: AnnotId } | null = null

/** True (once) when `id` is the note the note tool just made in the document. */
export function takeFreshNote(docId: string, id: AnnotId): boolean {
  const fresh = freshNote !== null && freshNote.docId === docId && freshNote.id === id
  if (fresh) freshNote = null
  return fresh
}

export interface NoteToolProps {
  ctx: EditContextValue
  docId: string
  page: number
  scale: number
  rotation: Rotation
  size: PageSize
  /** The page's box on screen, in CSS pixels. */
  box: { width: number; height: number }
}

export function NoteTool({ ctx, docId, page, scale, rotation, size, box }: NoteToolProps): React.JSX.Element {
  const onEnd = (p: Point): void => {
    if (ctx.model.store.getState().docs[docId]?.saving) return
    // The icon's top-left corner where the click was, the whole icon on the page.
    const at: Point = [
      Math.max(0, Math.min(size.width - NOTE_ICON_PT, p[0])),
      Math.max(0, Math.min(size.height - NOTE_ICON_PT, p[1]))
    ]
    const { colorFor } = useTools.getState()
    const op: EditOp = {
      type: 'create',
      page,
      spec: { kind: 'note', at, color: colorFor('note'), contents: '' },
      author: ctx.author,
      at: Date.now()
    }
    void sendEdit(ctx, docId, op).then((outcome) => {
      if (!outcome.ok || outcome.result.created.length === 0) return
      const tools = useTools.getState()
      // The user went on to another tool meanwhile: that one stays.
      if (tools.tool !== 'note') return
      const id = outcome.result.created[0]
      freshNote = { docId, id }
      tools.setTool('select')
      useTools.getState().select({ docId, page, id })
    })
  }
  return (
    <CaptureSurface
      pageBox={box}
      scale={scale}
      rotation={rotation}
      onStart={() => {}}
      onMove={() => {}}
      onEnd={onEnd}
      onCancel={() => {}}
      ready
    />
  )
}
