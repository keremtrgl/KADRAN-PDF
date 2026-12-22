// The panel left of the document: page thumbnails, the table of contents
// when the document has one, and the user's own bookmarks.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDocEditState } from '../annot/EditContext'
import type { OutlineItem } from '../engine/types'
import { useBookmarks } from '../state/bookmarks'
import type { Tab } from '../state/tabs'
import type { RenderQueue } from '../viewer/renderQueue'
import { Bookmarks } from './Bookmarks'
import { Outline } from './Outline'
import { Thumbnails, type ThumbnailsProps } from './Thumbnails'

export interface SidebarProps {
  /** A tab whose document is open (`status: 'ready'`). */
  tab: Tab
  /** Where the thumbnails and the outline come from. */
  renders: RenderQueue
  /** Called with the 0-based page to go to. */
  onGoto(page: number): void
  /** The page organizer of the thumbnails: the selected pages, what may be done, and the actions. */
  organizer: Pick<ThumbnailsProps, 'selection' | 'onSelect' | 'canEdit' | 'disabledReason' | 'canExtract' | 'actions'>
  /**
   * Told whether the thumbnails are the view shown, when the sidebar comes
   * and whenever that changes: a page selection they do not show is not
   * acted on elsewhere (the tools panel).
   */
  onPagesShown?(shown: boolean): void
}

type View = 'pages' | 'outline' | 'bookmarks'

export function Sidebar({ tab, renders, onGoto, organizer, onPagesShown }: SidebarProps): React.JSX.Element {
  const { t } = useTranslation()
  const [view, setView] = useState<View>('pages')
  const [outline, setOutline] = useState<{ docId: string; items: OutlineItem[] } | null>(null)
  const docId = tab.id
  // A new one when the pages moved, went or came: the outline's targets
  // changed, and the bookmarks follow their pages (`origins`).
  const { allRev, origins } = useDocEditState(docId)
  const bookmarks = useBookmarks(tab.path, origins)

  // Cached by the queue: showing the sidebar again does not ask the worker anew.
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    renders.outline(docId, signal).then(
      (items) => {
        if (!signal.aborted) setOutline({ docId, items })
      },
      (error: unknown) => {
        // Gone meanwhile (hidden, or the tab closed): nothing left to show.
        if (signal.aborted || (error as { name?: unknown } | null)?.name === 'AbortError') return
        console.error('The table of contents could not be loaded:', error)
      }
    )
    return () => controller.abort()
  }, [docId, allRev, renders])

  // The contents of another document are never shown, and without any the tab is gone.
  const items = outline?.docId === docId ? outline.items : []
  const shown: View = view === 'outline' && items.length === 0 ? 'pages' : view
  const pagesShown = shown === 'pages'
  useEffect(() => {
    onPagesShown?.(pagesShown)
  }, [pagesShown, onPagesShown])
  const tabProps = (which: View, name: string) => ({
    type: 'button' as const,
    role: 'tab',
    id: `sidebar-tab-${which}`,
    'aria-selected': shown === which,
    'aria-controls': 'sidebar-panel',
    className: shown === which ? 'sidebar-tab sidebar-tab-active' : 'sidebar-tab',
    // In full, should a font of this computer not leave it the room.
    title: name,
    children: name,
    onClick: () => setView(which)
  })

  return (
    <aside className="sidebar" aria-label={t('sidebar.label')}>
      <div role="tablist" className="sidebar-tabs">
        <button {...tabProps('pages', t('sidebar.pages'))} />
        {items.length > 0 && <button {...tabProps('outline', t('sidebar.outline'))} />}
        <button {...tabProps('bookmarks', t('sidebar.bookmarks'))} />
      </div>
      <div role="tabpanel" id="sidebar-panel" aria-labelledby={`sidebar-tab-${shown}`} className="sidebar-panel">
        {shown === 'pages' ? (
          <Thumbnails
            docId={docId}
            pageSizes={tab.info?.pageSizes ?? []}
            rotation={tab.rotation}
            currentPage={tab.currentPage}
            renders={renders}
            onGoto={onGoto}
            {...organizer}
          />
        ) : shown === 'outline' ? (
          <Outline items={items} onGoto={onGoto} />
        ) : (
          <Bookmarks
            items={bookmarks.items}
            pageCount={tab.info?.pageCount ?? 0}
            onGoto={onGoto}
            onRename={bookmarks.rename}
            onRemove={bookmarks.remove}
          />
        )}
      </div>
    </aside>
  )
}
