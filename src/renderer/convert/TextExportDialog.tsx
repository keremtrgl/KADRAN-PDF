// Saves the text of the document (as it is shown) as a text file.
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'
import { DialogButtons, submitWith } from '../pages/dialogKit'
import type { ConvertDialogProps } from './ConvertDialogs'
import { PagesField, rangesWrong } from './PagesField'
import { choosePages, type PagesChoice } from './pagesChoice'
import { ProgressBar, useConvertJob } from './ProgressBar'
import { exportText } from './run'

/** A job of more pages than this shows its progress and can be stopped. */
const QUIET_PAGES = 20

export function TextExportDialog({ docId, tab, deps, onClose }: ConvertDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const problemId = useId()
  const { pageCount } = tab.info
  const [choice, setChoice] = useState<PagesChoice>({ kind: 'all' })
  const { busy, failure, progress, start, stop } = useConvertJob(deps.notify, onClose, 'convert.text.failed')

  const pages = choosePages(choice, { pageCount, currentPage: tab.currentPage, selected: [] })
  const wrong = rangesWrong(choice, pages)

  const run = (): void => {
    if (!pages) return
    const req = { docId, pages, name: tab.name, docPath: tab.path }
    start(pages.length, (onProgress, signal) => exportText(deps, req, onProgress, signal))
  }

  return (
    <Dialog title={t('convert.text.label')} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(run)}>
        <PagesField
          kinds={[
            ['all', t('convert.text.all')],
            ['ranges', t('pages.split.ranges')]
          ]}
          choice={choice}
          wrong={wrong}
          problemId={problemId}
          onChange={setChoice}
        />
        <p id={problemId} className="page-dialog-problem" role="alert">
          {wrong ? t('pages.split.badRanges', { last: String(pageCount) }) : ''}
        </p>
        {progress && progress.total > QUIET_PAGES && <ProgressBar progress={progress} onStop={stop} />}
        <DialogButtons label={t('convert.text.run')} ready={pages !== null} busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}
