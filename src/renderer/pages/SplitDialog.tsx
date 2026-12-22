// Splits the document (as it is now) into new files, saved in a folder the
// user chooses as "<name> - <n>.pdf": by page ranges, one file per page, or
// so many pages per file. The open document never changes.
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'
import { DialogButtons, submitWith, useJob, type PageDialogProps } from './dialogKit'
import { stem } from './pageActions'
import { ProtectOutput, type OutputProtection } from './ProtectFields'
import { splitGroups } from './ranges'

type Kind = 'ranges' | 'every' | 'chunks'

const KINDS: [Kind, string][] = [
  ['ranges', 'pages.split.byRanges'],
  ['every', 'pages.split.every'],
  ['chunks', 'pages.split.chunks']
]

export function SplitDialog({ docId, tab, deps, onClose }: PageDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const id = useId()
  const count = tab.info.pageCount
  const [kind, setKind] = useState<Kind>('ranges')
  const [text, setText] = useState('')
  const [size, setSize] = useState('2')
  const [protection, setProtection] = useState<OutputProtection>(null)
  const { busy, failure, run } = useJob(deps.notify, onClose, 'pages.split.failed')

  const mode = kind === 'ranges' ? { kind, text } : kind === 'chunks' ? { kind, size: Number(size.trim() || Number.NaN) } : { kind }
  const groups = splitGroups(mode, count)
  // Said only once something was typed.
  const rangesWrong = kind === 'ranges' && text.trim() !== '' && groups === null
  const sizeWrong = kind === 'chunks' && groups === null
  const ready = groups !== null && protection !== 'incomplete'

  const split = (): void =>
    run(async () => {
      if (!groups || protection === 'incomplete') return null
      await deps.model.idle(docId)
      const parts = await deps.engine.split(docId, groups, protection)
      const result = await deps.api.saveSplit(stem(tab.name), parts, tab.path)
      if (result.ok) {
        const notice = { key: 'pages.split.done', values: { files: String(result.count), folder: result.folder } }
        return { notice, open: result.folder, offer: 'show', done: true }
      }
      return result.reason === 'cancelled' ? null : { notice: { key: `pages.saveError.${result.reason}` }, done: false }
    })

  return (
    <Dialog title={t('pages.split.title')} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(() => ready && split())}>
        <fieldset className="page-dialog-fieldset">
          <legend>{t('pages.split.mode')}</legend>
          {KINDS.map(([value, label]) => (
            <label key={value} className="page-dialog-check">
              <input type="radio" name={`${id}-kind`} checked={kind === value} onChange={() => setKind(value)} />
              {t(label)}
            </label>
          ))}
        </fieldset>
        {kind === 'ranges' && (
          <div className="page-dialog-field">
            <label htmlFor={`${id}-ranges`}>{t('pages.split.ranges')}</label>
            <input
              id={`${id}-ranges`}
              className="page-dialog-input"
              value={text}
              placeholder={t('pages.split.rangesHint')}
              spellCheck={false}
              aria-invalid={rangesWrong}
              aria-describedby={`${id}-problem`}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        )}
        {kind === 'chunks' && (
          <div className="page-dialog-field">
            <label htmlFor={`${id}-size`}>{t('pages.split.chunkSize')}</label>
            <input
              id={`${id}-size`}
              className="page-dialog-input page-dialog-number"
              type="number"
              min={1}
              max={count}
              value={size}
              aria-invalid={sizeWrong}
              aria-describedby={`${id}-problem`}
              onChange={(e) => setSize(e.target.value)}
            />
          </div>
        )}
        <p id={`${id}-problem`} className="page-dialog-problem" role="alert">
          {rangesWrong ? t('pages.split.badRanges', { last: String(count) }) : sizeWrong ? t('pages.split.badSize') : ''}
        </p>
        {tab.info.encrypted && <ProtectOutput onChange={setProtection} />}
        <DialogButtons label={t('pages.split.run')} ready={ready} busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}
