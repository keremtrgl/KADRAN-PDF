// What the page dialogs share: what they are given, how a job of theirs
// runs (busy meanwhile, a message when it is done or failed), where the
// focus stays, and their buttons. Nothing here keeps what a dialog was given once it closes.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { EngineClient } from '../engine/client'
import type { DocInfo } from '../engine/types'
import type { DocModel } from '../state/docModel'
import type { Tab } from '../state/tabs'
import type { Api } from '../../shared/ipc'
import { isLocalDrivePath } from '../../shared/util'
import type { NoticeAction } from '../dialogs/Notice'
import type { Notice } from './pageActions'

export interface PageDialogDeps {
  engine: Pick<EngineClient, 'open' | 'close' | 'merge' | 'split' | 'extract' | 'compress' | 'protect' | 'addFont'>
  api: Pick<Api, 'pickPdfs' | 'saveExport' | 'saveSplit' | 'fontsRead'>
  model: Pick<DocModel, 'idle' | 'editLater' | 'store'>
  /**
   * Shows a message; `written`: the path of the file (or folder) just written, which the message
   * offers to open, or (`offer`) to show in its folder.
   */
  notify(notice: Notice, written?: string, offer?: WrittenAction['kind']): void
}

/** The document's tab, as the dialogs read it: its name, path, file size (`stamp`) and what it permits. */
export type DialogTab = Pick<Tab, 'name' | 'path' | 'stamp'> & { info: DocInfo }

export interface PageDialogProps {
  docId: string
  tab: DialogTab
  deps: PageDialogDeps
  onClose(): void
}

/**
 * What a dialog's job came to: a message (null: none), the file it offers
 * to open (or, with `offer`, to show in its folder), and whether the dialog
 * is done (it stays open to try again otherwise, and shows the message itself).
 */
export interface JobOutcome {
  notice: Notice | null
  open?: string
  offer?: WrittenAction['kind']
  done: boolean
}

/**
 * Runs a dialog's job, one at a time: `busy` meanwhile. Why a job did not
 * get the dialog done is its `failure` until the next one (for
 * DialogButtons: a message behind the dialog would go by unread); `tell`
 * sets it for what fails outside a job. A job that throws shows `failed` (the error is logged; the engine puts no password in one)
 * and leaves the dialog open; a job that gives null (a cancelled save
 * dialog) says nothing. A job that ends after its dialog went (closed, or
 * replaced by another one) still shows its message but closes nothing:
 * `onClose` would close the dialog open now.
 */
export function useJob(
  notify: PageDialogDeps['notify'],
  onClose: () => void,
  failed: string
): { busy: boolean; failure: Notice | null; tell(failure: Notice): void; run(job: () => Promise<JobOutcome | null>): void } {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<Notice | null>(null)
  const running = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const run = (job: () => Promise<JobOutcome | null>): void => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setFailure(null)
    void (async () => {
      let outcome: JobOutcome | null
      try {
        outcome = await job()
      } catch (error) {
        console.error('A page tool failed:', error)
        outcome = { notice: { key: failed }, done: false }
      }
      running.current = false
      if (mounted.current) setBusy(false)
      if (!outcome) return
      if (outcome.notice && !outcome.done && mounted.current) setFailure(outcome.notice)
      else if (outcome.notice && outcome.open === undefined) notify(outcome.notice)
      else if (outcome.notice && outcome.offer) notify(outcome.notice, outcome.open, outcome.offer)
      else if (outcome.notice) notify(outcome.notice, outcome.open)
      if (outcome.done && mounted.current) onClose()
    })()
  }
  return { busy, failure, tell: setFailure, run }
}

/**
 * Keeps the focus in the dialog `ref` is in: when the button that had it went
 * off (as a job began, say) or went altogether, the dialog itself gets it,
 * so Esc and Tab keep working. Not another button: a held or doubled Enter
 * would press that one too. Looks after every render of its component.
 */
export function useFocusKept(ref: React.RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const dialog = ref.current?.closest<HTMLElement>('[role="dialog"]')
    const active = document.activeElement
    const lost = active === null || active === document.body || (dialog?.contains(active) && active.matches(':disabled'))
    if (lost) dialog?.focus()
  })
}

export interface DialogButtonsProps {
  /** The dialog's action (the form's submit button). */
  label: string
  /** Everything it needs is filled in. */
  ready: boolean
  busy: boolean
  /** Why the last try did not work (useJob). */
  failure?: Notice | null
  onCancel(): void
}

/** Cancel and the dialog's action; both off while a job runs, the action marked busy. */
export function DialogButtons({ label, ready, busy, failure, onCancel }: DialogButtonsProps): React.JSX.Element {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  useFocusKept(ref)
  return (
    <div ref={ref} className="dialog-actions">
      {failure && (
        <p className="page-dialog-failed" role="alert">
          {t(failure.key, failure.values ?? {})}
        </p>
      )}
      <span className="page-dialog-status" role="status">
        {busy ? t('pages.working') : ''}
      </span>
      <button type="button" className="button" disabled={busy} onClick={onCancel}>
        {t('pages.cancel')}
      </button>
      <button type="submit" className="button button-primary" disabled={busy || !ready} aria-busy={busy || undefined}>
        {label}
      </button>
    </div>
  )
}

export interface OpenWrittenDeps {
  api: Pick<Api, 'openWritten'>
  /** Opens files the page may read, as the open dialog's are. */
  open(paths: string[]): Promise<void>
  /** Shows the message of an i18n key. */
  notify(key: string): void
}

/**
 * Opens a file a page tool wrote (the `open` of its message). The main
 * process makes it readable only when this run wrote it (Api.openWritten);
 * when it does not, the file could not be read.
 */
export async function openWrittenFile(path: string, deps: OpenWrittenDeps): Promise<void> {
  try {
    if (await deps.api.openWritten(path)) await deps.open([path])
    else deps.notify('error.readFailed')
  } catch (error) {
    console.error('The new file could not be opened:', error)
    deps.notify('error.readFailed')
  }
}

export interface ShowWrittenDeps {
  api: Pick<Api, 'showInFolder'>
  /** Shows the message of an i18n key. */
  notify(key: string): void
}

/**
 * Shows a file (or folder) a page tool wrote in its folder. The main process
 * refuses one that is no longer the one it wrote; that says nothing about
 * whether a file is there, so the message does not either.
 */
export async function showWrittenFile(path: string, deps: ShowWrittenDeps): Promise<void> {
  try {
    if (await deps.api.showInFolder(path)) return
  } catch (error) {
    console.error('The folder could not be shown:', error)
  }
  deps.notify('convert.showFailed')
}

/** What a message offers to do with a file (or folder) just written: to open it, or to show it in its folder. */
export interface WrittenAction {
  kind: 'open' | 'show'
  path: string
}

/**
 * The button of a message about a file just written; none when it is not on
 * a local drive (a network share), where the main process does neither.
 */
export function writtenAction(
  action: WrittenAction | undefined,
  labels: Record<WrittenAction['kind'], string>,
  run: Record<WrittenAction['kind'], (path: string) => void>
): NoticeAction | undefined {
  if (!action || !isLocalDrivePath(action.path)) return undefined
  const { kind, path } = action
  return { label: labels[kind], run: () => run[kind](path) }
}

/** The form a dialog's fields go in: Enter runs its action. */
export function submitWith(run: () => void): (e: React.FormEvent) => void {
  return (e) => {
    e.preventDefault()
    run()
  }
}
