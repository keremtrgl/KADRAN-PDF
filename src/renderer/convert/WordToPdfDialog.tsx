// Makes a PDF of a Word file with the Word or LibreOffice on this computer,
// and opens it in a tab. The main process asks for both files and keeps
// their paths. A file that is downloaded, or refers to addresses outside
// itself, is converted only once the user agreed.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { OfficeConverters } from '../../shared/ipc'
import { Dialog } from '../../shared/ui/Dialog'
import { DialogButtons, submitWith } from '../pages/dialogKit'
import type { FreeDialogProps } from './ConvertDialogs'
import { ProgressBar, useConvertJob } from './ProgressBar'
import { convertWordFile, type HeldReason } from './run'

/** What converts, or that nothing does; '' until it is known. */
function howKey(found: OfficeConverters | null): string {
  if (!found) return ''
  if (found.word) return 'convert.wordToPdf.viaWord'
  return found.libreOffice ? 'convert.wordToPdf.viaLibreOffice' : 'convert.wordToPdf.none'
}

export function WordToPdfDialog({ deps, onClose }: FreeDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  // Null until it is known.
  const [found, setFound] = useState<OfficeConverters | null>(null)
  // Why main holds a file: the user is asked about it.
  const [asking, setAsking] = useState<HeldReason | null>(null)
  const { busy, failure, tell, progress, start, stop } = useConvertJob(deps.notify, onClose, 'convert.wordToPdf.failed', 'open')

  useEffect(() => {
    let here = true
    deps.api.officeConverters().then(
      (answer) => {
        if (here) setFound(answer)
      },
      (error: unknown) => {
        console.error('The programs that convert Word files could not be looked up:', error)
        if (!here) return
        deps.notify({ key: 'convert.wordToPdf.failed' })
        onClose()
      }
    )
    return () => {
      here = false
    }
  }, [deps, onClose])

  const convert = (confirmed: boolean): void => {
    setAsking(null)
    start(0, async (_onProgress, signal) => {
      const outcome = await convertWordFile(deps, confirmed, signal)
      if (outcome.kind !== 'from-internet' && outcome.kind !== 'remote-content') return outcome
      setAsking(outcome.kind)
      return { kind: 'cancelled', written: 0 }
    })
  }
  const download = (): void => {
    deps.api
      .openLibreOfficeDownload()
      .catch((error: unknown) => {
        console.error('The download page could not be opened:', error)
        return false
      })
      .then((opened) => {
        if (!opened) tell({ key: 'convert.wordToPdf.downloadFailed' })
      })
  }

  const none = found !== null && !found.word && !found.libreOffice
  const run = (): void => {
    if (none) download()
    else if (found) convert(false)
  }
  const how = howKey(found)

  return (
    <Dialog title={t('convert.wordToPdf.label')} open onClose={busy ? () => {} : onClose}>
      {asking && !busy ? (
        <Held reason={asking} onConvert={() => convert(true)} onCancel={onClose} />
      ) : (
        <form className="page-dialog" onSubmit={submitWith(run)}>
          <p className="page-dialog-text" role="status">
            {how && t(how)}
          </p>
          {progress && <ProgressBar progress={progress} onStop={stop} />}
          <DialogButtons
            label={t(none ? 'convert.wordToPdf.download' : 'convert.wordToPdf.choose')}
            ready={found !== null}
            busy={busy}
            failure={failure}
            onCancel={onClose}
          />
        </form>
      )}
    </Dialog>
  )
}

interface HeldProps {
  reason: HeldReason
  onConvert(): void
  onCancel(): void
}

/** Asks whether a held file is to be converted. Cancel is what Enter presses. */
function Held({ reason, onConvert, onCancel }: HeldProps): React.JSX.Element {
  const { t } = useTranslation()
  const cancelRef = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => cancelRef.current?.focus(), [])
  return (
    <div className="page-dialog">
      <p className="page-dialog-text" role="alert">
        {t(`convert.wordToPdf.${reason}`)}
      </p>
      <div className="dialog-actions">
        <button ref={cancelRef} type="button" className="button button-primary" onClick={onCancel}>
          {t('pages.cancel')}
        </button>
        <button type="button" className="button" onClick={onConvert}>
          {t('convert.wordToPdf.convertAnyway')}
        </button>
      </div>
    </div>
  )
}
