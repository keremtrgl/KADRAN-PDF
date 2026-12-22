// A modal dialog: it takes the focus when it opens, keeps Tab and Shift+Tab
// inside, closes with Esc and gives the focus back when it closes.
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './ui.css'

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/**
 * The elements inside `root` that Tab reaches, in document (and so Tab)
 * order. One taken out of the Tab order (tabindex -1, as the tabs of a tab
 * list that are not chosen) is not among them. Of a radio group Tab stops
 * only on the checked option (the first, when none is checked).
 */
function focusables(root: HTMLElement): HTMLElement[] {
  const reached = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.getAttribute('tabindex') !== '-1' && isRadioStop(el, root)
  )
  return reached.sort((a, b) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
  )
}

/** False for a radio of a named group that is not the group's Tab stop. */
function isRadioStop(el: HTMLElement, root: HTMLElement): boolean {
  if (!(el instanceof HTMLInputElement) || el.type !== 'radio' || el.name === '') return true
  const group = [...root.querySelectorAll<HTMLInputElement>('input[type="radio"]:not(:disabled)')].filter(
    (other) => other.name === el.name && other.form === el.form
  )
  const checked = group.find((other) => other.checked)
  return el === (checked ?? group[0])
}

export interface DialogProps {
  title: string
  open: boolean
  onClose(): void
  children?: ReactNode
}

export function Dialog({ title, open, onClose, children }: DialogProps): React.JSX.Element | null {
  if (!open) return null
  return createPortal(
    <DialogBox title={title} onClose={onClose}>
      {children}
    </DialogBox>,
    document.body
  )
}

function DialogBox({ title, onClose, children }: Omit<DialogProps, 'open'>): React.JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useEffect(() => {
    const previous = document.activeElement
    const box = boxRef.current
    if (box) (focusables(box)[0] ?? box).focus()
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    // Ctrl+Tab is no focus move (it switches tabs elsewhere; not under a dialog).
    if (e.key !== 'Tab' || e.ctrlKey || !boxRef.current) return
    const items = focusables(boxRef.current)
    if (items.length === 0) {
      e.preventDefault()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === boxRef.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    // A press on the backdrop must not take the focus out of the dialog.
    <div className="ui-dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && e.preventDefault()}>
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="ui-dialog"
        onKeyDown={onKeyDown}
      >
        <h2 id={titleId} className="ui-dialog-title">
          {title}
        </h2>
        {children}
      </div>
    </div>
  )
}
