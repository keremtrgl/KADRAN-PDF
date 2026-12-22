// The form fields of one page, filled in on the page itself. The engine
// draws each field's look (its appearance) on the canvas; this layer lays a
// control of the field's kind over every widget: a text box, a check box or
// radio button, or a list to choose from. A control is see-through until it
// has the focus (a focused text box shows on the paper's colours), so the
// page keeps its own look. Every change goes to the engine as a `field` edit,
// so undo, saving and auto-recovery treat it like any other edit.
//
// PDF JavaScript never runs (the engine has none): calculated fields keep
// what the file says. Names, values and options come from the file and are
// shown as plain text only.
//
// The layer exists only for a page in view (or holding the focus, or with a
// changed value not sent yet), so a document with thousands of fields never
// has thousands of controls.
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EditContext, useDocEditState } from '../annot/EditContext'
import { sendEdit, setOpenGesture } from '../annot/gestures'
import { MAX_TEXT } from '../engine/ops'
import type { EditOp, Rotation, WidgetInfo } from '../engine/types'
import type { EditOutcome } from '../state/docModel'
import { layerStyle, viewTransform } from '../viewer/textGeometry'

/** The most rows a list field shows at once. */
const LIST_ROWS = 6
/** The font size of a text field, in points: what fits the field, at most this. */
const MAX_FONT_PT = 12

export interface FormLayerProps {
  docId: string
  page: number
  /** The page's version ("epoch:rev"), which its widgets are loaded by. */
  version: string
  /** The zoom of the page; 1 is 100%. */
  scale: number
  rotation: Rotation
  /** The document's owner permits filling in its form. */
  canFill: boolean
  /** False while a tool other than select is in use: the controls let its pointer input through. */
  interactive: boolean
  /** True while the page is in the viewport; only then are its controls made. */
  visible: boolean
  /** True while the page is in the viewport (asked when the widgets' load is scheduled). */
  urgent(): boolean
  /** The viewer asks for the focus on the page's first or last field (Tab from another page). */
  focusEdge?: 'first' | 'last' | null
  /** Called once a `focusEdge` was dealt with; `found` is false when the page has no enabled field. */
  onFocused?(found: boolean): void
  /**
   * Tab on the page's last field (1) or Shift+Tab on its first (-1). True
   * when the viewer moves the focus to another page; false leaves the key
   * to the browser.
   */
  onTabOut?(dir: 1 | -1): boolean
  /** Sends a field edit; `sendEdit` through the edit context by default. */
  onEdit?(op: EditOp): Promise<EditOutcome>
}

/** What every control of the layer needs. */
interface FieldEnv {
  docId: string
  /** Tells the layer whether the control has a changed value not sent yet (the layer stays meanwhile). */
  setDirty(key: string, dirty: boolean): void
  /** No change is possible: the field is read-only or filling in is not permitted. */
  disabled: boolean
  /** The document is being saved: nothing changes until it is done. */
  busy: boolean
  /** The version of the page's widgets the control's widget comes from. */
  listVersion: string
  /** True when an edit of a widget of `listVersion` may be sent now. */
  canSend(): boolean
  send(op: EditOp): Promise<EditOutcome> | null
}

interface FieldProps {
  widget: WidgetInfo
  env: FieldEnv
  style: React.CSSProperties
}

const epochOf = (version: string): number => Number(version.split(':')[0])

/** The enabled controls of a layer, in Tab order. */
function enabledControls(root: HTMLElement | null): HTMLElement[] {
  if (!root) return []
  return [...root.querySelectorAll<HTMLElement>('[data-form-field]')].filter(
    (el) => !(el as HTMLInputElement | HTMLButtonElement | HTMLSelectElement).disabled
  )
}

export function FormLayer({
  docId,
  page,
  version,
  scale,
  rotation,
  canFill,
  interactive,
  visible,
  urgent,
  focusEdge = null,
  onFocused,
  onTabOut,
  onEdit
}: FormLayerProps): React.JSX.Element | null {
  const ctx = useContext(EditContext)
  const { saving } = useDocEditState(docId)
  const rootRef = useRef<HTMLDivElement>(null)
  const [focusWithin, setFocusWithin] = useState(false)
  const [list, setList] = useState<{ version: string; widgets: WidgetInfo[] } | null>(null)
  // The controls with a changed value not sent yet: the layer stays until they are sent.
  const [dirtyKeys, setDirtyKeys] = useState<ReadonlySet<string>>(() => new Set())
  const setDirty = useCallback((key: string, dirty: boolean): void => {
    setDirtyKeys((keys) => {
      if (keys.has(key) === dirty) return keys
      const next = new Set(keys)
      if (dirty) next.add(key)
      else next.delete(key)
      return next
    })
  }, [])
  const active = visible || focusWithin || focusEdge !== null || dirtyKeys.size > 0
  const live = useRef({ urgent, onFocused, onEdit })
  live.current = { urgent, onFocused, onEdit }

  // The widgets of the page's current version; the last ones stay on screen until they come.
  useEffect(() => {
    if (!ctx || !active) return
    const controller = new AbortController()
    ctx.renders.widgets(docId, page, version, controller.signal, () => live.current.urgent()).then(
      (widgets) => {
        if (!controller.signal.aborted) setList({ version, widgets })
      },
      (error: unknown) => {
        if (controller.signal.aborted || (error as { name?: unknown } | null)?.name === 'AbortError') return
        console.error(`The form fields of page ${page + 1} could not be loaded:`, error)
      }
    )
    return () => controller.abort()
  }, [ctx, active, docId, page, version])

  // Tab came from another page: the focus goes to this page's first (last) field.
  useEffect(() => {
    if (!focusEdge || !list) return
    const controls = enabledControls(rootRef.current)
    const target = focusEdge === 'first' ? controls[0] : controls[controls.length - 1]
    target?.focus()
    live.current.onFocused?.(target !== undefined)
  }, [focusEdge, list])

  const listVersion = list?.version ?? ''
  const canSend = useCallback((): boolean => {
    const state = ctx?.model.store.getState().docs[docId]
    // Never an id of the document before a save's rebase (its widgets of the new epoch are not here yet).
    return !!ctx && !state?.saving && (state?.epoch ?? 0) === epochOf(listVersion)
  }, [ctx, docId, listVersion])
  const send = useCallback(
    (op: EditOp): Promise<EditOutcome> | null => {
      const custom = live.current.onEdit
      if (custom) return custom(op)
      return ctx ? sendEdit(ctx, docId, op) : null
    },
    [ctx, docId]
  )

  if (!active || !list || !ctx) return null

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || !onTabOut) return
    const controls = enabledControls(rootRef.current)
    const edge = e.shiftKey ? controls[0] : controls[controls.length - 1]
    if (edge === undefined || e.target !== edge) return
    if (onTabOut(e.shiftKey ? -1 : 1)) e.preventDefault()
  }

  return (
    <div
      ref={rootRef}
      data-form-layer=""
      className={interactive ? 'form-layer' : 'form-layer form-layer-inert'}
      style={{ position: 'absolute', width: 0, height: 0, ...layerStyle(viewTransform(scale, rotation)) }}
      onKeyDown={onKeyDown}
      onFocus={() => setFocusWithin(true)}
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node | null)) setFocusWithin(false)
      }}
    >
      {list.widgets.map((widget, i) => {
        if (widget.kind === 'other') return null
        const env: FieldEnv = {
          docId,
          setDirty,
          disabled: widget.readOnly || !canFill,
          busy: saving,
          listVersion,
          canSend,
          send
        }
        const [x0, y0, x1, y1] = widget.bounds
        const style: React.CSSProperties = { left: x0, top: y0, width: x1 - x0, height: y1 - y0 }
        // By place in the page's list, so a control (and what is typed in it)
        // outlives a save, after which the widget's id may differ.
        const key = `${i}:${widget.kind}:${widget.name}`
        if (widget.kind === 'text') return <TextField key={key} fieldKey={key} widget={widget} env={env} style={style} />
        if (widget.kind === 'checkbox' || widget.kind === 'radio') {
          return <ToggleField key={key} widget={widget} env={env} style={style} />
        }
        return <ChoiceField key={key} widget={widget} env={env} style={style} />
      })}
    </div>
  )
}

/**
 * A text field. What is typed is sent when the focus leaves, or with Enter
 * in a single-line field; Esc goes back to the value before. A changed
 * value is an open edit of the document (a save or a close sends it first).
 * While the document is being saved the field is read-only and sends
 * nothing; a value left in it meanwhile is sent once the save is done.
 */
function TextField({ widget, env, style, fieldKey }: FieldProps & { fieldKey: string }): React.JSX.Element {
  const base = widget.value
  const [draft, setDraft] = useState(base)
  // The value the document has, or was sent.
  const [sent, setSent] = useState(base)
  const [focused, setFocused] = useState(false)
  const live = useRef({ draft, sent, focused, widget, env })
  live.current = { draft, sent, focused, widget, env }

  // A value changed from outside (undo, redo) is taken, unless the user is
  // changing the text. In the commit itself: run later, it would see the
  // draft of that commit and put `base` over what was typed since.
  useLayoutEffect(() => {
    const { draft: d, sent: s } = live.current
    if (d === s) {
      setDraft(base)
      setSent(base)
    } else if (d === base) setSent(base)
  }, [base])

  const commitRef = useRef<() => void>(() => {})
  commitRef.current = (): void => {
    const { draft: d, sent: before, widget: w, env: e } = live.current
    if (d === before || !e.canSend()) return
    live.current.sent = d
    setSent(d)
    setOpenGesture(commitOpen, null)
    const outcome = e.send({ type: 'field', page: w.page, id: w.id, value: { kind: 'text', text: d } })
    void outcome?.then((o) => {
      if (o.ok || o.reason === 'gone' || live.current.draft !== d) return
      if (o.reason === 'stale' || o.reason === 'failed') {
        // Not applied: still a change, sent again later.
        setSent(before)
      } else {
        // Refused for good: the field keeps the document's value.
        setDraft(live.current.widget.value)
        setSent(live.current.widget.value)
      }
    })
  }
  const [commitOpen] = useState(() => () => commitRef.current())

  const dirty = draft !== sent
  useEffect(() => setOpenGesture(commitOpen, dirty ? env.docId : null), [commitOpen, dirty, env.docId])
  const { setDirty } = env
  useEffect(() => {
    setDirty(fieldKey, dirty)
    return () => setDirty(fieldKey, false)
  }, [setDirty, fieldKey, dirty])
  useEffect(
    () => () => {
      commitRef.current()
      setOpenGesture(commitOpen, null)
    },
    [commitOpen]
  )
  // A value left during a save (or before a rebase) is sent once that is over.
  useEffect(() => {
    if (!live.current.focused) commitRef.current()
  }, [env.busy, env.listVersion])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter' && !widget.multiline && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      commitRef.current()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setDraft(live.current.sent)
    }
  }
  const height = widget.bounds[3] - widget.bounds[1]
  const props = {
    'data-form-field': '',
    'aria-label': widget.name,
    className: focused || draft !== base ? 'form-field form-field-shown' : 'form-field',
    style: { ...style, fontSize: widget.multiline ? Math.min(MAX_FONT_PT, 11) : Math.max(4, Math.min(MAX_FONT_PT, height * 0.7)) },
    value: draft,
    disabled: env.disabled,
    readOnly: env.busy,
    maxLength: widget.maxLen > 0 ? Math.min(widget.maxLen, MAX_TEXT) : MAX_TEXT,
    spellCheck: false,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (!live.current.env.busy) setDraft(e.target.value)
    },
    onFocus: () => setFocused(true),
    onBlur: () => {
      live.current.focused = false
      setFocused(false)
      commitRef.current()
    },
    onKeyDown
  }
  return widget.multiline ? <textarea {...props} /> : <input type="text" {...props} />
}

/** A check box or a radio button: a click or Space turns it (the engine turns the others of a radio group off). */
function ToggleField({ widget, env, style }: FieldProps): React.JSX.Element {
  const toggle = (): void => {
    if (env.disabled || !env.canSend()) return
    void env.send({ type: 'field', page: widget.page, id: widget.id, value: { kind: 'toggle' } })
  }
  return (
    <button
      type="button"
      data-form-field=""
      role={widget.kind === 'radio' ? 'radio' : 'checkbox'}
      aria-checked={widget.checked}
      aria-label={widget.name}
      className="form-field form-toggle"
      style={style}
      disabled={env.disabled}
      onClick={toggle}
      onKeyDown={(e) => {
        // Space here, not the browser's click on its release.
        if (e.key !== ' ') return
        e.preventDefault()
        // A held Space turns it once.
        if (!e.repeat) toggle()
      }}
    />
  )
}

/**
 * A combo box or a list. Each option shows its label and stands for its
 * export value, which is what the field holds and what is sent. A
 * multi-select list shows and sends all its choices. The choice shows at
 * once and is sent as it is made.
 */
function ChoiceField({ widget, env, style }: FieldProps): React.JSX.Element {
  const exports = widget.exportValues && widget.exportValues.length === widget.options.length ? widget.exportValues : widget.options
  const multiple = widget.kind === 'list' && widget.multiSelect === true
  const current = multiple ? (widget.selected ?? []) : [widget.value]
  const [chosen, setChosen] = useState<string[] | null>(null)
  // The document's value came (or changed from outside): it is what shows.
  const shown = current.join('\u0000')
  useEffect(() => setChosen(null), [shown])
  const values = (chosen ?? current).filter((v) => exports.includes(v))
  const known = values.length > 0
  const height = widget.bounds[3] - widget.bounds[1]
  const list = widget.kind === 'list'
  return (
    <select
      data-form-field=""
      aria-label={widget.name}
      className="form-field form-choice"
      style={{
        ...style,
        fontSize: list ? Math.min(MAX_FONT_PT, 11) : Math.max(4, Math.min(MAX_FONT_PT, height * 0.7))
      }}
      // At least 2, so a list of one option is still a list, not a drop-down.
      size={list ? Math.max(2, Math.min(widget.options.length, LIST_ROWS)) : undefined}
      multiple={multiple}
      value={multiple ? values : known ? values[0] : ''}
      disabled={env.disabled}
      onChange={(e) => {
        const next = multiple ? [...e.target.selectedOptions].map((o) => o.value) : [e.target.value]
        if (env.disabled || !env.canSend()) return
        setChosen(next)
        const value = multiple ? { kind: 'choice' as const, value: next[0] ?? '', values: next } : { kind: 'choice' as const, value: next[0] }
        void env.send({ type: 'field', page: widget.page, id: widget.id, value })?.then((o) => {
          if (!o.ok) setChosen((c) => (c === next ? null : c))
        })
      }}
    >
      {!known && !multiple && <option value="" hidden />}
      {widget.options.map((option, i) => (
        <option key={i} value={exports[i]}>
          {option}
        </option>
      ))}
    </select>
  )
}
