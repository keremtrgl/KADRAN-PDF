// The strip of page tools above the thumbnails: rotate, delete, insert a
// blank page or the pages of a file, extract. A tool that is off says why
// in its tooltip.
import { FileInput, FileOutput, FilePlus, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../../shared/ui/IconButton'
import type { PageTurn } from '../engine/types'

export interface PageToolsState {
  /** The pages may be changed now (permitted, and no save holds the document). */
  canEdit: boolean
  /** Why they may not, for the tooltips; null when there is nothing to say. */
  disabledReason: string | null
  /** Extracting needs the owner rights (`permissions.owner`). */
  canExtract: boolean
  /** The pages acted on are all the pages: deleting them is off. */
  allTargeted: boolean
}

export interface PageToolbarProps extends PageToolsState {
  onRotate(by: PageTurn): void
  onDelete(): void
  onInsertBlank(): void
  onInsertFile(): void
  onExtract(): void
}

/**
 * Why a page tool is off, or null when it is on: the owner's permission
 * (or a save) first, then what the tool itself needs.
 */
export function offReason(
  tool: 'edit' | 'delete' | 'extract',
  state: PageToolsState,
  t: (key: string) => string
): string | false | null {
  if (tool === 'extract') return state.canExtract ? null : t('pages.disabled.owner')
  if (!state.canEdit) return state.disabledReason ?? false
  return tool === 'delete' && state.allTargeted ? t('pages.keepOne') : null
}

export function PageToolbar({ onRotate, onDelete, onInsertBlank, onInsertFile, onExtract, ...state }: PageToolbarProps): React.JSX.Element {
  const { t } = useTranslation()
  const rootRef = useRef<HTMLDivElement>(null)

  // A focused tool that has just been turned off (the last pages were
  // selected, a save began) leaves the focus in the strip, not on <body>.
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (focused instanceof HTMLButtonElement && focused.disabled && rootRef.current?.contains(focused)) {
      rootRef.current.focus()
    }
  })

  const tool = (kind: 'edit' | 'delete' | 'extract', key: string, icon: typeof RotateCw, onClick: () => void) => {
    const label = t(key)
    const reason = offReason(kind, state, t)
    return (
      <IconButton
        icon={icon}
        label={label}
        tip={reason ? `${label} — ${reason}` : undefined}
        disabled={reason !== null}
        onClick={onClick}
      />
    )
  }

  return (
    <div ref={rootRef} className="page-toolbar" role="group" aria-label={t('pages.toolbar')} tabIndex={-1}>
      {tool('edit', 'pages.rotateLeft', RotateCcw, () => onRotate(270))}
      {tool('edit', 'pages.rotateRight', RotateCw, () => onRotate(90))}
      {tool('delete', 'pages.delete', Trash2, onDelete)}
      {tool('edit', 'pages.insertBlank', FilePlus, onInsertBlank)}
      {tool('edit', 'pages.insertFile', FileInput, onInsertFile)}
      {tool('extract', 'pages.extract.label', FileOutput, onExtract)}
    </div>
  )
}
