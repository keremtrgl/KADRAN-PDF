// The licence: a short summary on the screen, the full text in a dialog.
// The text is bundled with the window (no network); there is nothing to accept.
// The third-party notices (the window's npm packages and the setup's Rust
// crates, written at build time beside the page) open in the same kind of
// dialog: read from the setup's own bundle, never from the network.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../../src/shared/ui/Dialog'
import { Button, Heading } from '../parts'
import licence from '../../../LICENSE?raw'

/** Beside index.html in the bundle the setup exe carries (relative: same origin). */
export const NOTICES_FILE = 'third-party-notices.txt'

type Notices = { state: 'loading' } | { state: 'shown'; text: string } | { state: 'failed' }

export function Licence(): React.JSX.Element {
  const { t } = useTranslation()
  const [open, setOpen] = useState<'licence' | 'notices' | null>(null)
  const [notices, setNotices] = useState<Notices | null>(null)
  const close = (): void => setOpen(null)

  const showNotices = (): void => {
    setOpen('notices')
    if (notices !== null && notices.state !== 'failed') return
    setNotices({ state: 'loading' })
    fetch(NOTICES_FILE)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${NOTICES_FILE}: ${r.status}`))))
      .then(
        (text) => setNotices({ state: 'shown', text }),
        (error: unknown) => {
          console.error('The third-party notices could not be read:', error)
          setNotices({ state: 'failed' })
        }
      )
  }

  const closeButton = (
    <div className="setup-dialog-actions">
      <Button primary onClick={close}>
        {t('installer.buttons.close')}
      </Button>
    </div>
  )

  return (
    <>
      <Heading>{t('installer.licence.title')}</Heading>
      <p className="setup-text">{t('installer.licence.summary')}</p>
      <div className="setup-licence-actions">
        <Button onClick={() => setOpen('licence')}>{t('installer.licence.showFull')}</Button>
        <Button onClick={showNotices}>{t('installer.licence.showNotices')}</Button>
      </div>
      <Dialog title={t('installer.licence.title')} open={open === 'licence'} onClose={close}>
        <pre className="setup-licence-text" tabIndex={0}>
          {licence}
        </pre>
        {closeButton}
      </Dialog>
      <Dialog title={t('installer.licence.showNotices')} open={open === 'notices'} onClose={close}>
        {notices?.state === 'shown' ? (
          <pre className="setup-licence-text" tabIndex={0}>
            {notices.text}
          </pre>
        ) : notices?.state === 'failed' ? (
          <p role="alert" className="setup-problem">
            {t('installer.errors.unknown')}
          </p>
        ) : (
          <p className="setup-hint" aria-busy="true">
            …
          </p>
        )}
        {closeButton}
      </Dialog>
    </>
  )
}
