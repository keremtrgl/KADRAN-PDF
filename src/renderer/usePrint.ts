// Printing: one job at a time, with its progress shown in a small panel.
// The passwords of protected tabs are remembered here (in memory only) so
// that they can be printed, and forgotten when their tab closes.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { EngineClient } from './engine/client'
import {
  createPrintController,
  editedBytes,
  shownBytes,
  type DirectOptions,
  type PrintController,
  type PrintProgress
} from './printing'
import { useTabs } from './state/appTabs'
import type { DocModel } from './state/docModel'
import type { Tab } from './state/tabs'

export interface Printing {
  /** The running job's progress; null when no job runs. */
  progress: PrintProgress | null
  /** Prints the tab's document, through the system dialog or straight to a printer (see PrintController.print). */
  print(tab: Tab | undefined, direct?: DirectOptions): void
  cancel(): void
  /** Remembers the password a protected tab was opened with, for printing it. */
  setPassword(id: string, password: string): void
}

/**
 * `notify` is given the i18n key of a message for the user. With `edits`, a
 * document with unsaved changes, or whose file another program replaced or
 * removed, is printed as it is on screen (from a snapshot), not as the file on disk.
 */
export function usePrint(
  notify: (key: string) => void,
  edits?: { engine: Pick<EngineClient, 'snapshot'>; model: Pick<DocModel, 'store'> }
): Printing {
  const notifyRef = useRef(notify)
  notifyRef.current = notify
  const editsRef = useRef(edits)
  editsRef.current = edits
  const [progress, setProgress] = useState<PrintProgress | null>(null)
  const controllerRef = useRef<PrintController | null>(null)

  useEffect(() => {
    const controller = createPrintController({
      api: window.api,
      notify: (message) => notifyRef.current(message),
      onProgress: setProgress,
      documentBytes: (tab) => {
        const current = editsRef.current
        return editedBytes(
          tab,
          current && {
            isDirty: (id) => current.model.store.getState().docs[id]?.dirty ?? false,
            snapshot: (id) => current.engine.snapshot(id)
          }
        )
      },
      shownBytes: (tab) =>
        shownBytes(tab, (id) =>
          editsRef.current ? editsRef.current.engine.snapshot(id) : Promise.reject(new Error('The engine is not there.'))
        )
    })
    controllerRef.current = controller
    const unsubscribe = useTabs.subscribe((state, previous) => {
      if (state.tabs !== previous.tabs) controller.keepPasswords(state.tabs.map((t) => t.id))
    })
    return () => {
      unsubscribe()
      controller.dispose()
      controllerRef.current = null
      setProgress(null)
    }
  }, [])

  const print = useCallback(
    (tab: Tab | undefined, direct?: DirectOptions): void => controllerRef.current?.print(tab, direct),
    []
  )
  const cancel = useCallback((): void => controllerRef.current?.cancel(), [])
  const setPassword = useCallback(
    (id: string, password: string): void => controllerRef.current?.setPassword(id, password),
    []
  )
  return { progress, print, cancel, setPassword }
}
