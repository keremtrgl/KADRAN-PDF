// Offers the unsaved edits found as the app starts (auto-recovery, see
// state/recovery.ts): each document with its folder and when it was last
// edited, to restore or to discard. One that cannot be restored (its file is
// gone or changed or does not answer, or its log is not complete) says why
// and can only be discarded. Esc and Later keep them all for the next start.
import { useTranslation } from 'react-i18next'
import type { RecoveryOffer } from '../../shared/ipc'
import { Dialog } from '../../shared/ui/Dialog'

export interface RecoveryDialogProps {
  offers: RecoveryOffer[]
  /** True while a restore or discard runs: every button waits. */
  busy: boolean
  onRestore(offer: RecoveryOffer): void
  onDiscard(offer: RecoveryOffer): void
  onDiscardAll(): void
  onLater(): void
}

/** The folder of a path, as the row shows it. */
function folderOf(path: string): string {
  return path.slice(0, Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')))
}

const REASONS: Record<NonNullable<RecoveryOffer['reason']>, string> = {
  missing: 'recovery.missing',
  unreachable: 'recovery.unreachable',
  changed: 'recovery.changed',
  truncated: 'recovery.truncated'
}

export function RecoveryDialog({
  offers,
  busy,
  onRestore,
  onDiscard,
  onDiscardAll,
  onLater
}: RecoveryDialogProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <Dialog title={t('recovery.title')} open onClose={onLater}>
      <p className="recovery-text">{t('recovery.intro')}</p>
      <ul className="recovery-list">
        {offers.map((offer) => (
          <li key={offer.id} className="recovery-item" data-recovery-offer={offer.id}>
            <div className="recovery-info">
              <span className="recovery-name">{offer.name}</span>
              <span className="recovery-detail">{folderOf(offer.path)}</span>
              <span className="recovery-detail">{date.format(offer.updatedAt)}</span>
              {offer.reason && <span className="recovery-reason">{t(REASONS[offer.reason])}</span>}
            </div>
            <div className="recovery-actions">
              {offer.applicable && (
                <button
                  type="button"
                  className="button button-primary"
                  data-recovery-choice="restore"
                  disabled={busy}
                  onClick={() => onRestore(offer)}
                >
                  {t('recovery.restore')}
                </button>
              )}
              <button
                type="button"
                className="button"
                data-recovery-choice="discard"
                disabled={busy}
                onClick={() => onDiscard(offer)}
              >
                {t('recovery.discard')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <div className="dialog-actions">
        <button type="button" className="button" data-recovery-choice="discard-all" disabled={busy} onClick={onDiscardAll}>
          {t('recovery.discardAll')}
        </button>
        <button type="button" className="button" data-recovery-choice="later" disabled={busy} onClick={onLater}>
          {t('recovery.later')}
        </button>
      </div>
    </Dialog>
  )
}
