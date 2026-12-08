// Asks what to do with unsaved changes before a tab closes, the window
// closes or the app quits: save them, let them go, or stay (see
// state/closeFlow.ts). Esc stays.
import { Component, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'

export interface UnsavedDialogProps {
  /** The documents with unsaved changes, in tab order. */
  names: string[]
  onSave(): void
  onDiscard(): void
  onCancel(): void
}

export function UnsavedDialog({ names, onSave, onDiscard, onCancel }: UnsavedDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <Dialog title={t('unsaved.title')} open onClose={onCancel}>
      {names.length === 1 ? (
        <p className="unsaved-text">{t('unsaved.one', { name: names[0] })}</p>
      ) : (
        <>
          <p className="unsaved-text">{t('unsaved.many')}</p>
          <ul className="unsaved-list">
            {names.map((name, i) => (
              <li key={i}>{name}</li>
            ))}
          </ul>
        </>
      )}
      {/* Windows' order: Save (where the focus starts), Don't save, Cancel. */}
      <div className="dialog-actions">
        <button type="button" className="button button-primary" data-unsaved-choice="save" onClick={onSave}>
          {t('unsaved.save')}
        </button>
        <button type="button" className="button" data-unsaved-choice="discard" onClick={onDiscard}>
          {t('unsaved.discard')}
        </button>
        <button type="button" className="button" data-unsaved-choice="cancel" onClick={onCancel}>
          {t('unsaved.cancel')}
        </button>
      </div>
    </Dialog>
  )
}

/**
 * Wraps the dialog: should it fail to draw, the question is answered as
 * Cancel, never as Discard, so a broken dialog can never let changes go.
 */
export class CancelOnError extends Component<{ onError(): void; children?: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: unknown): void {
    console.error('The unsaved changes dialog failed:', error)
    this.props.onError()
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children
  }
}
