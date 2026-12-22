// "Uninstall this app", the last thing on an app's General settings. Its
// button removes nothing by itself. For a copy of our setup it asks first,
// then has the main process close the app, after which the uninstaller opens
// with questions of its own; for the Store's copy it opens Windows' list of
// installed apps. A copy nobody installed shows nothing. Its texts come from
// the caller, and so do the looks of `.button` and `.button-primary`.
import { useEffect, useRef, useState } from 'react'
import type { InstallKind, UninstallAnswer } from '@kadran/electron-shell/core/uninstall'
import { Dialog } from './Dialog'
import { SettingRow } from './SettingRow'
import './ui.css'

/** The main process's side (electron-shell's main/uninstall.ts). None of them takes an argument. */
export interface UninstallApi {
  getInstallKind(): Promise<InstallKind | null>
  uninstallApp(): Promise<UninstallAnswer>
  openInstalledApps(): Promise<boolean>
}

export interface UninstallTexts {
  /** The section's name, with the program's. */
  title: string
  /** What the button does: for a copy of our setup, and for the Store's. */
  hint: string
  storeHint: string
  button: string
  /** The button that opens Windows' list of installed apps. */
  openApps: string
  /** The question before the app closes, and its answers. */
  question: string
  text: string
  confirm: string
  cancel: string
  /** What went wrong: the app cannot close now, no uninstaller, Windows Settings did not open. */
  busy: string
  missing: string
  settingsFailed: string
}

type Problem = 'busy' | 'missing' | 'settingsFailed'

export function UninstallSection({ api, texts }: { api: UninstallApi; texts: UninstallTexts }): React.JSX.Element | null {
  const [kind, setKind] = useState<InstallKind | null>(null)
  const [asking, setAsking] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const said = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    api.getInstallKind().then(
      (value) => {
        if (live) setKind(value)
      },
      (error: unknown) => console.error('Could not see how the program was installed:', error)
    )
    return () => {
      live = false
    }
  }, [api])

  // The section is the last on its page: what it says may lie below the edge.
  useEffect(() => {
    if (problem !== null) said.current?.scrollIntoView?.({ block: 'nearest' })
  }, [problem])

  if (kind === null) return null

  const openApps = (): void => {
    setProblem(null)
    api.openInstalledApps().then(
      (ok) => setProblem(ok ? null : 'settingsFailed'),
      (error: unknown) => {
        console.error('Windows Settings could not be opened:', error)
        setProblem('settingsFailed')
      }
    )
  }
  const uninstall = (): void => {
    // Closed first: the app may ask about unsaved changes next.
    setAsking(false)
    api.uninstallApp().then(
      (answer) => setProblem(answer === 'closing' ? null : answer),
      (error: unknown) => {
        console.error('The uninstall could not be asked for:', error)
        setProblem('missing')
      }
    )
  }

  return (
    <section aria-label={texts.title} className="ui-uninstall">
      <SettingRow label={texts.title} hint={kind === 'store' ? texts.storeHint : texts.hint}>
        {kind === 'store' ? (
          <button type="button" className="button" onClick={openApps}>
            {texts.openApps}
          </button>
        ) : (
          <button
            type="button"
            className="button"
            onClick={() => {
              setProblem(null)
              setAsking(true)
            }}
          >
            {texts.button}
          </button>
        )}
      </SettingRow>
      {problem !== null && (
        <div ref={said} className="ui-uninstall-problem">
          <p role="alert">{texts[problem]}</p>
          {problem === 'missing' && (
            <button type="button" className="button" onClick={openApps}>
              {texts.openApps}
            </button>
          )}
        </div>
      )}
      <Dialog title={texts.question} open={asking} onClose={() => setAsking(false)}>
        <p className="ui-uninstall-text">{texts.text}</p>
        <div className="ui-uninstall-actions">
          <button type="button" className="button button-primary" onClick={uninstall}>
            {texts.confirm}
          </button>
          <button type="button" className="button" onClick={() => setAsking(false)}>
            {texts.cancel}
          </button>
        </div>
      </Dialog>
    </section>
  )
}
