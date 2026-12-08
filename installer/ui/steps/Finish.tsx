// The end of an install: start the program now (ticked), make it the
// default for its file types (Windows Settings), and anything left behind.
import { useTranslation } from 'react-i18next'
import { SettingRow } from '../../../src/shared/ui/SettingRow'
import type { SetupMode } from '../api'
import { Button, Heading, Leftovers } from '../parts'

export interface FinishProps {
  mode: SetupMode
  version: string
  launch: boolean
  onLaunch(launch: boolean): void
  /** The file types were linked to the program, so making it the default makes sense. */
  associated: boolean
  onMakeDefault(): void
  defaultFailed: boolean
  leftovers: string[]
}

export function Finish(props: FinishProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <>
      <Heading>{t('installer.finish.title')}</Heading>
      <p className="setup-text">
        {props.mode === 'update' ? t('installer.finish.updated', { version: props.version }) : t('installer.finish.done')}
      </p>
      <SettingRow label={t('installer.finish.launch')}>
        <input type="checkbox" checked={props.launch} onChange={(e) => props.onLaunch(e.target.checked)} />
      </SettingRow>
      {props.associated && (
        <div className="setup-default">
          <Button onClick={props.onMakeDefault}>{t('installer.finish.makeDefault')}</Button>
          <p className="setup-hint">{t('installer.finish.makeDefaultHint')}</p>
          {props.defaultFailed && (
            <p role="alert" className="setup-problem">
              {t('installer.finish.defaultFailed')}
            </p>
          )}
        </div>
      )}
      <Leftovers items={props.leftovers} />
    </>
  )
}
