// Asks for the password of a protected document. As many tries as wanted;
// the password lives only in this dialog's state and goes to the engine.
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'

export interface PasswordDialogProps {
  /** The file's name, shown in the prompt. */
  name: string
  /** 'wrong' keeps the dialog asking; 'done' means the tab moved on. */
  onSubmit(password: string): Promise<'wrong' | 'done'>
  onCancel(): void
}

export function PasswordDialog({ name, onSubmit, onCancel }: PasswordDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const id = useId()

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    let outcome: 'wrong' | 'done' | 'failed'
    try {
      outcome = await onSubmit(password)
    } catch (error) {
      console.error('The password could not be tried:', error)
      outcome = 'failed'
    }
    if (outcome === 'done') return
    setBusy(false)
    if (outcome === 'failed') return
    setWrong(true)
    // Ready to type the next try over the last one.
    const input = inputRef.current
    if (input) {
      input.focus()
      input.select()
    }
  }

  return (
    <Dialog title={t('password.title')} open onClose={onCancel}>
      <form className="password-form" onSubmit={(e) => void submit(e)}>
        <p className="password-prompt">{t('password.prompt', { name })}</p>
        <label className="password-label" htmlFor={`${id}-input`}>
          {t('password.label')}
        </label>
        <input
          ref={inputRef}
          id={`${id}-input`}
          className="password-input"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={password}
          readOnly={busy}
          aria-invalid={wrong}
          aria-describedby={wrong ? `${id}-wrong` : undefined}
          onChange={(e) => setPassword(e.target.value)}
        />
        <p id={`${id}-wrong`} className="password-wrong" role="alert">
          {wrong ? t('password.wrong') : ''}
        </p>
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onCancel}>
            {t('password.cancel')}
          </button>
          <button type="submit" className="button button-primary" disabled={busy}>
            {t('password.ok')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
