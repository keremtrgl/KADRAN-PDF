// Shown in the content area of a tab whose file could not be opened, and,
// quietly, over a document that had to be repaired to open.
import { CircleAlert, Info, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ICON_STROKE, IconButton } from '../../shared/ui/IconButton'
import type { Tab } from '../state/tabs'

const MESSAGE: Record<NonNullable<Tab['error']>, string> = {
  corrupt: 'error.corrupt',
  'not-found': 'error.notFound',
  'too-large': 'error.tooLarge',
  'read-failed': 'error.readFailed',
  'engine-stopped': 'engine.stopped',
  // Neither should end up here (a path is allowed before it is opened, a
  // password is asked for), but each still needs words.
  'not-allowed': 'error.readFailed',
  'password-required': 'error.corrupt',
  'wrong-password': 'error.corrupt'
}

export interface ErrorBannerProps {
  kind: Tab['error']
  onClose(): void
}

export function ErrorBanner({ kind, onClose }: ErrorBannerProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="error-banner" role="alert">
      <CircleAlert size={22} strokeWidth={ICON_STROKE} aria-hidden="true" className="error-banner-icon" />
      <p className="error-banner-text">{t(MESSAGE[kind ?? 'read-failed'])}</p>
      <button type="button" className="button" onClick={onClose}>
        {t('error.closeTab')}
      </button>
    </div>
  )
}

/** Across the top of the window once the PDF engine has stopped; the rest stays usable. */
export function EngineStoppedBanner({ onRestart }: { onRestart(): void }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="engine-banner" role="alert">
      <CircleAlert size={16} strokeWidth={ICON_STROKE} aria-hidden="true" className="error-banner-icon" />
      <span className="engine-banner-text">{t('engine.stopped')}</span>
      <button type="button" className="button button-primary" onClick={onRestart}>
        {t('engine.restart')}
      </button>
    </div>
  )
}

export function RepairedNote({ onDismiss }: { onDismiss(): void }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="note" role="status">
      <Info size={16} strokeWidth={ICON_STROKE} aria-hidden="true" className="note-icon" />
      <span className="note-text">{t('error.repaired')}</span>
      <IconButton icon={X} label={t('notice.dismiss')} className="note-close" onClick={onDismiss} />
    </div>
  )
}
