// The context menu of a tab: show its file in its folder, copy its path.
// It acts on the tab it was opened on, which it does not make active.
// Fixed to the window where it was asked for, kept inside it; the same
// keys as the thumbnails' menu (pages/PageMenu.tsx).
import { Copy, FolderSearch, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

export interface TabMenuProps {
  /** The tab's name: the menu's accessible name. */
  name: string
  /** Where it was asked for, in window coordinates. */
  at: { x: number; y: number }
  /** Shows the file in its folder; without it (a file on a network share) there is no such item. */
  onShowInFolder?(): void
  onCopyPath(): void
  /** Closes it; `refocus`: the focus goes back to the tab (Esc, Tab, a choice). */
  onClose(refocus: boolean): void
}

export function TabMenu({ name, at, onShowInFolder, onCopyPath, onClose }: TabMenuProps): React.JSX.Element {
  const { t } = useTranslation()
  const menuRef = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  const items: { label: string; icon: LucideIcon; run(): void }[] = [
    ...(onShowInFolder ? [{ label: t('convert.showInFolder'), icon: FolderSearch, run: onShowInFolder }] : []),
    { label: t('tabs.copyPath'), icon: Copy, run: onCopyPath }
  ]

  const entries = (): HTMLElement[] => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]

  // Kept inside the window, measured while it is still hidden.
  useLayoutEffect(() => {
    const box = menuRef.current?.getBoundingClientRect()
    setPlace({
      left: Math.max(0, Math.min(at.x, window.innerWidth - (box?.width ?? 0))),
      top: Math.max(0, Math.min(at.y, window.innerHeight - (box?.height ?? 0)))
    })
  }, [at.x, at.y])

  // Then the first item takes the focus: only once the menu is shown, as a
  // hidden element (visibility: hidden) cannot take it.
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
      // Handled here: the window's Esc (leaving full screen) does not run.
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
      aria-label={name}
      className="menu-list page-menu"
      style={place ?? { left: at.x, top: at.y, visibility: 'hidden' }}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map(({ label, icon: Icon, run }) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          tabIndex={-1}
          className="menu-item"
          onClick={() => {
            onClose(true)
            run()
          }}
        >
          <span className="page-menu-icon" aria-hidden="true">
            <Icon size={16} strokeWidth={1.75} />
          </span>
          {label}
        </button>
      ))}
    </div>
  )
}
