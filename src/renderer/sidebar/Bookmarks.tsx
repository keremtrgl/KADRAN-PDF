// The personal bookmarks of the document: "Page N — label", a click goes
// there. A double click or F2 renames one in place, × removes it. A
// bookmark on a page the document no longer has (the file changed) is kept
// but cannot be clicked. Labels are the user's own text: shown as text only.
// An empty label is the default one, "Page N" in the language shown now.
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_BOOKMARK_LABEL, type Bookmark } from '../../shared/ipc'

export interface BookmarksProps {
  items: Bookmark[]
  pageCount: number
  /** Called with the 0-based page of the clicked bookmark. */
  onGoto(page: number): void
  /** `label` is trimmed; '' stands for the default label. */
  onRename(id: string, label: string): void
  onRemove(id: string): void
}

export function Bookmarks({ items, pageCount, onGoto, onRename, onRemove }: BookmarksProps): React.JSX.Element {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<string | null>(null)
  const list = useRef<HTMLUListElement>(null)
  // The row a rename ended on with Enter or Esc gets the focus back.
  const refocus = useRef<string | null>(null)
  useEffect(() => {
    if (editing !== null || refocus.current === null) return
    const id = refocus.current
    refocus.current = null
    const rows = list.current?.querySelectorAll<HTMLElement>('[data-bookmark]') ?? []
    Array.from(rows)
      .find((row) => row.dataset['bookmark'] === id)
      ?.focus()
  }, [editing])

  if (items.length === 0) {
    return <p className="bookmarks-empty">{t('bookmarks.empty')}</p>
  }

  return (
    <ul ref={list} className="bookmarks" aria-label={t('sidebar.bookmarks')}>
      {items.map((b) => {
        const pageText = t('bookmarks.defaultLabel', { page: b.page + 1 })
        const text = b.label === '' || b.label === pageText ? pageText : t('bookmarks.row', { page: b.page + 1, label: b.label })
        const missing = b.page >= pageCount
        return (
          <li key={b.id} className="bookmark-row">
            {editing === b.id ? (
              <RenameField
                initial={b.label === '' ? pageText : b.label}
                onDone={(label, byKey) => {
                  if (byKey) refocus.current = b.id
                  setEditing(null)
                  if (label === null) return
                  const trimmed = label.trim()
                  const next = trimmed === pageText ? '' : trimmed
                  if (next !== b.label) onRename(b.id, next)
                }}
              />
            ) : (
              <button
                type="button"
                className="bookmark-title"
                data-bookmark={b.id}
                title={missing ? t('bookmarks.pageMissing') : text}
                aria-disabled={missing || undefined}
                onClick={() => {
                  if (!missing) onGoto(b.page)
                }}
                onDoubleClick={() => setEditing(b.id)}
                onKeyDown={(e) => {
                  if (e.key === 'F2') {
                    e.preventDefault()
                    setEditing(b.id)
                  }
                }}
              >
                {text}
              </button>
            )}
            <button
              type="button"
              className="bookmark-remove"
              aria-label={t('bookmarks.remove', { label: text })}
              title={t('bookmarks.remove', { label: text })}
              onClick={() => onRemove(b.id)}
            >
              <X size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The in-place name field: Enter or leaving it keeps the name, Esc drops the
 * change (null). `byKey` is true for Enter and Esc.
 */
function RenameField({
  initial,
  onDone
}: {
  initial: string
  onDone(label: string | null, byKey: boolean): void
}): React.JSX.Element {
  const { t } = useTranslation()
  const [value, setValue] = useState(initial)
  const [done, setDone] = useState(false)
  const finish = (label: string | null, byKey = false): void => {
    if (done) return
    setDone(true)
    onDone(label, byKey)
  }
  return (
    <input
      className="bookmark-field"
      aria-label={t('bookmarks.name')}
      value={value}
      maxLength={MAX_BOOKMARK_LABEL}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setValue(e.currentTarget.value)}
      onBlur={() => finish(value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          finish(value, true)
        } else if (e.key === 'Escape') {
          // Esc ends the rename only: not full screen, not the editing tool.
          e.preventDefault()
          e.stopPropagation()
          finish(null, true)
        }
      }}
    />
  )
}
