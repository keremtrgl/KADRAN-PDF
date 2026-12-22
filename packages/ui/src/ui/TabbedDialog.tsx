// A modal dialog of several pages: a vertical list of tabs on the left, the
// chosen tab's page on the right. The arrow keys (and Home, End) move
// between the tabs and choose them; Tab goes from the chosen tab into its
// page and never out of the dialog (Dialog keeps it inside); Esc closes.
// Its texts come from the caller.
import { X } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { Dialog } from './Dialog'
import { IconButton } from './IconButton'
import './ui.css'

export interface TabbedDialogTab {
  id: string
  label: string
  /** The tab's page; drawn only while the tab is chosen. */
  render(): ReactNode
}

export interface TabbedDialogProps {
  title: string
  tabs: readonly TabbedDialogTab[]
  /** The tab it opens on; the first one when not given or not there. */
  initial?: string
  /** The name of the close button (an ×). */
  closeLabel: string
  onClose(): void
}

/** The keys that move between the tabs, and how far (Home and End: to an end). */
const MOVES: Record<string, (index: number, count: number) => number> = {
  ArrowDown: (i, n) => (i + 1) % n,
  ArrowRight: (i, n) => (i + 1) % n,
  ArrowUp: (i, n) => (i - 1 + n) % n,
  ArrowLeft: (i, n) => (i - 1 + n) % n,
  Home: () => 0,
  End: (_i, n) => n - 1
}

export function TabbedDialog({ title, tabs, initial, closeLabel, onClose }: TabbedDialogProps): React.JSX.Element {
  const baseId = useId()
  const [chosen, setChosen] = useState(() => (tabs.some((tab) => tab.id === initial) ? initial! : tabs[0]?.id))
  const tabRefs = useRef(new Map<string, HTMLButtonElement>())
  const current = tabs.find((tab) => tab.id === chosen) ?? tabs[0]
  const tabId = (id: string): string => `${baseId}-tab-${id}`
  const panelId = (id: string): string => `${baseId}-panel-${id}`

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const move = MOVES[e.key]
    if (!move || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || !current) return
    e.preventDefault()
    const next = tabs[move(tabs.indexOf(current), tabs.length)]
    setChosen(next.id)
    tabRefs.current.get(next.id)?.focus()
  }

  return (
    <Dialog title={title} open onClose={onClose}>
      <div className="ui-tabbed">
        <div role="tablist" aria-orientation="vertical" aria-label={title} className="ui-tabbed-list" onKeyDown={onKeyDown}>
          {tabs.map((tab) => {
            const selected = tab === current
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  if (el) tabRefs.current.set(tab.id, el)
                  else tabRefs.current.delete(tab.id)
                }}
                type="button"
                role="tab"
                id={tabId(tab.id)}
                aria-selected={selected}
                aria-controls={selected ? panelId(tab.id) : undefined}
                tabIndex={selected ? 0 : -1}
                className="ui-tabbed-tab"
                onClick={() => setChosen(tab.id)}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
        {current && (
          <div role="tabpanel" id={panelId(current.id)} aria-labelledby={tabId(current.id)} className="ui-tabbed-panel">
            {current.render()}
          </div>
        )}
        {/* Last in the Tab order; drawn in the top corner. */}
        <IconButton icon={X} label={closeLabel} className="ui-tabbed-close" onClick={onClose} />
      </div>
    </Dialog>
  )
}
