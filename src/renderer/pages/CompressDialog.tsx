// Compresses the document (as it is now) into a new file [KS-5]: low leaves
// the images alone, medium and high make them JPEGs, smaller ones at high.
// A result no smaller than the file on disk is not written. The open tab
// stays on its file; the message offers to open the new one.
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'
import type { CompressLevel } from '../engine/types'
import { DialogButtons, submitWith, useJob, type PageDialogProps } from './dialogKit'
import { savedNotice, stem } from './pageActions'

const LEVELS: [CompressLevel, string][] = [
  ['low', 'pages.compress.low'],
  ['medium', 'pages.compress.medium'],
  ['high', 'pages.compress.high']
]

export function CompressDialog({ docId, tab, deps, onClose }: PageDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const id = useId()
  const [level, setLevel] = useState<CompressLevel>('medium')
  const { busy, failure, run } = useJob(deps.notify, onClose, 'pages.compress.failed')

  const compress = (): void =>
    run(async () => {
      await deps.model.idle(docId)
      const bytes = await deps.engine.compress(docId, level)
      if (bytes.length >= (tab.stamp?.size ?? Number.POSITIVE_INFINITY)) {
        return { notice: { key: 'pages.compress.noGain' }, done: false }
      }
      const result = await deps.api.saveExport('pdf', t('pages.compress.fileName', { name: stem(tab.name) }), bytes, tab.path)
      const notice = savedNotice(result, 'pages.compress.done')
      return notice && (result.ok ? { notice, open: result.path, done: true } : { notice, done: false })
    })

  return (
    <Dialog title={t('pages.compress.title')} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(compress)}>
        <fieldset className="page-dialog-fieldset">
          <legend>{t('pages.compress.level')}</legend>
          {LEVELS.map(([value, label]) => (
            <label key={value} className="page-dialog-check">
              <input type="radio" name={`${id}-level`} checked={level === value} onChange={() => setLevel(value)} />
              {t(label)}
            </label>
          ))}
        </fieldset>
        <DialogButtons label={t('pages.compress.run')} ready busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}
