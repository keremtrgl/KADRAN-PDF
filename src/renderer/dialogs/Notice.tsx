// A short message at the bottom of the window that goes away by itself,
// e.g. after dropping files that are not PDFs. It may offer one action
// (opening the file just written, say), which also dismisses it. A sticky
// one (something the user must not miss) stays until it is dismissed.
import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../../shared/ui/IconButton'

export const NOTICE_MS = 4000
/** A message with an action stays longer: there is something to do with it. */
export const NOTICE_ACTION_MS = 8000

export interface NoticeAction {
  label: string
  run(): void
}

export interface NoticeProps {
  text: string
  action?: NoticeAction
  /** Stays until dismissed instead of going away by itself. */
  sticky?: boolean
  onDismiss(): void
}

/** A notice waiting to be shown or shown now; `id` is its `key`. */
export interface QueuedNotice {
  id: number
  text: string
  action?: NoticeAction
  sticky?: boolean
  /** What it is about, when a later message about the same makes it out of date. */
  topic?: string
}

/**
 * The notices to show, the first one now, after `next` came: a new notice
 * replaces one that goes away by itself, but never a sticky one, which
 * stays in front until dismissed (the others wait behind it, only the
 * latest one that goes away by itself). One of the same topic takes the
 * place of the earlier one, sticky or not.
 */
export function queueNotice(all: readonly QueuedNotice[], next: QueuedNotice): QueuedNotice[] {
  const queue = all.filter((n) => next.topic === undefined || n.topic !== next.topic)
  const sticky = queue.filter((n) => n.sticky)
  if (next.sticky) return [...sticky, next, ...queue.filter((n) => !n.sticky)]
  return [...sticky, next]
}

/**
 * Give it a new `key` for a new message, so its time starts again. It stays
 * while the pointer is over it or the focus is in it (its buttons can be
 * reached), and gets its whole time again once both have left.
 */
export function Notice({ text, action, sticky = false, onDismiss }: NoticeProps): React.JSX.Element {
  const { t } = useTranslation()
  const ms = action ? NOTICE_ACTION_MS : NOTICE_MS
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const held = hovered || focused
  useEffect(() => {
    if (held || sticky) return
    const timer = setTimeout(onDismiss, ms)
    return () => clearTimeout(timer)
  }, [onDismiss, ms, held, sticky])
  return (
    <div
      className="notice"
      role="status"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false)
      }}
    >
      <span className="notice-text">{text}</span>
      {action && (
        <button
          type="button"
          className="button notice-action"
          onClick={() => {
            onDismiss()
            action.run()
          }}
        >
          {action.label}
        </button>
      )}
      <IconButton icon={X} label={t('notice.dismiss')} className="note-close" onClick={onDismiss} />
    </div>
  )
}
