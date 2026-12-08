// The document's table of contents as a tree whose branches open and close.
// An entry with a page goes there when clicked; one without (page === null)
// is shown but cannot be clicked.
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { OutlineItem } from '../engine/types'

/** Indent per level of the tree, in CSS pixels. */
const INDENT = 14

export interface OutlineProps {
  items: OutlineItem[]
  /** Called with the 0-based page of the clicked entry. */
  onGoto(page: number): void
}

export function Outline({ items, onGoto }: OutlineProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <ul role="tree" aria-label={t('sidebar.outline')} className="outline">
      {items.map((item, i) => (
        <OutlineNode key={i} item={item} level={1} onGoto={onGoto} />
      ))}
    </ul>
  )
}

function OutlineNode({ item, level, onGoto }: { item: OutlineItem; level: number; onGoto(page: number): void }): React.JSX.Element {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const branch = item.children.length > 0
  const { page } = item
  const Chevron = open ? ChevronDown : ChevronRight

  return (
    <li role="treeitem" aria-label={item.title} aria-level={level} aria-expanded={branch ? open : undefined}>
      <div className="outline-row" style={{ paddingLeft: (level - 1) * INDENT }}>
        {branch ? (
          <button
            type="button"
            className="outline-toggle"
            aria-label={open ? t('sidebar.collapse') : t('sidebar.expand')}
            onClick={() => setOpen((was) => !was)}
          >
            <Chevron size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : (
          <span className="outline-toggle" aria-hidden="true" />
        )}
        {page !== null ? (
          <button type="button" className="outline-title" title={item.title} onClick={() => onGoto(page)}>
            {item.title}
          </button>
        ) : (
          <span className="outline-title outline-title-inert" title={item.title}>
            {item.title}
          </span>
        )}
      </div>
      {branch && open && (
        <ul role="group" className="outline">
          {item.children.map((child, i) => (
            <OutlineNode key={i} item={child} level={level + 1} onGoto={onGoto} />
          ))}
        </ul>
      )}
    </li>
  )
}
