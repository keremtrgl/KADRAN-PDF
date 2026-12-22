// Printing as the app's window sees it: starts a job for a tab, follows its
// progress and reports how it ended. Free of DOM and React so it can be
// tested in Node; App.tsx owns the one instance.
import type { Api, PrintFailure, PrintJob, PrintResult } from '../shared/ipc'
import type { PrintSettings } from '../shared/settings-schema'
import { messageOf } from '../shared/util'
import { MAX_SAVE_BYTES } from './state/saveFlow'
import type { Tab } from './state/tabs'

/** The resolution pages are drawn with for printing. */
export const PRINT_DPI = 300

export interface PrintProgress {
  done: number
  /** 0 until a job straight to the printer has planned its sheets. */
  total: number
  /** A job straight to the printer: sheets sent, not pages drawn. */
  sheets?: true
}

export type PrintMessage = 'print.notPermitted' | 'print.noPrinter' | 'print.tooLarge' | 'print.failed'

/** A job straight to the printer (see PrintController.print). */
export interface DirectOptions {
  settings: PrintSettings
  /** 1 to MAX_PRINT_COPIES. */
  copies: number
  /** 0-based, in the order they are printed; every page when left out. */
  pages?: number[]
}

const MESSAGES: Partial<Record<PrintFailure, PrintMessage>> = {
  'not-permitted': 'print.notPermitted',
  'no-printer': 'print.noPrinter'
}

export interface PrintDeps {
  api: Pick<Api, 'print' | 'cancelPrint' | 'onPrintProgress'>
  /** Shows a short message (an i18n key) to the user. */
  notify(message: PrintMessage): void
  /** The running job's progress; null when no job runs. */
  onProgress(progress: PrintProgress | null): void
  /**
   * The bytes to print instead of the file, for a tab whose document has
   * unsaved changes (so that they are printed too); null, at once, when the
   * file on disk is the document; 'too-large' when they cannot be made
   * (see `editedBytes`): then no job is started.
   */
  documentBytes?(tab: Tab): Promise<Uint8Array> | null | 'too-large'
  /**
   * The bytes of the document on screen, when its file is no longer the one
   * that was opened (another program replaced or removed it); 'too-large' as above.
   */
  shownBytes?(tab: Tab): Promise<Uint8Array> | 'too-large'
}

type Snapshot = (id: string) => Promise<{ bytes: Uint8Array }>

/** `PrintDeps.shownBytes` for a tab: a snapshot of its document, unless its file is too large to save. */
export function shownBytes(tab: Tab, snapshot: Snapshot): Promise<Uint8Array> | 'too-large' {
  if (tab.stamp && tab.stamp.size > MAX_SAVE_BYTES) return 'too-large'
  return snapshot(tab.id).then(({ bytes }) => bytes)
}

/**
 * `PrintDeps.documentBytes` for a tab: a snapshot of its document when it
 * has unsaved changes. A snapshot takes as much engine memory as a save, so
 * a file too large to save (MAX_SAVE_BYTES) is not printed with its changes
 * either.
 */
export function editedBytes(
  tab: Tab,
  edits: { isDirty(id: string): boolean; snapshot: Snapshot } | undefined
): Promise<Uint8Array> | null | 'too-large' {
  return edits?.isDirty(tab.id) ? shownBytes(tab, edits.snapshot) : null
}

export interface PrintController {
  /**
   * Prints every page of the tab's document through the system's print
   * dialog, or (`direct`) its pages straight to a printer; the progress then
   * counts the sheets (`sheets`). Does nothing when the tab has no open document or
   * there is no page to print, and nothing while another job runs: a second
   * Ctrl+P is ignored, the progress panel of the first stays.
   */
  print(tab: Tab | undefined, direct?: DirectOptions): void
  /** Cancels the running job, if any. */
  cancel(): void
  /**
   * Remembers the password a protected tab was opened with, to print it
   * later. It is kept in memory only, goes nowhere but into that tab's print
   * job and is never logged.
   */
  setPassword(tabId: string, password: string): void
  /** Forgets the passwords of all tabs but these (the ones still open). */
  keepPasswords(tabIds: Iterable<string>): void
  /** Forgets every password and stops listening; later calls do nothing. */
  dispose(): void
}

export function createPrintController({ api, notify, onProgress, documentBytes, shownBytes }: PrintDeps): PrintController {
  const passwords = new Map<string, string>()
  let busy = false
  let disposed = false
  /** True while the bytes of a document with unsaved changes are being made; a cancel then stops the job here. */
  let preparing = false
  let cancelled = false

  /** The running job goes straight to the printer: its progress counts sheets. */
  let sheets = false

  const unsubscribe = api.onPrintProgress((done, total) => {
    if (busy && !disposed) onProgress(sheets ? { done, total, sheets: true } : { done, total })
  })

  return {
    print(tab, direct) {
      if (disposed || busy || tab?.status !== 'ready' || !tab.info) return
      // Known already from opening the document: no job is started at all.
      if (!tab.info.permissions.print) {
        notify('print.notPermitted')
        return
      }
      const pages = direct?.pages ?? Array.from({ length: tab.info.pageCount }, (_, i) => i)
      if (pages.length === 0) return
      const job: PrintJob = { path: tab.path, pages: [...pages], dpi: PRINT_DPI }
      if (direct) job.direct = { settings: direct.settings, copies: direct.copies, title: tab.name }
      const password = passwords.get(tab.id)
      if (password !== undefined) job.password = password
      const bytes = documentBytes?.(tab) ?? null
      if (bytes === 'too-large') {
        notify('print.tooLarge')
        return
      }
      busy = true
      cancelled = false
      sheets = direct !== undefined
      // A direct job's sheets are not known until the print window planned them.
      onProgress(sheets ? { done: 0, total: 0, sheets: true } : { done: 0, total: pages.length })
      const sendBytes = (made: Promise<Uint8Array>): Promise<PrintResult> => {
        preparing = true
        const sent = made.then((b): PrintResult | Promise<PrintResult> => {
          preparing = false
          if (cancelled || disposed) return { ok: false, reason: 'cancelled' }
          job.bytes = b
          return api.print(job)
        })
        sent.catch(() => {
          preparing = false
        })
        return sent
      }
      /** The file, as long as it is the one that was opened; else the document as it is on screen. */
      const sendFile = async (): Promise<PrintResult | 'too-large'> => {
        if (tab.stamp) job.stamp = tab.stamp
        const result = await api.print(job)
        if (result.ok || result.reason !== 'changed' || !shownBytes || disposed) return result
        const shown = shownBytes(tab)
        if (shown === 'too-large') return shown
        delete job.stamp
        return sendBytes(shown)
      }
      const sent: Promise<PrintResult | 'too-large'> = bytes === null ? sendFile() : sendBytes(bytes)
      sent
        .then(
          (result) => {
            if (result === 'too-large') {
              if (!disposed) notify('print.tooLarge')
              return
            }
            if (result.ok || result.reason === 'cancelled' || disposed) return
            notify(MESSAGES[result.reason] ?? 'print.failed')
          },
          (error: unknown) => {
            // Only the message: the job (with its password) is never logged.
            console.error('Printing failed:', messageOf(error))
            if (!disposed) notify('print.failed')
          }
        )
        .finally(() => {
          busy = false
          if (!disposed) onProgress(null)
        })
    },
    cancel() {
      if (!busy) return
      if (preparing) {
        cancelled = true
        return
      }
      api.cancelPrint().catch((error: unknown) => {
        console.error('The print job could not be cancelled:', messageOf(error))
      })
    },
    setPassword(tabId, password) {
      if (!disposed) passwords.set(tabId, password)
    },
    keepPasswords(tabIds) {
      const open = new Set(tabIds)
      for (const id of [...passwords.keys()]) if (!open.has(id)) passwords.delete(id)
    },
    dispose() {
      disposed = true
      passwords.clear()
      unsubscribe()
    }
  }
}
