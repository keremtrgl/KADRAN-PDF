// One tab per open document: its name and a close button. The middle mouse
// button closes a tab too. Tabs cannot be reordered (not in this plan).
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ICON_STROKE } from '../../shared/ui/IconButton'
import { Tooltip } from '../../shared/ui/Tooltip'
import type { Tab } from '../state/tabs'

export interface TabBarProps {
  tabs: Tab[]
  activeId: string | null
  /** The tab shown side by side with the active one, if any. */
  besideId?: string | null
  /** True for a tab whose document has unsaved changes. */
  isDirty?(id: string): boolean
  onActivate(id: string): void
  onClose(id: string): void
}

export function TabBar({ tabs, activeId, besideId = null, isDirty, onActivate, onClose }: TabBarProps): React.JSX.Element {
  const { t } = useTranslation()

  // Left and right move between the tabs, as in every tab list.
  const onKeyDown = (e: React.KeyboardEvent, index: number): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const to = tabs[(index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
    onActivate(to.id)
    document.getElementById(`tab-${to.id}`)?.focus()
  }

  return (
    <div className="tabbar" role="tablist" aria-label={t('tabs.list')}>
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
  )
}
