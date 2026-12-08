// The setup window: asks the Rust side what to do, sets up the texts in
// the right language, then shows the install wizard (welcome, language,
// licence, options, progress, finish) or, for an uninstall, its own screen.
import type { i18n as I18n } from 'i18next'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'
import { initInstallerI18n } from '../../src/shared/i18n/installer'
import { resolveLanguage, type Lang } from '../../src/shared/lang'
import type { Choices, InstallPlan, Scope, SetupApi, SetupInfo } from './api'
import { requiredBytes } from './format'
import { Button, Heading, Shell, Spacer, useCloseFirst, useSetupEvents } from './parts'
import { Finish } from './steps/Finish'
import { Language } from './steps/Language'
import { Licence } from './steps/Licence'
import { folderTrouble, Options, type Checked } from './steps/Options'
import { Progress } from './steps/Progress'
import { RunningActions, RunningApp } from './steps/RunningApp'
import { Welcome } from './steps/Welcome'
import { Uninstall } from './uninstall/Uninstall'
import { nextStep, prevStep, STEPS, type Step } from './wizard'

/** A new install: a Start menu shortcut, no desktop shortcut, the file types linked. */
const NEW_CHOICES: Choices = { startMenuShortcut: true, desktopShortcut: false, associate: true }

type Boot = { info: SetupInfo; i18n: I18n } | { info: null; i18n: I18n }

export function App({ api }: { api: SetupApi }): React.JSX.Element {
  const [boot, setBoot] = useState<Boot | null>(null)

  useEffect(() => {
    let live = true
    const start = async (): Promise<Boot> => {
      try {
        const info = await api.info()
        // The plan an elevated copy carries, then the installed program's, then Windows'.
        const preferred = (info.resume?.language ?? info.installed?.language ?? null) as Lang | null
        const lang = resolveLanguage(preferred, info.systemLanguages)
        return { info, i18n: await initInstallerI18n(lang, info.product.name, info.product.fileTypes.join(', ')) }
      } catch (error) {
        console.error('The setup could not find out what to do:', error)
        return { info: null, i18n: await initInstallerI18n(resolveLanguage(null, [...navigator.languages]), '', '') }
      }
    }
    void start().then((b) => live && setBoot(b))
    return () => {
      live = false
    }
  }, [api])

  // The window stays hidden until there is something to show.
  if (boot === null) return <></>
  return (
    <I18nextProvider i18n={boot.i18n}>
      <Window api={api} info={boot.info} />
    </I18nextProvider>
  )
}

function Window({ api, info }: { api: SetupApi; info: SetupInfo | null }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const lang = i18n.language as Lang
  const title = info?.mode === 'uninstall' ? t('installer.uninstall.title') : t('installer.title')

  // As the screen is drawn: main.tsx passes the title on to the window.
  useLayoutEffect(() => {
    document.title = title
  }, [title])
  useLayoutEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const shown = useRef(false)
  useEffect(() => {
    if (shown.current) return
    shown.current = true
    api.ready().catch((error: unknown) => console.error('The window could not be shown:', error))
  }, [api])

  if (info === null) return <StartFailed api={api} />
  if (info.mode === 'uninstall') return <Uninstall api={api} info={info} />
  return <Wizard api={api} info={info} lang={lang} setLang={(l) => void i18n.changeLanguage(l)} />
}

/** What the setup is to do could not be found out: say so, and let the window be closed. */
function StartFailed({ api }: { api: SetupApi }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <Shell
      actions={
        <>
          <Spacer />
          <Button primary onClick={() => void api.finish({ launch: false })}>
            {t('installer.buttons.close')}
          </Button>
        </>
      }
    >
      <Heading>{t('installer.progress.failed')}</Heading>
      <p role="alert" className="setup-text">
        {t('installer.errors.unknown')}
      </p>
    </Shell>
  )
}

interface WizardProps {
  api: SetupApi
  info: SetupInfo
  lang: Lang
  setLang(lang: Lang): void
}

function Wizard({ api, info, lang, setLang }: WizardProps): React.JSX.Element {
  const { t } = useTranslation()
  const { mode, product, installed, defaultDirs, resume, elevated } = info
  // An update or a reinstall keeps the folder, the scope and the choices it was installed with.
  const kept = (mode === 'update' || mode === 'reinstall') && installed !== null ? installed : null
  // With administrator rights the setup installs for everyone only (one user's
  // copy is that user's own, unelevated setup's work).
  const firstScope: Scope = elevated ? 'machine' : 'user'

  const [step, setStep] = useState<Step>(resume ? 'progress' : 'welcome')
  const [scope, setScope] = useState<Scope>(resume?.scope ?? kept?.scope ?? firstScope)
  const [dir, setDir] = useState(resume?.dir ?? kept?.dir ?? defaultDirs[firstScope])
  const [picked, setPicked] = useState(false)
  const [choices, setChoices] = useState<Choices>(resume?.choices ?? kept?.choices ?? NEW_CHOICES)
  const [check, setCheck] = useState<Checked>('pending')
  const [refusal, setRefusal] = useState<string | null>(null)
  const [launch, setLaunch] = useState(true)
  const [defaultFailed, setDefaultFailed] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const { progress, done, fail } = useSetupEvents(api)
  const checks = useRef(0)
  const required = requiredBytes(product.installedSize, mode)

  /** Checks a folder; only the latest check counts. */
  const checkFolder = (folder: string, forScope: Scope): void => {
    const current = ++checks.current
    setCheck('pending')
    api.checkDir(folder, forScope).then(
      (result) => {
        if (current !== checks.current) return
        setCheck(result)
        setDir(result.dir)
      },
      (error: unknown) => {
        console.error('The folder could not be checked:', error)
        if (current === checks.current) setCheck('failed')
      }
    )
  }

  const go = async (): Promise<void> => {
    if (typeof check !== 'object') return
    const plan: InstallPlan = { scope, dir: check.dir, choices, language: lang }
    try {
      if ((await api.install(plan)) === 'elevation-refused') setRefusal('installer.errors.elevationRefused')
      else setStep('progress')
    } catch (error) {
      console.error('The install could not be started:', error)
      setRefusal('installer.errors.unknown')
    }
  }
  const closeFirst = useCloseFirst(api, go, () => setRefusal('installer.errors.unknown'))

  // An elevated copy installs the plan it was given at once (the events are heard already).
  const resumed = useRef(false)
  useEffect(() => {
    if (!resume || resumed.current) return
    resumed.current = true
    api.install(resume).then(
      (result) => result === 'elevation-refused' && fail(),
      (error: unknown) => {
        console.error('The install could not be started:', error)
        fail()
      }
    )
  }, [api, resume, fail])

  useEffect(() => {
    if (done?.ok) setStep('finish')
  }, [done])

  const next = (): void => {
    const to = nextStep(step)
    if (to === 'options' && check === 'pending') checkFolder(dir, scope)
    setStep(to)
  }
  const back = (): void => {
    const to = prevStep(step)
    if (to) setStep(to)
  }
  const changeScope = (to: Scope): void => {
    if (to === scope || (elevated && to === 'user')) return
    const folder = picked ? dir : defaultDirs[to]
    setScope(to)
    setDir(folder)
    setRefusal(null)
    checkFolder(folder, to)
  }
  const pick = async (): Promise<void> => {
    try {
      const folder = await api.pickFolder(dir)
      if (folder === null) return
      setPicked(true)
      setRefusal(null)
      checkFolder(folder, scope)
    } catch (error) {
      console.error('The folder picker could not be opened:', error)
    }
  }
  const install = (): void => {
    setRefusal(null)
    void closeFirst.start()
  }
  const cancel = (): void => {
    setCancelling(true)
    api.cancel().catch((error: unknown) => console.error('The install could not be cancelled:', error))
  }
  const makeDefault = (): void => {
    setDefaultFailed(false)
    api.openDefaultApps().then(
      (ok) => setDefaultFailed(!ok),
      (error: unknown) => {
        console.error('Windows Settings could not be opened:', error)
        setDefaultFailed(true)
      }
    )
  }
  const quit = (launchNow: boolean): void => {
    api.finish({ launch: launchNow }).catch((error: unknown) => console.error('The window could not be closed:', error))
  }

  const cancelButton = (
    <Button onClick={() => quit(false)}>{t('installer.buttons.cancel')}</Button>
  )
  const backButton = <Button onClick={back}>{t('installer.buttons.back')}</Button>
  const nextButton = (
    <Button primary onClick={next}>
      {t('installer.buttons.next')}
    </Button>
  )
  const installLabel = mode === 'update' ? 'update' : mode === 'reinstall' ? 'reinstall' : 'install'
  const blocked = typeof check !== 'object' || folderTrouble(check, required) !== null || closeFirst.busy

  let content: React.ReactNode
  let actions: React.ReactNode
  switch (step) {
    case 'welcome':
      content = <Welcome mode={mode} product={product} installed={installed} />
      actions =
        mode === 'downgrade' ? (
          <>
            <Spacer />
            <Button primary onClick={() => quit(false)}>
              {t('installer.buttons.close')}
            </Button>
          </>
        ) : (
          <>
            {cancelButton}
            <Spacer />
            {nextButton}
          </>
        )
      break
    case 'language':
      content = <Language lang={lang} onChange={setLang} />
      actions = (
        <>
          {cancelButton}
          <Spacer />
          {backButton}
          {nextButton}
        </>
      )
      break
    case 'licence':
      content = <Licence />
      actions = (
        <>
          {cancelButton}
          <Spacer />
          {backButton}
          {nextButton}
        </>
      )
      break
    case 'options':
      if (closeFirst.running) {
        content = <RunningApp state={closeFirst.running} />
        actions = <RunningActions state={closeFirst.running} onBack={closeFirst.back} onClose={() => void closeFirst.closeAndGo()} />
      } else {
        content = (
          <Options
            lang={lang}
            locked={kept !== null}
            elevated={elevated}
            dir={dir}
            check={check}
            required={required}
            scope={scope}
            choices={choices}
            refusal={refusal}
            onPick={() => void pick()}
            onScope={changeScope}
            onChoices={setChoices}
          />
        )
        actions = (
          <>
            {cancelButton}
            <Spacer />
            {backButton}
            <Button primary disabled={blocked} onClick={install}>
              {t(`installer.buttons.${installLabel}`)}
            </Button>
          </>
        )
      }
      break
    case 'progress':
      content = (
        <Progress progress={progress} done={done} title={t('installer.progress.title')} failedTitle={t('installer.progress.failed')} />
      )
      actions =
        done && !done.ok ? (
          <>
            <Spacer />
            <Button primary onClick={() => quit(false)}>
              {t('installer.buttons.close')}
            </Button>
          </>
        ) : (
          <>
            <Spacer />
            {progress?.phase === 'extract' && (
              <Button disabled={cancelling} onClick={cancel}>
                {t('installer.buttons.cancel')}
              </Button>
            )}
          </>
        )
      break
    case 'finish':
      content = (
        <Finish
          mode={mode}
          version={product.version}
          launch={launch}
          onLaunch={setLaunch}
          associated={choices.associate}
          onMakeDefault={makeDefault}
          defaultFailed={defaultFailed}
          leftovers={done?.ok ? done.leftovers : []}
        />
      )
      actions = (
        <>
          <Spacer />
          <Button primary onClick={() => quit(launch)}>
            {t('installer.buttons.close')}
          </Button>
        </>
      )
      break
  }

  return (
    <Shell product={product} steps={STEPS} current={step} actions={actions}>
      {content}
    </Shell>
  )
}
