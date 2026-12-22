// Extracting pages of an encrypted document: the new file has no password
// unless the user gives it one here [KS-4]. (From any other document the
// pages are extracted at once, see pageActions.ts.)
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'
import { DialogButtons, submitWith, useJob, type PageDialogProps } from './dialogKit'
import { savedNotice, stem } from './pageActions'
import { ProtectOutput, type OutputProtection } from './ProtectFields'
import { formatRanges } from './ranges'

export interface ExtractDialogProps extends PageDialogProps {
  /** Strictly ascending. */
  pages: number[]
}

export function ExtractDialog({ docId, pages, tab, deps, onClose }: ExtractDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const [protection, setProtection] = useState<OutputProtection>(null)
  const { busy, failure, run } = useJob(deps.notify, onClose, 'pages.extract.failed')
  const ready = protection !== 'incomplete'

  const extract = (): void =>
    run(async () => {
      if (protection === 'incomplete') return null
      await deps.model.idle(docId)
      const bytes = await deps.engine.extract(docId, pages, protection)
      const result = await deps.api.saveExport('pdf', t('pages.extract.fileName', { name: stem(tab.name) }), bytes, tab.path)
      const notice = savedNotice(result, 'pages.extract.done')
      return notice && (result.ok ? { notice, open: result.path, done: true } : { notice, done: false })
    })

  return (
    <Dialog title={t('pages.extract.label')} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(() => ready && extract())}>
        <p className="page-dialog-text">{t('pages.extract.which', { pages: formatRanges(pages) })}</p>
        <ProtectOutput onChange={setProtection} />
        <DialogButtons label={t('pages.extract.run')} ready={ready} busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}
