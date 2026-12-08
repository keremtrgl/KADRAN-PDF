// The uninstall: one question (with "also delete my settings and
// signatures", off unless ticked), the program asked to close if it is
// open, the progress, and at the end anything that was left behind.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SettingRow } from '../../../src/shared/ui/SettingRow'
import type { SetupApi, SetupInfo } from '../api'
import { Button, Heading, Leftovers, Shell, Spacer, useCloseFirst, useSetupEvents } from '../parts'
import { Progress } from '../steps/Progress'
import { RunningActions, RunningApp } from '../steps/RunningApp'

export function Uninstall({ api, info }: { api: SetupApi; info: SetupInfo }): React.JSX.Element {
  const { t } = useTranslation()
  const [started, setStarted] = useState(false)
  const [deleteUserData, setDeleteUserData] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const { progress, done } = useSetupEvents(api)

  const go = async (): Promise<void> => {
    try {
      if ((await api.uninstall({ deleteUserData })) === 'elevation-refused') setRefusal('installer.errors.elevationRefused')
      else setStarted(true)
    } catch (error) {
      console.error('The uninstall could not be started:', error)
      setRefusal('installer.errors.unknown')
    }
  }
  const closeFirst = useCloseFirst(api, go, () => setRefusal('installer.errors.unknown'))
  const close = (): void => {
    api.finish({ launch: false }).catch((error: unknown) => console.error('The window could not be closed:', error))
  }
  const closeButton = (
    <>
      <Spacer />
      <Button primary onClick={close}>
        {t('installer.buttons.close')}
      </Button>
    </>
  )

  let content: React.ReactNode
  let actions: React.ReactNode
  if (done?.ok) {
    content = (
      <>
        <Heading>{t('installer.uninstall.done')}</Heading>
        <Leftovers items={done.leftovers} />
      </>
    )
    actions = closeButton
  } else if (started) {
    content = (
      <Progress progress={progress} done={done} title={t('installer.uninstall.progress')} failedTitle={t('installer.uninstall.failed')} />
    )
    // An uninstall cannot be cancelled halfway.
    actions = done ? closeButton : null
  } else if (closeFirst.running) {
    content = <RunningApp state={closeFirst.running} />
    actions = <RunningActions state={closeFirst.running} onBack={closeFirst.back} onClose={() => void closeFirst.closeAndGo()} />
  } else {
    content = (
      <>
        <Heading>{t('installer.uninstall.question')}</Heading>
        <p className="setup-text">{t('installer.uninstall.text')}</p>
        <SettingRow label={t('installer.uninstall.deleteUserData')} hint={t('installer.uninstall.deleteUserDataHint')}>
          <input type="checkbox" checked={deleteUserData} onChange={(e) => setDeleteUserData(e.target.checked)} />
        </SettingRow>
        {refusal && (
          <p role="alert" className="setup-problem">
            {t(refusal)}
          </p>
        )}
      </>
    )
    actions = (
      <>
        <Button onClick={close}>{t('installer.buttons.cancel')}</Button>
        <Spacer />
        <Button
          primary
          disabled={closeFirst.busy}
          onClick={() => {
            setRefusal(null)
            void closeFirst.start()
          }}
        >
          {t('installer.uninstall.confirm')}
        </Button>
      </>
    )
  }

  return (
    <Shell product={info.product} actions={actions}>
      {content}
    </Shell>
  )
}
