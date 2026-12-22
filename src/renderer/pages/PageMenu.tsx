// The context menu of a thumbnail: the page tools for the pages it was
// opened on. Fixed to the window where it was asked for, kept inside it.
// An item that is off stays in the list (focusable, `aria-disabled`) and
// says why in its tooltip.
import { FileInput, FileOutput, FilePlus, RotateCcw, RotateCw, Trash2, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tooltip } from '../../shared/ui/Tooltip'
import type { PageTurn } from '../engine/types'
import { offReason, type PageToolsState } from './PageToolbar'

export interface PageMenuProps extends PageToolsState {
  /** Where it was asked for, in window coordinates. */
  at: { x: number; y: number }
  onRotate(by: PageTurn): void
  onDelete(): void
  onInsertBlank(where: 'before' | 'after'): void
  onInsertFile(): void
  onExtract(): void
  /** Closes it; `refocus`: the focus goes back to where it was opened (Esc, a choice). */
  onClose(refocus: boolean): void
}

interface Item {
  key: string
  icon: LucideIcon
  kind: 'edit' | 'delete' | 'extract'
  run(): void
}

export function PageMenu({
  at,
  onRotate,
  onDelete,
  onInsertBlank,
  onInsertFile,
  onExtract,
  onClose,
  ...state
}: PageMenuProps): React.JSX.Element {
  const { t } = useTranslation()
  const menuRef = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  const items: Item[] = [
    { key: 'pages.rotateLeft', icon: RotateCcw, kind: 'edit', run: () => onRotate(270) },
    { key: 'pages.rotateRight', icon: RotateCw, kind: 'edit', run: () => onRotate(90) },
    { key: 'pages.delete', icon: Trash2, kind: 'delete', run: onDelete },
    { key: 'pages.insertBefore', icon: FilePlus, kind: 'edit', run: () => onInsertBlank('before') },
    { key: 'pages.insertAfter', icon: FilePlus, kind: 'edit', run: () => onInsertBlank('after') },
    { key: 'pages.insertFileMenu', icon: FileInput, kind: 'edit', run: onInsertFile },
    { key: 'pages.extract.selected', icon: FileOutput, kind: 'extract', run: onExtract }
  ]

  const entries = (): HTMLElement[] => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]

  // Kept inside the window (measured while hidden).
  useLayoutEffect(() => {
    const box = menuRef.current?.getBoundingClientRect()
    const width = box?.width ?? 0
    const height = box?.height ?? 0
    setPlace({
      left: Math.max(0, Math.min(at.x, window.innerWidth - width)),
      top: Math.max(0, Math.min(at.y, window.innerHeight - height))
    })
  }, [at.x, at.y])

  // Then, once it is shown, the first item takes the focus: Chromium does
  // not focus an element that is still hidden.
  const placed = place !== null
  useLayoutEffect(() => {
    if (placed) entries()[0]?.focus()
  }, [placed])

  useEffect(() => {
    const onPointerDown = (e: PointerEvent): void => {
      if (!menuRef.current?.contains(e.target as Node)) closeRef.current(false)
    }
    const onBlur = (): void => closeRef.current(false)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const all = entries()
    const index = all.indexOf(document.activeElement as HTMLElement)
    const move = (to: number): void => {
      e.preventDefault()
      all[(to + all.length) % all.length]?.focus()
    }
    if (e.key === 'ArrowDown') move(index + 1)
    else if (e.key === 'ArrowUp') move(index - 1)
    else if (e.key === 'Home') move(0)
    else if (e.key === 'End') move(all.length - 1)
    else if (e.key === 'Escape') {
      // Handled here: the window's Esc (back to the select tool) does not run.
      e.preventDefault()
      e.stopPropagation()
      onClose(true)
    } else if (e.key === 'Tab') {
      e.preventDefault()
      onClose(true)
    }
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={t('pages.menu')}
      className="menu-list page-menu"
      style={place ?? { left: at.x, top: at.y, visibility: 'hidden' }}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map(({ key, icon: Icon, kind, run }) => {
        const reason = offReason(kind, state, t)
        const item = (
          <button
            key={key}
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="menu-item"
            aria-disabled={reason !== null || undefined}
            onClick={() => {
              if (reason !== null) return
              onClose(true)
              run()
            }}
          >
            <span className="page-menu-icon" aria-hidden="true">
              <Icon size={16} strokeWidth={1.75} />
            </span>
            {t(key)}
          </button>
        )
        return reason ? (
          <Tooltip key={key} text={reason}>
            {item}
          </Tooltip>
        ) : (
          item
        )
      })}
    </div>
  )
}
