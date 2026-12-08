// The program is open: it is asked to close (never killed). When it stays
// open the user closes it and presses Retry.
import { useTranslation } from 'react-i18next'
import { Button, Heading, Spacer, type RunningState } from '../parts'

export function RunningApp({ state }: { state: RunningState }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <>
      <Heading>{t('installer.running.title')}</Heading>
      <p className="setup-text">{t('installer.running.text')}</p>
      {state === 'still-open' && (
        <p role="alert" className="setup-problem">
          {t('installer.running.stillOpen')}
        </p>
      )}
    </>
  )
}

export interface RunningActionsProps {
  state: RunningState
  onBack(): void
  onClose(): void
}

export function RunningActions({ state, onBack, onClose }: RunningActionsProps): React.JSX.Element {
  const { t } = useTranslation()
  const label = { ask: 'installer.running.close', closing: 'installer.running.closing', 'still-open': 'installer.buttons.retry' }[state]
  return (
    <>
      <Spacer />
      <Button disabled={state === 'closing'} onClick={onBack}>
        {t('installer.buttons.back')}
      </Button>
      <Button primary disabled={state === 'closing'} onClick={onClose}>
        {t(label)}
      </Button>
    </>
  )
}
