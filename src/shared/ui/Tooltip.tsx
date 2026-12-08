// A short text shown under an element while the pointer rests on it or it
// has the keyboard focus. Drawn into <body>, so a toolbar's overflow never
// cuts it off.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './ui.css'

/** How long the pointer has to rest before the tooltip shows, in milliseconds. */
export const TOOLTIP_DELAY_MS = 450
/** Space between the element and its tooltip, and the least space to the window's edge. */
const GAP = 6

export interface TooltipProps {
  text: string
  children: ReactNode
}

export function Tooltip({ text, children }: TooltipProps): React.JSX.Element {
  const anchorRef = useRef<HTMLSpanElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [shown, setShown] = useState(false)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  const id = useId()

  const show = (): void => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setShown(true), TOOLTIP_DELAY_MS)
  }
  const hide = (): void => {
    clearTimeout(timer.current)
    setShown(false)
    setPosition(null)
  }

  // Only a keyboard focus shows the tooltip: a click focuses the button too,
  // right after onMouseDown hid it, and must not bring it back.
  const onFocus = (e: React.FocusEvent): void => {
    let visible = true
    try {
      visible = (e.target as Element).matches(':focus-visible')
    } catch {
      // A browser without :focus-visible: show it, as on any focus.
    }
    if (visible) show()
  }

  useEffect(() => () => clearTimeout(timer.current), [])

  // Centred under the element, kept inside the window.
  useLayoutEffect(() => {
    if (!shown) return
    const anchor = anchorRef.current?.getBoundingClientRect()
    const tip = tipRef.current?.getBoundingClientRect()
    if (!anchor || !tip) return
    const maxLeft = window.innerWidth - tip.width - GAP
    const left = Math.max(GAP, Math.min(maxLeft, anchor.left + anchor.width / 2 - tip.width / 2))
    let top = anchor.bottom + GAP
    if (top + tip.height > window.innerHeight - GAP) top = anchor.top - GAP - tip.height
    setPosition({ left, top })
  }, [shown, text])

  return (
    <span
      ref={anchorRef}
      className="ui-tooltip-anchor"
      onMouseEnter={show}
      onMouseLeave={hide}
      onMouseDown={hide}
      onFocus={onFocus}
      onBlur={hide}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && shown) hide()
      }}
    >
      {children}
      {shown &&
        createPortal(
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            className="ui-tooltip"
            style={position ?? { left: 0, top: 0, visibility: 'hidden' }}
          >
            {text}
          </div>,
          document.body
        )}
    </span>
  )
}
