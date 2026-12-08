// "Report a bug": the user describes what happened, sees the diagnostic text
// main wrote (paths, names, e-mail addresses and file names hidden), and
// copies or saves both. Nothing is sent: the program has no address to send
// to, and the support page button shows only once BRAND.supportUrl has one.
// Loaded lazily, as the dialog opens.
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BRAND } from '../../shared/brand'
import type { Api, ReportSpeech } from '../../shared/ipc'
import { Dialog } from '../../shared/ui/Dialog'
import { textFileBytes } from '../convert/textFile'
import { recentErrors } from './errorLog'
import './report.css'

/** The longest description kept, in characters. */
export const MAX_DESCRIPTION = 5000

export type ReportApi = Pick<Api, 'bugReport' | 'copyText' | 'saveExport' | 'openSupportPage'>

export interface ReportDialogProps {
  api: ReportApi
  /** BRAND.supportUrl: with an address, a button opens it (and sends nothing). */
  supportUrl: string | null
  /** How many documents are open (their names never go into the report). */
  openDocuments: number
  /** The read-aloud engine in use; 'unknown' when reading was not set up. */
  speech?: ReportSpeech
  onClose(): void
}

export default function ReportDialog({
  api,
  supportUrl,
  openDocuments,
  speech = 'unknown',
  onClose
}: ReportDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const descriptionId = useId()
  const reportId = useId()
  const hintId = useId()
  const [description, setDescription] = useState('')
  /** null while main writes it; '' when it could not. */
  const [report, setReport] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    api
      .bugReport({ log: recentErrors(), openDocuments, speech })
      .catch((error: unknown) => {
        console.error('The bug report could not be made:', error)
        return ''
      })
      .then((text) => {
        if (mounted.current) setReport(text)
      })
    return () => {
      mounted.current = false
    }
    // The report is made once, as the dialog opens.
  }, [])

  /** What the user passes on: their description, then the report. */
  const text = (): string => {
    const said = description.trim().slice(0, MAX_DESCRIPTION)
    const parts = [said ? `${t('report.whatHappened')}\n${said}` : '', report ?? '']
    return parts.filter((part) => part !== '').join('\n\n')
  }
  const ready = report !== null && (report !== '' || description.trim() !== '')

  const settle = (message: string): void => {
    if (mounted.current) setStatus(message)
  }

  const copy = async (): Promise<void> => {
    setStatus('')
    const ok = await api.copyText(text()).catch(() => false)
    settle(t(ok ? 'report.copied' : 'report.copyFailed'))
  }

  const save = async (): Promise<void> => {
    setStatus('')
    try {
      const result = await api.saveExport('txt', t('report.fileName'), textFileBytes([text()]), '')
      if (result.ok) settle(t('report.saved'))
      else if (result.reason !== 'cancelled') settle(t('report.saveFailed'))
    } catch (error) {
      console.error('The bug report could not be saved:', error)
      settle(t('report.saveFailed'))
    }
  }

  const openPage = async (): Promise<void> => {
    setStatus('')
    const ok = await api.openSupportPage().catch(() => false)
    if (!ok) settle(t('report.openFailed'))
  }

  const shown = report === null ? t('report.loading') : report === '' ? t('report.failed') : report

  return (
    <Dialog title={t('report.title')} open onClose={onClose}>
      <div className="report-dialog">
        <p className="report-dialog-text">{t('report.intro')}</p>
        <div className="report-dialog-field">
          <label htmlFor={descriptionId}>{t('report.whatHappened')}</label>
          <textarea
            id={descriptionId}
            className="report-dialog-box"
            rows={4}
            maxLength={MAX_DESCRIPTION}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="report-dialog-field">
          <label htmlFor={reportId}>{t('report.report')}</label>
          <textarea
            id={reportId}
            className="report-dialog-box report-dialog-diagnostics"
            rows={8}
            readOnly
            value={shown}
            aria-describedby={hintId}
            aria-busy={report === null || undefined}
          />
          <p id={hintId} className="report-dialog-note">
            {t('report.reportHint')}
          </p>
        </div>
        <p className="report-dialog-sent">{t('report.nothingSent', { product: BRAND.productName })}</p>
        <div className="dialog-actions report-dialog-actions">
          <span className="report-dialog-status" role="status">
            {status}
          </span>
          {supportUrl !== null && (
            <button type="button" className="button" onClick={() => void openPage()}>
              {t('report.openPage')}
            </button>
          )}
          <button type="button" className="button" disabled={!ready} onClick={() => void copy()}>
            {t('report.copy')}
          </button>
          <button type="button" className="button" disabled={!ready} onClick={() => void save()}>
            {t('report.save')}
          </button>
          <button type="button" className="button button-primary" onClick={onClose}>
            {t('report.close')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
