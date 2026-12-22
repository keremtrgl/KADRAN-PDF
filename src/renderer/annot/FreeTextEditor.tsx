// Free text boxes: typing a new one with the text box tool, and changing the
// text of one there is (a double click on it with the select tool).
//
// FreeTextEditor is a textarea laid over the box, at its size and with the
// text at the size it will have on the page, on paper-white. It turns with
// the view, so it shows the text the way the page will. The focus leaving
// it or Ctrl+Enter commits the text, Esc throws it away. While its text is
// changed it is an open edit, which a save or a close commits first
// (`commitGestures`): the editor stays open then, and what is typed next,
// also while the save runs, goes into the same text box.
//
// After a commit the text stays on screen ("held") until the page's canvas
// shows the edit, so the box never shows its old text, or none, meanwhile.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { rgbToCss } from '../../shared/palette'
import { MAX_TEXT } from '../engine/ops'
import type { AnnotId, Box, EditOp, PageSize, Point, Rgb, Rotation } from '../engine/types'
import { pageRev, type EditOutcome } from '../state/docModel'
import { PX_PER_POINT } from '../viewer/layout'
import { viewTransform } from '../viewer/textGeometry'
import { CaptureSurface } from './CaptureSurface'
import { HOLD_MAX_MS, type DrawnSignal } from './DrawTool'
import type { EditContextValue } from './EditContext'
import { changed, findAfterSave, nextToken, sendAcrossSaves, setOpenGesture } from './gestures'
import { useTools } from './toolState'

/** How wide a new text box is, in PDF points. */
export const NEW_BOX_WIDTH_PT = 200
/** How high a new text box is, in lines of its font size. */
export const NEW_BOX_LINES = 2.2

/**
 * Where a page box shows inside the page's box on screen, upright for its
 * text: an outer frame on the corner the page's top-left lands on, turned by
 * the view rotation, and the box inside it in CSS pixels.
 */
function textLayout(
  [x0, y0, x1, y1]: Box,
  fontSize: number,
  scale: number,
  rotation: Rotation
): { frame: React.CSSProperties; box: React.CSSProperties } {
  const k = scale * PX_PER_POINT
  const t = viewTransform(scale, rotation)
  return {
    frame: {
      position: 'absolute',
      left: t.originX === 1 ? '100%' : 0,
      top: t.originY === 1 ? '100%' : 0,
      width: 0,
      height: 0,
      transform: `rotate(${rotation}deg)`,
      transformOrigin: '0 0'
    },
    box: {
      position: 'absolute',
      left: x0 * k,
      top: y0 * k,
      width: (x1 - x0) * k,
      height: (y1 - y0) * k,
      fontSize: fontSize * k,
      padding: k
    }
  }
}

export interface FreeTextEditorProps {
  /** The box, in page space. */
  rect: Box
  /** In PDF points. */
  fontSize: number
  color: Rgb
  /** The zoom of the page; 1 is 100%. */
  scale: number
  rotation: Rotation
  initial: string
  /**
   * Called once with the text when the focus leaves or on Ctrl+Enter,
   * changed or not; before that, with `stays`, whenever changed text is
   * committed while the editor stays open (a save).
   */
  onCommit(text: string, stays: boolean): void
  /** Called on Esc: what was typed since the last commit is thrown away. */
  onCancel(): void
  /** The document: while the text is changed it is an open edit of it (commitGestures). */
  docId?: string
  /** Set to a function that ends the editor as the focus leaving it would (true: commit), for the owner. */
  finishRef?: React.RefObject<((commit: boolean) => void) | null>
}

export function FreeTextEditor({
  rect,
  fontSize,
  color,
  scale,
  rotation,
  initial,
  onCommit,
  onCancel,
  docId,
  finishRef: handle
}: FreeTextEditorProps): React.JSX.Element {
  const { t } = useTranslation()
  const [text, setText] = useState(initial)
  // The text as last committed, or as it was: the text is a change when it differs.
  const [base, setBase] = useState(initial)
  const live = useRef({ text, base, done: false, onCommit, onCancel })
  live.current = { ...live.current, text, base, onCommit, onCancel }
  const ref = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  const finishRef = useRef<(commit: boolean) => void>(() => {})
  const [commitOpen] = useState(() => () => {
    const now = live.current
    if (now.done || now.text === now.base) return
    now.base = now.text
    setBase(now.text)
    setOpenGesture(commitOpen, null)
    now.onCommit(now.text, true)
  })
  finishRef.current = (commit: boolean): void => {
    const now = live.current
    if (now.done) return
    now.done = true
    setOpenGesture(commitOpen, null)
    if (commit) now.onCommit(now.text, false)
    else now.onCancel()
  }

  useEffect(() => {
    if (!handle) return
    handle.current = (commit) => finishRef.current(commit)
    return () => {
      handle.current = null
    }
  }, [handle])

  const dirty = text !== base
  useEffect(() => {
    if (!live.current.done) setOpenGesture(commitOpen, dirty && docId ? docId : null)
  }, [commitOpen, dirty, docId])
  // Changed text is committed when the editor goes without a commit (its tool was left, say).
  useEffect(
    () => () => {
      const now = live.current
      if (!now.done && now.text !== now.base) finishRef.current(true)
      setOpenGesture(commitOpen, null)
    },
    [commitOpen]
  )

  useLayoutEffect(() => {
    const el = area.current
    if (el) {
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    }
    // The editor goes while it has the focus: the document area takes it, so the keys keep working.
    const box = ref.current
    return () => {
      if (!box?.contains(document.activeElement)) return
      queueMicrotask(() => {
        const now = document.activeElement
        if (!now || now === document.body || !now.isConnected) document.querySelector<HTMLElement>('.app-content')?.focus()
      })
    }
  }, [])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      // The window's Esc (deselect, leave the tool) does not run.
      e.preventDefault()
      e.stopPropagation()
      finishRef.current(false)
    } else if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault()
      finishRef.current(true)
    }
  }

  const layout = textLayout(rect, fontSize, scale, rotation)
  return (
    <div ref={ref} data-freetext-editor="" data-annot-ui="" className="freetext-frame" style={layout.frame}>
      <textarea
        ref={area}
        className="freetext-editor"
        aria-label={t('annot.freetext.label')}
        value={text}
        maxLength={MAX_TEXT}
        spellCheck={false}
        style={{ ...layout.box, background: 'var(--page-bg)', color: rgbToCss(color) }}
        onChange={(e) => {
          live.current.text = e.target.value
          setText(e.target.value)
        }}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          // The window lost the focus (another program, Windows' Save As dialog), or a question of a
          // save took it: both give it back, and the text goes on.
          if (document.activeElement === e.target || e.relatedTarget?.closest('.ui-dialog')) commitOpen()
          else finishRef.current(true)
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Text held on screen until the canvas shows it.

/** Free text as the page will show it, in page space. */
export interface ShownText {
  rect: Box
  fontSize: number
  color: Rgb
  text: string
}

interface Held extends ShownText {
  token: number
  /** The page revision that shows the edit; null while it is on its way. */
  until: number | null
}

const NOTHING_DRAWN = { rev: -1, failures: 0 }
const nothingDrawn = (): typeof NOTHING_DRAWN => NOTHING_DRAWN
const noSubscription = (): (() => void) => () => {}

/**
 * Text committed to the page, held until the page's canvas (`drawn`) shows
 * the revision its edit made: `hold` shows it and returns what to call with
 * the edit's outcome, `held` is what to show.
 */
export function useHeldText(
  ctx: EditContextValue | null,
  docId: string,
  page: number,
  drawn: DrawnSignal | undefined
): { held: ShownText[]; hold(text: ShownText): (outcome: EditOutcome) => void } {
  const [held, setHeld] = useState<Held[]>([])
  // The canvas is watched only while something is held: a page redraws without the layer otherwise.
  const watched = held.length > 0 && drawn ? drawn : null
  const shown = useSyncExternalStore(watched ? watched.subscribe : noSubscription, watched ? watched.get : nothingDrawn)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  useEffect(() => {
    setHeld((h) => {
      const next = h.filter((x) => x.until === null || shown.rev < x.until)
      return next.length === h.length ? h : next
    })
  }, [shown.rev])
  // A render that failed will not show the edit.
  useEffect(() => {
    if (shown.failures > 0) setHeld((h) => (h.some((x) => x.until !== null) ? h.filter((x) => x.until === null) : h))
  }, [shown.failures])
  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const timer of pending) clearTimeout(timer)
    }
  }, [])

  const hold = (text: ShownText): ((outcome: EditOutcome) => void) => {
    const token = nextToken()
    const drop = (): void => setHeld((h) => h.filter((x) => x.token !== token))
    setHeld((h) => [...h, { ...text, token, until: null }])
    return (outcome) => {
      const state = ctx?.model.store.getState().docs[docId]
      const until = changed(outcome) && state && drawn ? pageRev(state, page) : null
      if (until === null || !drawn || drawn.get().rev >= until) {
        drop()
        return
      }
      setHeld((h) => h.map((x) => (x.token === token ? { ...x, until } : x)))
      const timer = setTimeout(() => {
        timers.current.delete(timer)
        drop()
      }, HOLD_MAX_MS)
      timers.current.add(timer)
    }
  }
  return { held, hold }
}

/** Held text, drawn like the editor draws it; takes no pointer. */
export function HeldText({ items, scale, rotation }: { items: ShownText[]; scale: number; rotation: Rotation }): React.JSX.Element {
  return (
    <>
      {items.map((item, i) => {
        const layout = textLayout(item.rect, item.fontSize, scale, rotation)
        return (
          <div key={i} className="freetext-frame" style={layout.frame} aria-hidden="true">
            <div data-held-freetext="" className="freetext-held" style={{ ...layout.box, color: rgbToCss(item.color) }}>
              {item.text}
            </div>
          </div>
        )
      })}
    </>
  )
}

// ---------------------------------------------------------------------------

export interface FreeTextToolProps {
  ctx: EditContextValue
  docId: string
  page: number
  scale: number
  rotation: Rotation
  size: PageSize
  /** The page's box on screen, in CSS pixels. */
  box: { width: number; height: number }
  drawn?: DrawnSignal
}

/**
 * The text box tool on a page: a click opens an editor for a new box there;
 * what is typed becomes a FreeText annotation in the tool's colour and font
 * size. An empty box, or Esc, makes nothing. A click while a box is open
 * only commits it. A save makes the annotation of what is typed so far; what
 * is typed after that changes it.
 */
export function FreeTextTool({ ctx, docId, page, scale, rotation, size, box, drawn }: FreeTextToolProps): React.JSX.Element {
  const [open, setOpen] = useState<{ key: number; rect: Box; fontSize: number; color: Rgb } | null>(null)
  const { held, hold } = useHeldText(ctx, docId, page, drawn)
  const openRef = useRef(open)
  openRef.current = open
  /** The press that ends the box that was open: its release opens no new one. */
  const consumed = useRef(false)

  /** Ends the open box: what the focus leaving it would do. */
  const finishOpen = useRef<((commit: boolean) => void) | null>(null)

  const onStart = (): void => {
    consumed.current = openRef.current !== null
    // The press keeps the focus where it is (CaptureSurface), so the box is ended here, not by a blur.
    if (consumed.current) finishOpen.current?.(true)
  }
  const onEnd = (p: Point): void => {
    if (consumed.current || openRef.current) {
      consumed.current = false
      return
    }
    if (ctx.model.store.getState().docs[docId]?.saving) return
    const { defaults, colorFor } = useTools.getState()
    const fontSize = defaults.fontSize
    const w = Math.min(NEW_BOX_WIDTH_PT, size.width)
    const h = Math.min(fontSize * NEW_BOX_LINES, size.height)
    const x = Math.max(0, Math.min(size.width - w, p[0]))
    const y = Math.max(0, Math.min(size.height - h, p[1]))
    made.current = null
    setOpen({ key: nextToken(), rect: [x, y, x + w, y + h], fontSize, color: colorFor('freetext') })
  }

  /** The annotation the open box has made already (a save committed it), and its text. */
  const made = useRef<{ id: AnnotId | null; epoch: number; text: string } | null>(null)

  const commit = (text: string, stays: boolean): void => {
    const spec = openRef.current
    if (!stays) {
      openRef.current = null
      setOpen(null)
    }
    const before = made.current
    if (!spec || (before ? before.text === text : text.trim() === '')) return
    const epoch = (): number => ctx.model.store.getState().docs[docId]?.epoch ?? 0
    const now = { id: null as AnnotId | null, epoch: 0, text }
    made.current = now
    const settle = hold({ rect: spec.rect, fontSize: spec.fontSize, color: spec.color, text })
    const op: EditOp = {
      type: 'create',
      page,
      spec: { kind: 'freetext', rect: spec.rect, contents: text, fontSize: spec.fontSize, color: spec.color },
      author: ctx.author,
      at: Date.now()
    }
    const change = async (): Promise<EditOp | null> => {
      // Its turn has come, so the box's earlier commit is done.
      const id =
        before?.id && before.epoch === epoch()
          ? before.id
          : (await findAfterSave(ctx, docId, page, { kind: 'freetext', author: ctx.author, bounds: spec.rect }))?.id
      // Not made after all.
      if (!id) return op
      now.id = id
      now.epoch = epoch()
      return { type: 'update', page, id, patch: { contents: text }, at: Date.now() }
    }
    const sent = before ? sendAcrossSaves(ctx, docId, null, change) : sendAcrossSaves(ctx, docId, op, async () => op)
    void sent.then((outcome) => {
      if (outcome?.ok && outcome.result.created.length > 0) {
        now.id = outcome.result.created[0]
        now.epoch = epoch()
      }
      // Not made: the next commit makes it.
      if (!before && !outcome?.ok && made.current === now) made.current = null
      settle(outcome ?? { ok: false, reason: 'stale' })
    })
  }

  return (
    <>
      <CaptureSurface
        pageBox={box}
        scale={scale}
        rotation={rotation}
        onStart={onStart}
        onMove={() => {}}
        onEnd={onEnd}
        onCancel={() => {
          consumed.current = false
        }}
        ready
      />
      <HeldText items={held} scale={scale} rotation={rotation} />
      {open && (
        <FreeTextEditor
          key={open.key}
          rect={open.rect}
          fontSize={open.fontSize}
          color={open.color}
          scale={scale}
          rotation={rotation}
          initial=""
          docId={docId}
          finishRef={finishOpen}
          onCommit={commit}
          onCancel={() => {
            openRef.current = null
            setOpen(null)
          }}
        />
      )}
    </>
  )
}
