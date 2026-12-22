// Converts the document (as it is shown) to a Word file, with the helper
// that comes with the app. An encrypted document is not converted: its
// content never goes to another process. When pages could not be converted,
// it stays open to say which.
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isLocalDrivePath } from '../../shared/util'
import { Dialog } from '../../shared/ui/Dialog'
import { DialogButtons, showWrittenFile, submitWith } from '../pages/dialogKit'
import type { ConvertDialogProps } from './ConvertDialogs'
import { ProgressBar, useConvertJob } from './ProgressBar'
import { exportWord, type Incomplete } from './run'

export function PdfToWordDialog({ docId, tab, deps, onClose }: ConvertDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const { busy, failure, tell, progress, start, stop } = useConvertJob(deps.notify, onClose, 'convert.word.failed')
  // The file was written without some of the pages.
  const [incomplete, setIncomplete] = useState<Incomplete | null>(null)
  const { encrypted } = tab.info
  // The document may get a password, or lose it, while this is open: a running job goes by what it has now.
  const encryptedNow = useRef(encrypted)
  encryptedNow.current = encrypted

  const run = (): void => {
    if (encrypted) return
    const req = { docId, name: tab.name, docPath: tab.path, encrypted: () => encryptedNow.current }
    start(0, async (onProgress, signal) => {
      const outcome = await exportWord(deps, req, onProgress, signal)
      if (outcome.kind !== 'incomplete') return outcome
      setIncomplete(outcome)
      return { kind: 'cancelled', written: 0 }
    })
  }
  const show = (path: string): void =>
    void showWrittenFile(path, { api: deps.api, notify: (key) => tell({ key }) })

  if (incomplete && !busy) {
    const { notice, path } = incomplete
    return (
      <Dialog title={t('convert.word.label')} open onClose={onClose}>
        <MissingPages
          text={t(notice.key, notice.values ?? {})}
          failure={failure && t(failure.key)}
          // Main shows nothing that is not on a local drive.
          onShow={isLocalDrivePath(path) ? () => show(path) : undefined}
          onClose={onClose}
        />
      </Dialog>
    )
  }

  return (
    <Dialog title={t('convert.word.label')} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(run)}>
        <p className="page-dialog-note">{t('convert.word.layoutNote')}</p>
        <p className="page-dialog-problem" role="alert">
          {encrypted ? t('convert.word.encrypted') : ''}
        </p>
        {/* The helper reports nothing until it has analysed every page, which can take minutes. */}
        {progress && <ProgressBar progress={progress} share waiting="convert.word.analysing" onStop={stop} />}
        <DialogButtons label={t('convert.word.run')} ready={!encrypted} busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}

interface MissingPagesProps {
  text: string
  /** Why the file could not be shown. */
  failure: string | null
  /** Shows the file in its folder; not offered without it. */
  onShow?(): void
  onClose(): void
}

/** Says which pages the written file is without. */
function MissingPages({ text, failure, onShow, onClose }: MissingPagesProps): React.JSX.Element {
  const { t } = useTranslation()
  const closeRef = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => closeRef.current?.focus(), [])
  return (
    <div className="page-dialog">
      <p className="page-dialog-text" role="alert">
        {text}
      </p>
      <div className="dialog-actions">
        {failure && (
          <p className="page-dialog-failed" role="alert">
            {failure}
          </p>
        )}
        {onShow && (
          <button type="button" className="button" onClick={onShow}>
            {t('convert.showInFolder')}
          </button>
        )}
        <button ref={closeRef} type="button" className="button button-primary" onClick={onClose}>
          {t('convert.close')}
        </button>
      </div>
    </div>
  )
}
