// One tab per open document: its name and a close button. The middle mouse
// button closes a tab too; a right click (or the menu key) opens its menu
// (TabMenu.tsx). Tabs cannot be reordered (not in this plan).
import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ICON_STROKE } from '../../shared/ui/IconButton'
import { Tooltip } from '../../shared/ui/Tooltip'
import type { Tab } from '../state/tabs'
import { isLocalDrivePath } from '../../shared/util'
import { TabMenu } from './TabMenu'

export interface TabBarProps {
  tabs: Tab[]
  activeId: string | null
  /** The tab shown side by side with the active one, if any. */
  besideId?: string | null
  /** True for a tab whose document has unsaved changes. */
  isDirty?(id: string): boolean
  onActivate(id: string): void
  onClose(id: string): void
  /** Shows the tab's file in its folder; without it (and `onCopyPath`) a tab has no menu. */
  onShowInFolder?(id: string): void
  /** Puts the tab's file path on the clipboard. */
  onCopyPath?(id: string): void
}

export function TabBar({
  tabs,
  activeId,
  besideId = null,
  isDirty,
  onActivate,
  onClose,
  onShowInFolder,
  onCopyPath
}: TabBarProps): React.JSX.Element {
  const { t } = useTranslation()
  const barRef = useRef<HTMLDivElement>(null)
  // The tab whose menu is open, where it was asked for, the element that had
  // the focus, and the tabs then: a menu stands where it was opened, so it
  // goes once the tabs change under it (Ctrl+Tab, a tab closed).
  const [menu, setMenu] = useState<{
    id: string
    x: number
    y: number
    from: HTMLElement
    tabsKey: string
    activeId: string | null
  } | null>(null)
  const tabsKey = tabs.map((tab) => tab.id).join('\n')
  const stale = menu !== null && (menu.tabsKey !== tabsKey || menu.activeId !== activeId)
  const menuTab = menu && !stale ? tabs.find((tab) => tab.id === menu.id) : undefined

  const closeMenu = (refocus: boolean): void => {
    if (!menu) return
    setMenu(null)
    if (refocus && menu.from.isConnected) menu.from.focus()
  }

  // A stale menu is not shown; the focus it had goes back to its tab.
  useEffect(() => {
    if (!stale) return
    setMenu(null)
    if (document.activeElement === document.body && menu.from.isConnected) menu.from.focus()
  }, [stale, menu])

  // Nor after the window is resized: the tab may be elsewhere now.
  useEffect(() => {
    if (!menu) return
    const from = menu.from
    const onResize = (): void => {
      setMenu(null)
      if (from.isConnected) from.focus()
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [menu])

  const onContextMenu = (id: string, e: React.MouseEvent<HTMLElement>): void => {
    if (!onShowInFolder || !onCopyPath) return
    e.preventDefault()
    // From the keyboard (the menu key, Shift+F10) there is no pointer: under the tab's name.
    const box = e.currentTarget.getBoundingClientRect()
    const fromKeys = e.clientX === 0 && e.clientY === 0
    setMenu({
      id,
      x: fromKeys ? box.left : e.clientX,
      y: fromKeys ? box.bottom : e.clientY,
      from: e.currentTarget,
      tabsKey,
      activeId
    })
  }

  // The active tab is scrolled into the bar's view (Ctrl+Tab, a new tab).
  useLayoutEffect(() => {
    const bar = barRef.current
    const tab = bar?.querySelector<HTMLElement>('.tab-active')
    if (!bar || !tab) return
    const barBox = bar.getBoundingClientRect()
    const tabBox = tab.getBoundingClientRect()
    if (tabBox.left < barBox.left) bar.scrollLeft -= barBox.left - tabBox.left
    else if (tabBox.right > barBox.right) bar.scrollLeft += tabBox.right - barBox.right
  }, [activeId, tabs.length])

  // The bar has no scroll bar: a vertical wheel over it scrolls it sideways.
  useEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const onWheel = (e: WheelEvent): void => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || bar.scrollWidth <= bar.clientWidth) return
      e.preventDefault()
      bar.scrollLeft += e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 40 : e.deltaY
    }
    bar.addEventListener('wheel', onWheel, { passive: false })
    return () => bar.removeEventListener('wheel', onWheel)
  }, [])

  // Left and right move between the tabs, as in every tab list.
  const onKeyDown = (e: React.KeyboardEvent, index: number): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const to = tabs[(index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
    onActivate(to.id)
    document.getElementById(`tab-${to.id}`)?.focus()
  }

  return (
    <>
      <div ref={barRef} className="tabbar" role="tablist" aria-label={t('tabs.list')}>
        {tabs.map((tab, index) => {
          const active = tab.id === activeId
          const dirty = isDirty?.(tab.id) ?? false
          const beside = tab.id === besideId && !active
          return (
            <div
              key={tab.id}
              role="presentation"
              className={active ? 'tab tab-active' : 'tab'}
              // The middle button would start auto-scrolling otherwise.
              onMouseDown={(e) => e.button === 1 && e.preventDefault()}
              onAuxClick={(e) => e.button === 1 && onClose(tab.id)}
            >
              <Tooltip text={tab.path}>
                <div
                  id={`tab-${tab.id}`}
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  className="tab-name"
                  aria-label={dirty ? t('tabs.unsavedName', { name: tab.name }) : undefined}
                  data-dirty={dirty ? '' : undefined}
                  data-beside={beside ? '' : undefined}
                  aria-description={beside ? t('split.beside') : undefined}
                  onClick={() => onActivate(tab.id)}
                  onKeyDown={(e) => onKeyDown(e, index)}
                  onContextMenu={(e) => onContextMenu(tab.id, e)}
                >
                  {dirty && (
                    <span className="tab-dirty" aria-hidden="true">
                      {'\u2022 '}
                    </span>
                  )}
                  {tab.name}
                </div>
              </Tooltip>
              <button
                type="button"
                className="tab-close"
                aria-label={t('tabs.closeNamed', { name: tab.name })}
                tabIndex={active ? 0 : -1}
                onClick={() => onClose(tab.id)}
              >
                <X size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
      {/* Beside the tab list, not in it: a menu is no part of a tab list. */}
      {menu && menuTab && onShowInFolder && onCopyPath && (
        <TabMenu
          name={menuTab.name}
          at={menu}
          // Not for a file on a network share, as the other "Show" actions
          // (pages/dialogKit.tsx): the main process shows only local files.
          onShowInFolder={isLocalDrivePath(menuTab.path) ? () => onShowInFolder(menuTab.id) : undefined}
          onCopyPath={() => onCopyPath(menuTab.id)}
          onClose={closeMenu}
        />
      )}
    </>
  )
}
