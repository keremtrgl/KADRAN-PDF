// Pieces every screen of the setup shares: the window's frame, the step
// heading, buttons, the list of what could not be removed, and the hooks
// for the install's events and for closing a running program first.
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Done, InstallErrorCode, ProductInfo, Progress, SetupApi } from './api'
import type { Step } from './wizard'

export interface ShellProps {
  product?: ProductInfo
  /** The wizard's steps, listed at the side with the current one marked. */
  steps?: readonly Step[]
  current?: Step
  children: ReactNode
  actions: ReactNode
}

export function Shell({ product, steps, current, children, actions }: ShellProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="setup">
      <aside className="setup-side">
        {product && (
          <div className="setup-product">
            <p className="setup-product-name">{product.name}</p>
            <p className="setup-product-version">{product.version}</p>
          </div>
        )}
        {steps && (
          <ol className="setup-steps">
            {steps.map((step) => (
              <li key={step} aria-current={step === current ? 'step' : undefined}>
                {t(`installer.${step}.title`)}
              </li>
            ))}
          </ol>
        )}
      </aside>
      <main className="setup-main">
        <div className="setup-content">{children}</div>
        <div className="setup-actions">{actions}</div>
      </main>
    </div>
  )
}

/** The screen's heading. It takes the focus when the screen appears, so a screen reader reads the new step. */
export function Heading({ children }: { children: ReactNode }): React.JSX.Element {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <h1 ref={ref} tabIndex={-1} className="setup-heading">
      {children}
    </h1>
  )
}

export interface ButtonProps {
  children: ReactNode
  onClick(): void
  primary?: boolean
  disabled?: boolean
}

export function Button({ children, onClick, primary = false, disabled = false }: ButtonProps): React.JSX.Element {
  return (
    <button type="button" className={primary ? 'setup-button setup-button-primary' : 'setup-button'} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}

/** Pushes the buttons after it to the right. */
export function Spacer(): React.JSX.Element {
  return <span className="setup-spacer" />
}

/** Files and folders the install or uninstall left where they were. */
export function Leftovers({ items }: { items: string[] }): React.JSX.Element | null {
  const { t } = useTranslation()
  const id = useId()
  if (items.length === 0) return null
  return (
    <div className="setup-leftovers">
      <p id={id}>{t('installer.finish.leftovers')}</p>
      <ul aria-labelledby={id}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

const ERROR_KEYS: Record<InstallErrorCode, string> = {
  'disk-full': 'diskFull',
  'access-denied': 'accessDenied',
  'app-running': 'appRunning',
  'payload-corrupt': 'payloadCorrupt',
  'folder-not-empty': 'folderNotEmpty',
  downgrade: 'downgrade',
  cancelled: 'cancelled',
  'installed-elsewhere': 'installedElsewhere',
  'folder-refused': 'folderRefused',
  unknown: 'unknown'
}

/** The text key of an error code; a code this window does not know reads as unknown. */
export function errorKey(code: InstallErrorCode): string {
  return `installer.errors.${ERROR_KEYS[code] ?? 'unknown'}`
}

/**
 * The install's progress and its end, heard from the moment the screen is
 * drawn (before anything is started). `fail` ends it from this side, when
 * the start itself failed.
 */
export function useSetupEvents(api: SetupApi): { progress: Progress | null; done: Done | null; fail(): void } {
  const [progress, setProgress] = useState<Progress | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  useEffect(() => {
    const stopProgress = api.onProgress(setProgress)
    const stopDone = api.onDone(setDone)
    return () => {
      stopProgress()
      stopDone()
    }
  }, [api])
  const fail = useCallback(() => setDone({ ok: false, error: 'unknown', cleanedUp: false }), [])
  return { progress, done, fail }
}

export type RunningState = 'ask' | 'closing' | 'still-open'

export interface CloseFirst {
  /** Set while the program is open and the user is asked to close it. */
  running: RunningState | null
  busy: boolean
  /** Starts `go`, or asks first when the program is open. */
  start(): Promise<void>
  /** Closes the program (or sees that it was closed) and then starts `go`. */
  closeAndGo(): Promise<void>
  /** Back to the screen the question came from. */
  back(): void
}

/**
 * Asks the program to close before `go` (the install or uninstall) runs.
 * The program is never killed: when it stays open the user is told to close
 * it and press Retry. `onError` is told when Windows could not be asked.
 */
export function useCloseFirst(api: SetupApi, go: () => Promise<void>, onError: () => void): CloseFirst {
  const [running, setRunning] = useState<RunningState | null>(null)
  const [busy, setBusy] = useState(false)

  const start = async (): Promise<void> => {
    setBusy(true)
    try {
      if (await api.appRunning()) setRunning('ask')
      else await go()
    } catch (error) {
      console.error('Could not see whether the program is open:', error)
      onError()
    } finally {
      setBusy(false)
    }
  }

  const closeAndGo = async (): Promise<void> => {
    setRunning('closing')
    try {
      const closed = !(await api.appRunning()) || (await api.closeApp())
      if (!closed) {
        setRunning('still-open')
        return
      }
      await go()
      setRunning(null)
    } catch (error) {
      console.error('Could not close the program:', error)
      setRunning('still-open')
    }
  }

  return { running, busy, start, closeAndGo, back: () => setRunning(null) }
}
