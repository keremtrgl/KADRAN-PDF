// Saves the document (as it is now) as a new file under a new password, or
// without any password [KS-5]. Removing it needs the owner rights. The
// passwords live only in ProtectFields' state and go straight to the
// engine: never logged, never stored; closing the dialog drops them.
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'
import type { ProtectSpec } from '../engine/types'
import { DialogButtons, submitWith, useJob, type PageDialogProps } from './dialogKit'
import { savedNotice, stem } from './pageActions'
import { ProtectFields } from './ProtectFields'

export function ProtectDialog({ docId, tab, deps, onClose }: PageDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const id = useId()
  const canRemove = tab.info.permissions.owner && tab.info.encrypted
  const [mode, setMode] = useState<'set' | 'remove'>('set')
  const [spec, setSpec] = useState<ProtectSpec | null>(null)
  const { busy, failure, run } = useJob(deps.notify, onClose, 'pages.protect.failed')
  const ready = mode === 'remove' ? canRemove : spec !== null

  const apply = (): void =>
    run(async () => {
      if (!ready) return null
      const target = mode === 'remove' ? null : spec
      await deps.model.idle(docId)
      const bytes = await deps.engine.protect(docId, target)
      const name = t(target ? 'pages.protect.fileName' : 'pages.protect.unlockedName', { name: stem(tab.name) })
      const result = await deps.api.saveExport('pdf', name, bytes, tab.path)
      const notice = savedNotice(result, 'pages.protect.done')
      return notice && (result.ok ? { notice, open: result.path, done: true } : { notice, done: false })
    })

  return (
    <Dialog title={t('pages.protect.title')} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(apply)}>
        <div className="page-dialog-choices" role="radiogroup" aria-label={t('pages.protect.title')}>
          <label className="page-dialog-check">
            <input type="radio" name={`${id}-mode`} checked={mode === 'set'} onChange={() => setMode('set')} />
            {t('pages.protect.set')}
          </label>
          <label className="page-dialog-check">
            <input
              type="radio"
              name={`${id}-mode`}
              checked={mode === 'remove'}
              disabled={!canRemove}
              onChange={() => {
                // The fields go, and the passwords typed with them.
                setSpec(null)
                setMode('remove')
              }}
            />
            {t('pages.protect.remove')}
          </label>
        </div>
        {mode === 'set' && <ProtectFields onChange={setSpec} />}
        <DialogButtons label={t('pages.protect.run')} ready={ready} busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}
