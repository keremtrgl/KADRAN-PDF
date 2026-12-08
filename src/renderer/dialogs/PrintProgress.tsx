// The small panel shown while a print job runs. While the pages are being
// prepared: how many are drawn, and a way to cancel. Once all are drawn the
// system's print dialog takes over (it has its own Cancel) and then the job
// is sent to the printer; through both the panel only says "Printing". A job
// straight to the printer counts its sheets as they are sent instead, and
// can be cancelled until the last one is; then the printer has the job.
import { useTranslation } from 'react-i18next'
import type { PrintProgress as Progress } from '../printing'

export interface PrintProgressProps {
  progress: Progress
  onCancel(): void
}

export function PrintProgress({ progress, onCancel }: PrintProgressProps): React.JSX.Element {
  const { t } = useTranslation()
  if (progress.sheets && progress.total === 0) {
    return (
      <div className="print-progress" role="group" aria-label={t('toolbar.print')}>
        <span className="print-progress-text">{t('print.starting')}</span>
        <button type="button" className="button" onClick={onCancel}>
          {t('print.cancel')}
        </button>
      </div>
    )
  }
  if (progress.done >= progress.total) {
    return (
      <div className="print-progress" role="group" aria-label={t('toolbar.print')}>
        <span className="print-progress-text">{t('print.printing')}</span>
      </div>
    )
  }
  const text = t(progress.sheets ? 'print.sending' : 'print.preparing', { done: progress.done, total: progress.total })
  return (
    <div className="print-progress" role="group" aria-label={t('toolbar.print')}>
      <span className="print-progress-text">{text}</span>
      <progress className="print-progress-bar" value={progress.done} max={progress.total} aria-label={text} />
      <button type="button" className="button" onClick={onCancel}>
        {t('print.cancel')}
      </button>
    </div>
  )
}
