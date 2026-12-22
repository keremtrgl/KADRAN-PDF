import { lazy, startTransition, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { commitNudge, deleteSelected, nudgeSelected } from './annot/AnnotationLayer'
import { runNotesExport, type NotesExportKind } from './annot/exportNotes'
import { commitGestures, hasOpenEdit, subscribeOpenEdits } from './annot/gestures'
import { EditContext, useEditContextValue, useEditDocs } from './annot/EditContext'
import { useTools } from './annot/toolState'
import { EngineStoppedBanner, ErrorBanner, RepairedNote } from './dialogs/ErrorBanner'
import { Notice, queueNotice, type NoticeAction, type QueuedNotice } from './dialogs/Notice'
import { PasswordDialog } from './dialogs/PasswordDialog'
import { PrintProgress } from './dialogs/PrintProgress'
import { RecoveryDialog } from './dialogs/RecoveryDialog'
import { SaveProblemDialog } from './dialogs/SaveProblemDialog'
import { CancelOnError, UnsavedDialog } from './dialogs/UnsavedDialog'
import type { ConvertKind, ConvertRequest } from './convert/ConvertDialogs'
import type { ConvertDeps } from './convert/run'
import { createEngineClient, type EngineClient } from './engine/client'
import { openPaths, openStartupFiles, reportTabsToMain, tabSettings, useTabs } from './state/appTabs'
import { setSettings, useSettings } from './state/settings'
import { endTour, tourDue } from './help/tourGate'
import { confirmTabClose, confirmWindowClose, type CloseFlowDeps, type UnsavedChoice } from './state/closeFlow'
import { appBookmarks, bookmarkPage } from './state/bookmarks'
import { attachDocLoader, type DocLoader } from './state/docLoader'
import { createDocModel, EMPTY_EDIT_STATE, type DocModel } from './state/docModel'
import { createRecoveryWriter, restoreOffer, watchAutoRecovery, type RecoveryWriter } from './state/recovery'
import {
  canSaveNow,
  createSaveRunner,
  saveTab,
  type SaveChoice,
  type SaveMode,
  type SaveOutcome,
  type SaveProblem
} from './state/saveFlow'
import {
  closeSplit,
  openSplit,
  replaceInSplit,
  splitAfterActivate,
  splitAfterTabs,
  splitSurvivor,
  swapSplit,
  useSplit
} from './state/split'
import { createReopener, type ReopenNotice } from './state/reopen'
import type { Tab } from './state/tabs'
import { BRAND } from '../shared/brand'
import type { RecoveryOffer } from '../shared/ipc'
import type { Lang } from '../shared/lang'
import { sameStamp } from '../shared/stamp'
import { pathKey } from '../shared/util'
import { runCommand } from './commands'
import { createPageActions, withNotices } from './pages/pageActions'
import { openWrittenFile, showWrittenFile, writtenAction, type PageDialogDeps, type WrittenAction } from './pages/dialogKit'
import { PageDialogs, type PageDialogRequest } from './pages/PageDialogs'
import { usePageSelection } from './pages/usePageSelection'
import { matchNudge, matchScrollKey, matchShortcut } from './shortcuts'
import { scrollByKey, scrollsNatively } from './viewer/scrollKeys'
import { useFileDrop } from './useFileDrop'
import { usePresentation } from './usePresentation'
import { usePrint } from './usePrint'
import { Sidebar } from './sidebar/Sidebar'
import { PROBLEM_NOTICE, useReadAloud, useReading } from './speech/useReadAloud'
import type { SearchResults } from './search/types'
import { SearchBar } from './toolbar/SearchBar'
import { TabBar } from './toolbar/TabBar'
import { Toolbar, focusPageBox, type ToolbarPatch } from './toolbar/Toolbar'
import { VIEWER_DOC_ATTR, dropSelectAll, selectAllText } from './viewer/copyAll'
import { ReadingFilters } from './viewer/ReadingFilters'
import { readingStyle } from './viewer/readingModes'
import { ToolsPanel } from './toolbar/ToolsPanel'
import { RENDER_CACHE_BYTES, RenderCache, THUMBNAIL_CACHE_BYTES } from './viewer/renderCache'
import { RenderQueue } from './viewer/renderQueue'
import { Viewer, forgetPlace, goToEdge } from './viewer/Viewer'
import { Welcome } from './welcome/Welcome'
import './app.css'

// The conversion dialogs: loaded the first time a conversion is asked for.
// Nothing of convert/ but types may be imported above.
const ConvertDialogs = lazy(() => import('./convert/ConvertDialogs'))
// The print dialog, the same way: nothing of printDialog/ is imported above.
const PrintDialog = lazy(() => import('./printDialog/PrintDialog'))
// The settings dialog, the same way: nothing of settings/ is imported above.
const SettingsDialog = lazy(() => import('./settings/SettingsDialog'))
// The help panel and its pages, the same way: nothing of help/ is imported above
// but the error log (main.tsx), which collects from the start.
const HelpPanel = lazy(() => import('./help/HelpPanel'))
// The first-run tour, the same way.
const Tour = lazy(() => import('./help/Tour'))
// "Report a bug", the same way.
const ReportDialog = lazy(() => import('./help/ReportDialog'))
// The read aloud bar, the first time something is read; the reader itself
// is loaded then too (speech/useReadAloud.ts).
const SpeechBar = lazy(() => import('./speech/SpeechBar'))

/**
 * Resolves with the tab once it is no longer loading, or with undefined when
 * it was closed first.
 */
function settled(id: string): Promise<Tab | undefined> {
  return new Promise((resolve) => {
    const check = (): boolean => {
      const tab = useTabs.getState().tabs.find((t) => t.id === id)
      if (tab?.status === 'loading') return false
      resolve(tab)
      return true
    }
    if (check()) return
    const unsubscribe = useTabs.subscribe(() => {
      if (check()) unsubscribe()
    })
  })
}

/** The document a dialog was asked for, if it was for one. */
const docOf = (request: PageDialogRequest | ConvertRequest | null): string | undefined =>
  request && 'docId' in request ? request.docId : undefined

const loadRecent = (): ReturnType<typeof window.api.getRecent> => window.api.getRecent()
const removeRecent = (path: string): Promise<void> => window.api.removeRecent(path)

/** A question of UnsavedDialog that waits for its answer. */
interface UnsavedQuestion {
  id: number
  names: string[]
  answer(choice: UnsavedChoice): void
}

export function App(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const [backend, setBackend] = useState<{
    engine: EngineClient
    renders: RenderQueue
    loader: DocLoader
    model: DocModel
    recovery: RecoveryWriter
  } | null>(null)
  const tabs = useTabs((state) => state.tabs)
  const activeId = useTabs((state) => state.activeId)
  const { update, activate, close } = useTabs.getState()
  const tab = tabs.find((t) => t.id === activeId)
  const ready = backend !== null && tab?.status === 'ready' ? tab : undefined
  // Two documents side by side, one of them the active tab (state/split.ts).
  const split = useSplit((state) => state.pair)
  // The zoom on screen of the tab whose viewer reported it last.
  const [shown, setShown] = useState<{ id: string; scale: number } | null>(null)
  // Null until toggled: the setting decides.
  const [sidebarToggled, setSidebarToggled] = useState<boolean | null>(null)
  const showSidebar = useSettings((state) => state.settings.showSidebar)
  const sidebarOpen = sidebarToggled ?? showSidebar
  const readingMode = useSettings((state) => state.settings.readingMode)
  const contrastColors = useSettings((state) => state.settings.contrastColors)
  const reading = readingStyle(readingMode, contrastColors)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchFocus, setSearchFocus] = useState(0)
  const [results, setResults] = useState<SearchResults | null>(null)
  // Short messages, the first one shown (see queueNotice); a new id restarts its time.
  const [notices, setNotices] = useState<QueuedNotice[]>([])
  const noticeId = useRef(0)
  const showNotice = useCallback((text: string, action?: NoticeAction, sticky?: boolean, topic?: string): void => {
    const id = ++noticeId.current
    setNotices((queue) => queueNotice(queue, { id, text, action, sticky, topic }))
  }, [])
  const dismissNotice = useCallback((): void => setNotices((queue) => queue.slice(1)), [])
  const notice = notices[0]
  // Tabs whose "repaired" note was dismissed.
  const [repairedSeen, setRepairedSeen] = useState<ReadonlySet<string>>(() => new Set())
  // The engine's worker failed for good; only a reload brings it back.
  const [engineStopped, setEngineStopped] = useState(false)
  // Unsaved edits found as the page started (RecoveryDialog); null once dealt with.
  const [recoveryOffers, setRecoveryOffers] = useState<RecoveryOffer[] | null>(null)
  const [recoveryBusy, setRecoveryBusy] = useState(false)
  const offersRef = useRef(recoveryOffers)
  offersRef.current = recoveryOffers
  // Set once the offers were looked for (tests wait for it).
  const [recoveryChecked, setRecoveryChecked] = useState(false)
  // The tour: 'menu' when the help menu opened it; 'closed' once an automatic one ended.
  const [tourState, setTourState] = useState<'menu' | 'closed' | null>(null)
  const tourSeen = useSettings((state) => state.settings.tourSeen)
  const saveMode = useSettings((state) => state.settings.saveMode)
  // The window's full screen, as the main process reports it.
  const [fullscreen, setFullscreenShown] = useState(false)
  const toolsOpen = useTools((s) => s.panelOpen)
  const mainRef = useRef<HTMLElement>(null)
  const backendRef = useRef(backend)
  backendRef.current = backend

  useEffect(() => window.api.onFullscreenChange(setFullscreenShown), [])

  // The user opens files. One that is open already becomes the active tab,
  // and shows the new version when another program changed it (state/reopen.ts).
  const reopened = useRef<((ids: string[]) => Promise<void>) | null>(null)
  const openFiles = useCallback(async (paths: string[]): Promise<void> => {
    const keys = new Set(paths.map(pathKey))
    const open = useTabs.getState().tabs.filter((t) => keys.has(pathKey(t.path)))
    await openPaths(paths)
    if (open.length > 0) await reopened.current?.(open.map((t) => t.id))
  }, [])
  /** Set below, from the state of the dialogs: true while something works with the tab's document. */
  const docBusy = useRef<(id: string) => boolean>(() => false)
  const tellReopened = useRef<(notice: ReopenNotice, tab: Tab) => void>(() => {})
  tellReopened.current = (notice, { name, path }) =>
    // Sticky, but for the one that says all is well: the tab shows an old version. Only the latest for a file counts.
    showNotice(t(`reopen.${notice}`, { name }), undefined, notice !== 'loaded', `reopen ${pathKey(path)}`)

  const setFullscreen = useCallback((on: boolean): void => {
    window.api.setFullscreen(on).catch((error: unknown) => console.error('Full screen could not be changed:', error))
  }, [])

  // The one engine of the app. Its worker starts with the app, not with the
  // first file, so MuPDF is already loading while the file is being read.
  useEffect(() => {
    const engine = createEngineClient(
      new Worker(new URL('./engine/pdf.worker.ts', import.meta.url), { type: 'module' }),
      {
        onFailure: (message) => {
          console.error(message)
          setEngineStopped(true)
        },
        // Free text and field values in scripts Helvetica lacks are drawn
        // with a Windows font; main reads it by id (see fonts:read).
        readFont: (id) => window.api.fontsRead(id)
      }
    )
    const renders = new RenderQueue(
      engine,
      new RenderCache(RENDER_CACHE_BYTES),
      undefined,
      new RenderCache(THUMBNAIL_CACHE_BYTES)
    )
    // Every action on a document goes to its recovery log (state/recovery.ts).
    const recovery = createRecoveryWriter({
      api: {
        recoveryStart: window.api.recoveryStart,
        recoveryAppend: window.api.recoveryAppend,
        recoveryStop: window.api.recoveryStop,
        recoveryClear: window.api.recoveryClear,
        recoveryAddSource: window.api.recoveryAddSource
      },
      enabled: () => tabSettings().autoRecovery,
      sourceBytes: engine.sourceBytes
    })
    const model = createDocModel({
      engine,
      evictPages: (docId, pages) => renders.evictPages(docId, pages),
      onAction: (docId, action) =>
        recovery.record(
          docId,
          useTabs.getState().tabs.find((t) => t.id === docId),
          action,
          model.store.getState().docs[docId]?.revision ?? 0
        ),
      onInfo: (docId, info) => {
        const tab = useTabs.getState().tabs.find((t) => t.id === docId)
        if (!tab) return
        useTabs.getState().update(docId, {
          info,
          currentPage: Math.max(0, Math.min(tab.currentPage, info.pageCount - 1))
        })
      },
      pageCount: (docId) => useTabs.getState().tabs.find((t) => t.id === docId)?.info?.pageCount,
      interfaceLanguage: () => i18n.language
    })
    const loader = attachDocLoader({
      store: useTabs,
      readFile: window.api.readFile,
      engine,
      onClosed: (id) => {
        renders.evictDoc(id)
        model.forget(id)
        forgetPlace(id)
        // A tab that closes keeps no log: it was saved, or its changes were let go.
        void recovery.clear(id)
      }
    })
    setBackend({ engine, renders, loader, model, recovery })
    // Auto-recovery turned off: the open documents' logs go at once.
    const stopRecoveryWatch = watchAutoRecovery(recovery, () => useTabs.getState().tabs.map((t) => t.id))
    // What waits for the recovery log is written at once when the window is
    // hidden or the page goes, so a crash then loses nothing.
    const flushRecovery = (): void => void recovery.flushAll()
    document.addEventListener('visibilitychange', flushRecovery)
    window.addEventListener('pagehide', flushRecovery)
    // Edits still on their way, and those the user has begun but not sent
    // (a drag, arrow-key moves), count: a close right after one must ask.
    const stopReporting = reportTabsToMain({
      isDirty: (id) => model.isUnsaved(id) || hasOpenEdit(id),
      subscribe: (fn) => {
        const stopModel = model.store.subscribe(fn)
        const stopOpen = subscribeOpenEdits(fn)
        return () => {
          stopModel()
          stopOpen()
        }
      }
    })
    // Unsaved edits a crash left are offered once the startup files are open
    // (a restore then goes into the clean tab of a restored session).
    let disposed = false
    const recoveryListed = openStartupFiles()
      .then(() => window.api.recoveryList())
      .then(
        (offers) => {
          if (disposed || offers.length === 0) return
          offersRef.current = offers
          setRecoveryOffers(offers)
        },
        (error: unknown) => console.error('The recovery logs could not be listed:', error)
      )
      .finally(() => {
        if (!disposed) setRecoveryChecked(true)
      })
    const reopener = createReopener({
      store: useTabs,
      api: window.api,
      engine,
      // Changes found after a crash that wait to be restored into this tab count too: they fit the old version only.
      isUnsaved: (id) => {
        if (model.isUnsaved(id) || hasOpenEdit(id)) return true
        const base = useTabs.getState().tabs.find((t) => t.id === id)?.base
        return (
          base !== undefined &&
          (offersRef.current ?? []).some((o) => pathKey(o.path) === pathKey(base.path) && sameStamp(o.stamp, base.stamp))
        )
      },
      isBusy: (id) => docBusy.current(id),
      swap: (id, next) => {
        const where = focusPlace(id)
        flushSync(() => {
          replaceInSplit(id, next.id)
          useTabs.getState().replace(id, next)
        })
        handFocus(where, next.id)
      },
      tell: (notice, tab) => tellReopened.current(notice, tab)
    })
    reopened.current = async (ids) => {
      await recoveryListed
      if (!disposed) await reopener.check(ids)
    }
    const unsubscribe = window.api.onOpenFiles((paths) => void openFiles(paths))
    return () => {
      disposed = true
      reopened.current = null
      document.removeEventListener('visibilitychange', flushRecovery)
      window.removeEventListener('pagehide', flushRecovery)
      unsubscribe()
      stopRecoveryWatch()
      stopReporting()
      loader.detach()
      setBackend(null)
      engine.dispose()
    }
  }, [])

  const onOpen = useCallback(async (): Promise<void> => {
    try {
      const paths = await window.api.openFileDialog()
      if (paths.length > 0) await openFiles(paths)
    } catch (error) {
      console.error('The open dialog failed:', error)
    }
  }, [])

  // Side by side: the panes follow the tabs, in the same update, so a pane
  // never shows a closed document. Another tab made active takes the active
  // pane; a pane's tab that closes, fails or asks for a password ends the
  // split. A tab still loading may sit in a pane (it shows once open).
  useEffect(
    () =>
      useTabs.subscribe((state, prev) => {
        const pair = useSplit.getState().pair
        if (!pair) return
        const shown = new Set(state.tabs.filter((t) => t.status === 'ready' || t.status === 'loading').map((t) => t.id))
        let next = splitAfterTabs(pair, shown)
        if (state.activeId !== prev.activeId) next = splitAfterTabs(splitAfterActivate(next, prev.activeId, state.activeId), shown)
        if (next === pair) return
        useSplit.setState({ pair: next })
        if (next) return
        // The active pane's tab was closed: the other pane's document stays on
        // screen, not the closed tab's neighbour.
        const survivor = splitSurvivor(pair, new Set(state.tabs.map((t) => t.id)))
        if (survivor && survivor !== state.activeId && !state.tabs.some((t) => t.id === prev.activeId)) {
          state.activate(survivor)
        }
      }),
    []
  )

  // "Open another PDF…" of the side by side menu: the file opens in a tab as
  // usual and, once it is open, is shown beside the document that was active.
  const onOpenBeside = useCallback(async (): Promise<void> => {
    const from = useTabs.getState().activeId
    if (!from) return
    let last: string
    try {
      const paths = await window.api.openFileDialog()
      if (paths.length === 0) return
      last = pathKey(paths[paths.length - 1])
      await openFiles(paths)
    } catch (error) {
      console.error('The open dialog failed:', error)
      return
    }
    const id = useTabs.getState().tabs.find((t) => pathKey(t.path) === last)?.id
    if (!id || id === from) return
    const opened = await settled(id)
    const { tabs: now, activeId: current, activate: activateTab } = useTabs.getState()
    // Not open after all, or the user has gone on to another tab meanwhile.
    if (opened?.status !== 'ready' || current !== id) return
    if (now.find((t) => t.id === from)?.status !== 'ready') return
    activateTab(from)
    openSplit(from, id)
  }, [])

  // A recent file that is gone is not opened in a tab: it leaves the list.
  const onOpenRecent = useCallback(
    async (path: string): Promise<void> => {
      await openFiles([path])
      const key = pathKey(path)
      const opened = useTabs.getState().tabs.find((t) => pathKey(t.path) === key)
      if (!opened) return
      const result = await settled(opened.id)
      if (result?.status !== 'error' || result.error !== 'not-found') return
      try {
        await window.api.removeRecent(path)
      } catch (error) {
        console.error('The recent file could not be removed:', error)
      }
      useTabs.getState().close(opened.id)
      showNotice(t('welcome.notFound'))
    },
    [showNotice, t]
  )

  // A message for the user, by its i18n key.
  const notify = useCallback((key: string): void => showNotice(t(key)), [showNotice, t])
  const notifyRef = useRef(notify)
  notifyRef.current = notify

  // The window crashed again and again and came back without its tabs: the
  // main process tells this page load, once.
  useEffect(() => {
    window.api.takeStartupNotice().then(
      (notice) => {
        if (notice === 'crash-loop') notifyRef.current('engine.crashLoop')
      },
      (error: unknown) => console.error('The startup notice could not be fetched:', error)
    )
  }, [])

  // A shortcut or another program named a file that is not there.
  useEffect(() => window.api.onFileMissing(() => notifyRef.current('welcome.notFound')), [])

  useFileDrop(openFiles, notify)

  // Read aloud (speech/): why a reading did not start or stopped early is told as a notice.
  const readAloud = useReadAloud({
    renders: backend?.renders,
    uiLang: () => i18n.language,
    onProblem: (problem) => {
      if (problem === 'no-voice') {
        showNotice(t(PROBLEM_NOTICE[problem]), {
          label: t('speech.addVoice'),
          run: () =>
            void window.api.openSpeechSettings().catch((error: unknown) => console.error('The speech settings could not be opened:', error))
        })
      } else {
        showNotice(t(PROBLEM_NOTICE[problem]))
      }
    }
  })
  const readingStatus = useReading((s) => s.status)
  const readingDoc = useReading((s) => s.docId)
  const readingPage = useReading((s) => s.page)
  const readingRects = useReading((s) => s.rects)
  const readingKey = useReading((s) => s.key)
  const readingVoice = useReading((s) => s.voice)
  const readingEngine = useReading((s) => s.engine)
  /** The sentence read aloud, for the viewer of its document. */
  const readingMark = useMemo(
    () => (readingPage === null ? null : { page: readingPage, rects: readingRects, key: readingKey }),
    [readingPage, readingRects, readingKey]
  )

  const printing = usePrint(notify, backend ?? undefined)
  const { print, cancel: cancelPrint, setPassword: setPrintPassword } = printing
  // A job runs: Ctrl+P and the Print button do nothing meanwhile.
  const printBusy = useRef(false)
  printBusy.current = printing.progress !== null
  // The document the print dialog is open for (printDialog/PrintDialog.tsx), until it closes.
  const [printDialogId, setPrintDialogId] = useState<string | null>(null)
  const closePrintDialog = useCallback((): void => setPrintDialogId(null), [])
  // Ctrl+P and the Print button open the print dialog for the active
  // document; one that may not be printed is not offered it.
  const onPrint = useCallback((): void => {
    const { tabs: all, activeId: id } = useTabs.getState()
    const doc = all.find((t) => t.id === id)
    if (printBusy.current || doc?.status !== 'ready' || !doc.info) return
    if (!doc.info.permissions.print) {
      notifyRef.current('print.notPermitted')
      return
    }
    startTransition(() => setPrintDialogId(doc.id))
  }, [])
  /** The print dialog's document, while it is open and loaded. */
  const printTab = useCallback(
    (id: string): Tab | undefined => useTabs.getState().tabs.find((t) => t.id === id && t.status === 'ready' && t.info),
    []
  )

  // The settings dialog (settings/SettingsDialog.tsx), while it is open: the tab it opened on.
  const [settingsTab, setSettingsTab] = useState<string | null>(null)
  const openSettings = useCallback(
    // Called from a click too: only a string is a tab.
    (tab?: string): void => startTransition(() => setSettingsTab(typeof tab === 'string' ? tab : 'general')),
    []
  )
  const closeSettings = useCallback((): void => setSettingsTab(null), [])

  // The help panel (help/HelpPanel.tsx), while it is shown: the page asked
  // for last, and a count of the requests (the same page asked again, or F1
  // while it is open, still goes there and takes the focus).
  const [help, setHelp] = useState<{ page?: string; request: number } | null>(null)
  const openHelp = useCallback(
    (page?: string): void =>
      startTransition(() =>
        setHelp((was) => ({ page: typeof page === 'string' ? page : undefined, request: (was?.request ?? 0) + 1 }))
      ),
    []
  )
  const closeHelp = useCallback((): void => setHelp(null), [])

  // The bug report dialog (help/ReportDialog.tsx), while it is open.
  const [reportOpen, setReportOpen] = useState(false)
  const openReport = useCallback((): void => startTransition(() => setReportOpen(true)), [])
  const closeReport = useCallback((): void => setReportOpen(false), [])

  const tabId = tab?.id
  const onScale = useCallback(
    (scale: number): void => {
      if (tabId) setShown({ id: tabId, scale })
    },
    [tabId]
  )
  const onChange = useCallback(
    (patch: ToolbarPatch): void => {
      if (tabId) update(tabId, patch)
    },
    [tabId, update]
  )
  const onGoto = useCallback((page: number): void => onChange({ currentPage: page }), [onChange])

  // Opens the search bar, or gives its box the focus again.
  const canSearch = ready !== undefined
  const openSearch = useCallback((): void => {
    if (!canSearch) return
    setSearchOpen(true)
    setSearchFocus((n) => n + 1)
  }, [canSearch])
  const closeSearch = useCallback((): void => setSearchOpen(false), [])

  // Save As dialogs that are open: the user is being asked something.
  const saveDialogs = useRef(0)
  const showSaveDialog = useCallback((suggested: string): Promise<string | null> => {
    saveDialogs.current++
    return window.api.showSaveDialog(suggested).finally(() => {
      saveDialogs.current--
    })
  }, [])
  /** True while the user has a question about closing or saving in front of them. */
  const userAsked = (): boolean =>
    unsavedRef.current !== null || questionsRef.current.length > 0 || saveDialogs.current > 0

  // One save at a time per tab: a second Ctrl+S while the first one still
  // runs (or asks something) gets the running one. The save itself is set
  // below, once its dependencies exist.
  const runSave = useRef<(id: string, mode: SaveMode) => Promise<SaveOutcome>>(async () => 'cancelled')
  const [saves] = useState(() => createSaveRunner((id, mode) => runSave.current(id, mode)))

  // Closing a tab: where the focus was when the close was asked for decides
  // where it goes. On the closed tab (its name or ×) it moves to the tab that
  // is now active; in the document area it stays there (the area itself
  // takes it once the closed document's element is gone), so the page keys
  // keep working; anywhere else (nowhere, say) it is left alone. The close is
  // committed to the DOM at once and the focus handed over in the same task,
  // so it never waits for a frame (frames can be held back while the window
  // is busy or hidden).
  const focusPlace = useCallback((id: string): 'tab' | 'document' | null => {
    const focused = document.activeElement
    const tabEl = document.getElementById(`tab-${id}`)?.closest('.tab')
    if (focused && tabEl?.contains(focused)) return 'tab'
    return focused && mainRef.current?.contains(focused) ? 'document' : null
  }, [])
  /** Hands the focus, lost with a tab's element, to the tab `next` or the document area (see above). */
  const handFocus = useCallback((where: 'tab' | 'document' | null, next: string | null): void => {
    if (!where) return
    const now = document.activeElement
    if (now && now !== document.body && now.isConnected) return
    const target = (where === 'tab' && next && document.getElementById(`tab-${next}`)) || mainRef.current
    target?.focus()
  }, [])
  const closeNow = useCallback(
    (id: string, where: 'tab' | 'document' | null): void => {
      flushSync(() => close(id))
      handFocus(where, useTabs.getState().activeId)
    },
    [close, handFocus]
  )

  // The question about unsaved changes (UnsavedDialog), one at a time. A
  // window close (or quit) outranks a tab close, whose question is answered
  // Cancel (the tab stays); a tab close while a question is open asks
  // nothing and closes nothing.
  const [unsavedQuestion, setUnsavedQuestion] = useState<UnsavedQuestion | null>(null)
  const unsavedRef = useRef<UnsavedQuestion | null>(null)
  const unsavedId = useRef(0)
  const askUnsaved = useCallback(
    (names: string[], forWindow: boolean): Promise<UnsavedChoice> =>
      new Promise((resolve) => {
        const current = unsavedRef.current
        if (current && !forWindow) {
          resolve('cancel')
          return
        }
        current?.answer('cancel')
        const question: UnsavedQuestion = {
          id: ++unsavedId.current,
          names,
          answer: (choice) => {
            // Answered once: a second click (or a failing dialog after an answer) changes nothing.
            if (unsavedRef.current !== question) return
            unsavedRef.current = null
            setUnsavedQuestion(null)
            resolve(choice)
          }
        }
        unsavedRef.current = question
        setUnsavedQuestion(question)
      }),
    []
  )
  /** True when the document has unsaved changes, edits on their way or begun included. */
  const isUnsaved = useCallback(
    (id: string): boolean => (backendRef.current?.model.isUnsaved(id) ?? false) || hasOpenEdit(id),
    []
  )
  /** What closing asks with (see state/closeFlow.ts), for a tab or for the window. */
  const closeFlow = useCallback(
    (forWindow: boolean): CloseFlowDeps => ({
      tabs: () => useTabs.getState().tabs.map(({ id, name }) => ({ id, name })),
      isDirty: isUnsaved,
      revision: (id) => backendRef.current?.model.store.getState().docs[id]?.revision ?? 0,
      inFlight: (id) => saves.inFlight(id),
      flush: commitGestures,
      idle: (id) => backendRef.current?.model.idle(id) ?? Promise.resolve(),
      save: (id) => saves.save(id, 'save'),
      ask: (names) => askUnsaved(names, forWindow),
      waiting: () => notifyRef.current('unsaved.waiting')
    }),
    [saves, askUnsaved, isUnsaved]
  )

  // Ctrl+W, the tab's ×, a middle click on it. A tab with unsaved changes
  // is asked about first; one that is being saved waits for the save (it
  // holds its document, and may still ask something), and is asked about
  // when it is still unsaved after it: a save that failed or was cancelled
  // never closes the tab by itself.
  const closeTab = useCallback(
    (id: string): void => {
      const where = focusPlace(id)
      const flow = closeFlow(false)
      // A drag or arrow-key moves the user began are sent first: then they
      // count as unsaved. Nothing to ask and nothing running: closed at
      // once, in this task.
      flow.flush()
      if (!flow.inFlight(id) && !flow.isDirty(id)) {
        closeNow(id, where)
        return
      }
      confirmTabClose(id, flow).then(
        (ok) => {
          if (ok) closeNow(id, where)
        },
        // The tab and its changes stay.
        (error: unknown) => console.error('Closing the tab failed:', error)
      )
    },
    [focusPlace, closeFlow, closeNow]
  )

  // The main process asks before the window closes or the app quits while a
  // document has unsaved changes (see main/closeGuard.ts). Anything that
  // goes wrong keeps the window: the user can always choose again. The main
  // process sends the request again when the user tries to close once more
  // while it waits: the close that runs answers it, and holds it while the
  // user has a question in front of them (so the main process does not
  // think the page stopped answering).
  const closeFlowRef = useRef(closeFlow)
  closeFlowRef.current = closeFlow
  const windowClosing = useRef(false)
  useEffect(
    () =>
      window.api.onCloseRequest(() => {
        if (windowClosing.current) {
          if (userAsked()) window.api.holdClose()
          return
        }
        windowClosing.current = true
        // Windows may end the app while the user is asked: what waits is written first.
        void backendRef.current?.recovery.flushAll()
        confirmWindowClose(closeFlowRef.current(true))
          .then(
            (ok) => {
              // The logs stay until the window really closes: the main process
              // removes them then (main/index.ts, saveForQuit), since a close
              // can still be called off after this answer.
              window.api.answerClose(ok)
            },
            (error: unknown) => {
              console.error('Closing the window failed:', error)
              window.api.answerClose(false)
            }
          )
          .finally(() => {
            windowClosing.current = false
          })
      }),
    []
  )

  // The questions a save asks (SaveProblemDialog), one at a time; several
  // tabs saving at once wait in line.
  const [questions, setQuestions] = useState<{ id: number; problem: SaveProblem; answer(choice: SaveChoice): void }[]>(
    []
  )
  const questionsRef = useRef(questions)
  questionsRef.current = questions
  const questionId = useRef(0)
  const ask = useCallback(
    (problem: SaveProblem): Promise<SaveChoice> =>
      new Promise((resolve) => {
        const question = {
          id: ++questionId.current,
          problem,
          answer: (choice: SaveChoice): void => {
            setQuestions((all) => all.filter((q) => q !== question))
            resolve(choice)
          }
        }
        setQuestions((all) => [...all, question])
      }),
    []
  )

  runSave.current = (id, mode) => {
    if (!backend) return Promise.resolve('cancelled')
    // A drag that is going on sends its edit first, so it is part of the
    // save and never made against the document the save moves on to.
    commitGestures()
    const { engine, model } = backend
    return saveTab(id, mode, {
      model,
      engine,
      api: {
        // The edits still waiting for the recovery log go out as well, so
        // that main can note there that all of them are in the file.
        saveFile: (req) => {
          void backend.recovery.flushAll()
          return window.api.saveFile({ ...req, log: id })
        },
        showSaveDialog
      },
      getTab: (tabId) => useTabs.getState().tabs.find((t) => t.id === tabId),
      updateTab: (tabId, patch) => useTabs.getState().update(tabId, patch),
      isOpenElsewhere: (path, tabId) => {
        const key = pathKey(path)
        return useTabs.getState().tabs.some((t) => t.id !== tabId && pathKey(t.path) === key)
      },
      ask,
      // The bookmarks go along to the file a Save As wrote, also when the
      // document could not be moved onto it (they stay in the profile, never
      // in the PDF), and follow the pages a page op moved or removed.
      onWritten: (_tabId, from, to, origins) =>
        void appBookmarks()
          .copy(from, to, origins)
          .then((ok) => {
            if (!ok) notify('bookmarks.notMoved')
          }),
      // 'save-as': Ctrl+S, and Save in the question about unsaved changes, ask where every time.
      saveMode: () => useSettings.getState().settings.saveMode,
      // Sticky: what it says about the file must not go unseen.
      notify: (notice) => showNotice(t('save.removedContentKept', { name: notice.name }), undefined, true),
      // The document was moved onto the written file: its recovery log is
      // done; the next edit begins a new one on that file.
      onSaved: (tabId) => void backend.recovery.clear(tabId)
    })
  }
  const save = useCallback((id: string, mode: SaveMode): Promise<SaveOutcome> => saves.save(id, mode), [saves])

  // The recovery dialog's answers, one at a time (its buttons wait meanwhile).
  const dropOffer = useCallback((id: string): void => {
    setRecoveryOffers((offers) => {
      const rest = offers?.filter((o) => o.id !== id) ?? []
      return rest.length > 0 ? rest : null
    })
  }, [])
  const restoreRecovery = useCallback(
    async (offer: RecoveryOffer): Promise<void> => {
      if (!backend) return
      const { model, recovery } = backend
      setRecoveryBusy(true)
      try {
        const outcome = await restoreOffer(offer, {
          api: {
            recoveryRead: window.api.recoveryRead,
            recoveryReadSource: window.api.recoveryReadSource,
            recoveryClear: window.api.recoveryClear,
            fontsRead: window.api.fontsRead
          },
          engine: backend.engine,
          tabs: () => useTabs.getState().tabs,
          open: (path) => openPaths([path]),
          settled,
          model: {
            replay: model.replay,
            isUnsaved: (id) => model.isUnsaved(id) || hasOpenEdit(id),
            history: (id) => model.store.getState().docs[id]?.revision ?? 0
          },
          writer: recovery,
          close: (id) => useTabs.getState().close(id)
        })
        if (outcome === 'restored') dropOffer(offer.id)
        else showNotice(t(outcome === 'busy' ? 'recovery.busy' : 'recovery.failed', { name: offer.name }))
      } finally {
        setRecoveryBusy(false)
      }
    },
    [backend, dropOffer, showNotice, t]
  )
  const discardRecovery = useCallback(
    async (offers: RecoveryOffer[]): Promise<void> => {
      setRecoveryBusy(true)
      try {
        for (const offer of offers) {
          await window.api.recoveryClear(offer.id).catch(() => {})
          dropOffer(offer.id)
        }
      } finally {
        setRecoveryBusy(false)
      }
    },
    [dropOffer]
  )

  // One notes export at a time; a second click while one runs does nothing.
  const [exporting, setExporting] = useState(false)
  const exportingRef = useRef(false)
  const exportNotes = useCallback(
    (kind: NotesExportKind): void => {
      const { tabs: all, activeId: id } = useTabs.getState()
      const doc = all.find((t) => t.id === id)
      if (!backend || !doc || exportingRef.current) return
      exportingRef.current = true
      setExporting(true)
      const { engine, model } = backend
      void runNotesExport(kind, {
        fileName: doc.name,
        t,
        lang: i18n.language as Lang,
        now: Date.now,
        flush: commitGestures,
        idle: () => model.idle(doc.id),
        notes: () => engine.notes(doc.id),
        notesPdf: engine.notesPdf,
        // The dialog starts in the document's folder.
        save: (k, name, bytes) => window.api.saveExport(k, name, bytes, doc.path),
        tell: showNotice
      }).finally(() => {
        exportingRef.current = false
        setExporting(false)
      })
    },
    [backend, t, i18n, showNotice]
  )
  const editDocs = useEditDocs(backend?.model)
  const isDirty = useCallback((id: string): boolean => editDocs[id]?.dirty ?? false, [editDocs])
  const editContext = useEditContextValue(backend, notify)

  const presentation = usePresentation({
    readyId: ready?.id,
    fullscreen,
    setFullscreen,
    update,
    // The page only shows while presenting: nothing stays selected, and
    // nothing is read aloud (the reading bar is not shown there).
    onStart: () => {
      readAloud.stop()
      closeSearch()
      useTools.getState().select(null)
    }
  })
  const presenting = presentation.tabId !== null
  const speechBarShown = readAloud.reader !== null && readingStatus !== 'idle' && !presenting
  // The panes on screen: none while presenting (only the active document shows).
  const panes =
    split && !presenting
      ? (['left', 'right'] as const).map((side) => ({ side, id: split[side], doc: tabs.find((t) => t.id === split[side]) }))
      : null
  const besideId = split ? (split.left === activeId ? split.right : split.left) : null

  const readyEdit = (ready && editDocs[ready.id]) || EMPTY_EDIT_STATE
  // Text being typed into a field or a note, not sent yet: Save sends and writes it.
  const readyOpenEdit = useSyncExternalStore(subscribeOpenEdits, () => ready !== undefined && hasOpenEdit(ready.id))
  const readyCanAnnotate = ready?.info?.permissions.annotate === true
  // The page organizer of the sidebar: its selection follows the pages
  // through page ops; the actions tell the user what went wrong.
  const [pageSelection, setPageSelection] = usePageSelection(ready?.id, readyEdit, ready?.info?.pageCount ?? 0)
  // The page dialog open (pages/PageDialogs.tsx), one at a time.
  const [pageDialog, setPageDialog] = useState<PageDialogRequest | null>(null)
  // The sidebar shows the thumbnails (not the outline or the bookmarks); it says so as it comes.
  const [thumbnailsShown, setThumbnailsShown] = useState(true)
  const closePageDialog = useCallback((): void => setPageDialog(null), [])
  // A file a page tool wrote, opened from its message (main allows it to be read).
  const openWritten = useCallback(
    (path: string): Promise<void> => openWrittenFile(path, { api: window.api, open: openFiles, notify }),
    [notify, openFiles]
  )
  /** The button of a message about a file (or folder) just written. */
  const writtenButton = useCallback(
    (action: WrittenAction | undefined): NoticeAction | undefined =>
      writtenAction(
        action,
        { open: t('pages.open'), show: t('convert.showInFolder') },
        {
          open: (path) => void openWritten(path),
          show: (path) => void showWrittenFile(path, { api: window.api, notify })
        }
      ),
    [t, openWritten, notify]
  )
  const pageDialogDeps = useMemo(
    (): PageDialogDeps | null =>
      backend && {
        engine: backend.engine,
        api: window.api,
        model: backend.model,
        notify: (notice, written, offer = 'open') =>
          showNotice(
            t(notice.key, notice.values ?? {}),
            written === undefined ? undefined : writtenButton({ kind: offer, path: written })
          )
      },
    [backend, t, showNotice, writtenButton]
  )
  // The conversion asked for last (convert/ConvertDialogs.tsx), until its dialog closes.
  const [convertRequest, setConvertRequest] = useState<ConvertRequest | null>(null)
  const closeConvert = useCallback((): void => setConvertRequest(null), [])
  // A document something works with is not taken away for a new version of its file.
  docBusy.current = (id) =>
    saves.inFlight(id) !== undefined ||
    printing.progress !== null ||
    exportingRef.current ||
    recoveryBusy ||
    [printDialogId, docOf(pageDialog), docOf(convertRequest)].includes(id)
  const onConvert = (kind: ConvertKind): void => {
    if (kind === 'images-to-pdf' || kind === 'word-to-pdf') setConvertRequest({ kind })
    else if (ready) setConvertRequest({ kind, docId: ready.id })
  }
  const convertDeps = useMemo(
    (): ConvertDeps | null =>
      backend && {
        engine: backend.engine,
        api: window.api,
        model: backend.model,
        t: (key, values) => t(key, values ?? {}),
        notify: (notice, action) => showNotice(t(notice.key, notice.values ?? {}), writtenButton(action)),
        openWritten
      },
    [backend, t, showNotice, openWritten, writtenButton]
  )
  const pageActions = useMemo(
    () =>
      backend &&
      withNotices(
        createPageActions({
          model: backend.model,
          engine: backend.engine,
          api: window.api,
          tab: (id) => useTabs.getState().tabs.find((other) => other.id === id),
          t: (key, values) => t(key, values ?? {}),
          // Extracting from an encrypted document asks about a password first [KS-4].
          openExtractDialog: (docId, pages) => setPageDialog({ kind: 'extract', docId, pages })
        }),
        (notice) =>
          showNotice(
            t(notice.key, notice.values ?? {}),
            writtenButton(notice.open === undefined ? undefined : { kind: 'open', path: notice.open })
          )
      ),
    [backend, t, showNotice, writtenButton]
  )
  const readyPages = ready?.info?.permissions.pages === true
  // A selection the sidebar does not show (closed, or on another view) is
  // not acted on: the current page is.
  const selectedPages = sidebarOpen && !presenting && thumbnailsShown ? pageSelection.pages : []
  // A document that may not be annotated leaves only the select tool; the
  // tool in use comes back on the next one that may.
  const readyId = ready?.id
  useEffect(() => {
    if (readyId !== undefined) useTools.getState().setAnnotatable(readyCanAnnotate)
  }, [readyId, readyCanAnnotate])

  // The one key handler of the window. A key a component handled already
  // (the search box's Esc, the tab list's arrows) comes defaultPrevented;
  // menus and dialogs stop their Esc from getting here at all. While a
  // modal dialog is open (the password) no shortcut works.
  const contextRef = useRef<Parameters<typeof runCommand>[1] | null>(null)
  contextRef.current = {
    doc: ready,
    scale: ready && shown?.id === ready.id ? shown.scale : null,
    activeId,
    presenting,
    searchOpen,
    fullscreen,
    sidebarOpen,
    open: () => void onOpen(),
    closeTab,
    nextTab: () => useTabs.getState().next(),
    prevTab: () => useTabs.getState().prev(),
    find: openSearch,
    goToPage: () => void focusPageBox(),
    goToEdge,
    print: onPrint,
    change: onChange,
    setFullscreen,
    startPresentation: presentation.start,
    stopPresentation: presentation.stop,
    closeSearch,
    setSidebarOpen: setSidebarToggled,
    save: (id) => void save(id, 'save'),
    saveAs: (id) => void save(id, 'save-as'),
    undo: (id) => void backend?.model.undo(id),
    redo: (id) => void backend?.model.redo(id),
    annotEscape: () => {
      const { tool, selection, setTool, select } = useTools.getState()
      if (tool !== 'select') {
        setTool('select')
        return true
      }
      if (!selection) return false
      select(null)
      return true
    },
    deleteSelection: (id) => deleteSelected(id),
    // Never touches the document: the tab stays as saved as it was. The
    // label is the default one (''), shown as "Page N" in the current language.
    // The page is stored as the saved file's page it came from (page ops).
    addBookmark: (doc) => {
      const origins = backend?.model.store.getState().docs[doc.id]?.origins ?? null
      void bookmarkPage(appBookmarks(), doc.path, doc.currentPage, origins, notify)
    },
    openSettings,
    selectAll: selectAllText,
    openHelp,
    readAloud: readAloud.start,
    readAloudPause: readAloud.togglePause,
    readAloudStop: readAloud.stop
  }
  // Ctrl+A selected all of the document that was active; another one is now.
  useEffect(() => {
    dropSelectAll()
  }, [activeId])

  // Reading aloud stops when its document is no longer on screen (closed,
  // or another tab took its place; the other pane of a split may be used
  // meanwhile), and when its pages changed.
  const shownDocs = panes ? panes.filter((p) => p.doc?.status === 'ready').map((p) => p.id) : ready ? [ready.id] : []
  const readingShown = readingDoc !== null && shownDocs.includes(readingDoc)
  const stopReading = readAloud.stop
  useEffect(() => {
    if (readingDoc !== null && !readingShown) stopReading()
  }, [readingDoc, readingShown, stopReading])
  const readingRev = readingDoc === null ? undefined : editDocs[readingDoc]?.allRev
  const readRev = useRef<{ docId: string | null; rev: number | undefined }>({ docId: null, rev: undefined })
  useEffect(() => {
    const was = readRev.current
    readRev.current = { docId: readingDoc, rev: readingRev }
    if (readingDoc !== null && was.docId === readingDoc && was.rev !== readingRev) stopReading()
  }, [readingDoc, readingRev, stopReading])
  /** The arrow keys move the selected annotation of the active document; false when nothing of it is selected. */
  const nudgeRef = useRef<(dx: number, dy: number) => boolean>(() => false)
  nudgeRef.current = (dx, dy) => ready !== undefined && !presenting && nudgeSelected(ready.id, ready.rotation, dx, dy)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const ctx = contextRef.current
      if (!ctx || e.defaultPrevented || e.isComposing) return
      if (document.querySelector('[aria-modal="true"]')) return
      const nudge = matchNudge(e)
      if (nudge && nudgeRef.current(nudge.dx, nudge.dy)) {
        e.preventDefault()
        return
      }
      const command = matchShortcut(e, { presentation: ctx.presenting })
      if (command && runCommand(command, ctx, e.repeat)) {
        e.preventDefault()
        return
      }
      // A key that scrolls, where the browser would scroll nothing (the
      // focus around the viewer, not inside it): it scrolls the document.
      const scroll = matchScrollKey(e)
      if (!scroll || scrollsNatively(e.target, scroll.axis)) return
      const { activeId: id } = useTabs.getState()
      const root = id === null ? null : document.querySelector<HTMLElement>(`[${VIEWER_DOC_ATTR}="${CSS.escape(id)}"]`)
      if (!root) return
      e.preventDefault()
      scrollByKey(root, scroll)
    }
    // The presses of a held arrow key make one move (one undo step), sent when it is released.
    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.key.startsWith('Arrow')) commitNudge()
    }
    const onBlur = (): void => commitNudge()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  // Never over a question: recovery, unsaved changes, a save problem or a password.
  const questionOpen =
    recoveryOffers !== null || unsavedQuestion !== null || questions.length > 0 || tab?.status === 'needs-password'
  const tourOpen = tourState === 'menu' || (tourState === null && tourDue({ tourSeen, recoveryChecked, questionOpen }))
  const closeTour = useCallback((): void => {
    endTour(tourState === 'menu', () => void setSettings({ tourSeen: true }))
    setTourState('closed')
  }, [tourState])
  const showTour = useCallback((): void => setTourState('menu'), [])

  const onRestart = useCallback((): void => {
    window.api.restartWindow().catch((error: unknown) => console.error('The window could not be restarted:', error))
  }, [])

  return (
    <EditContext.Provider value={editContext}>
      <div
        className={presenting ? 'app app-presenting' : 'app'}
        data-recovery-checked={recoveryChecked ? '' : undefined}
        // The reading bar is shown: passing notices go above it (app.css).
        data-speech-bar={speechBarShown ? '' : undefined}
        data-reading-mode={readingMode}
        style={
          {
            '--reading-filter': reading.filter,
            '--reading-page-bg': reading.pageBackground,
            '--reading-mark': reading.mark
          } as React.CSSProperties
        }
      >
        <ReadingFilters colors={contrastColors} />
        {engineStopped && <EngineStoppedBanner onRestart={onRestart} />}
        {tabs.length > 0 && !presenting && (
          <TabBar
            tabs={tabs}
            activeId={activeId}
            besideId={besideId}
            isDirty={isDirty}
            onActivate={activate}
            onClose={closeTab}
            onShowInFolder={(id) => {
              const path = useTabs.getState().tabs.find((other) => other.id === id)?.path
              if (path) void showWrittenFile(path, { api: window.api, notify })
            }}
            onCopyPath={(id) => {
              const path = useTabs.getState().tabs.find((other) => other.id === id)?.path
              if (!path) return
              window.api.copyText(path).then(
                (ok) => notify(ok ? 'tabs.pathCopied' : 'report.copyFailed'),
                (error: unknown) => {
                  console.error('The path could not be copied:', error)
                  notify('report.copyFailed')
                }
              )
            }}
          />
        )}
        {!presenting && (
          <Toolbar
            tab={tab}
            scale={shown && shown.id === tabId ? shown.scale : null}
            onChange={onChange}
            sidebarOpen={sidebarOpen}
            onOpen={() => void onOpen()}
            // As Ctrl+S and Ctrl+Shift+S: Save is off while there is nothing
            // to save or the document is being saved.
            onSave={() => {
              if (ready) void save(ready.id, 'save')
            }}
            onSaveAs={() => {
              if (ready) void save(ready.id, 'save-as')
            }}
            canSave={canSaveNow(readyEdit, saveMode, readyOpenEdit)}
            onToggleSidebar={() => setSidebarToggled(!sidebarOpen)}
            onSearch={openSearch}
            onPrint={onPrint}
            onFullscreen={() => setFullscreen(!fullscreen)}
            onSettings={openSettings}
            onHelp={openHelp}
            onTour={showTour}
            onAbout={() => openSettings('about')}
            onReport={openReport}
            readingMode={readingMode}
            onReadingMode={(mode) => void setSettings({ readingMode: mode })}
            toolsOpen={toolsOpen}
            onToggleTools={() => useTools.getState().setPanelOpen(!toolsOpen)}
            fullscreen={fullscreen}
            split={{
              others: tabs.filter((t) => t.status === 'ready' && t.id !== activeId).map(({ id, name }) => ({ id, name })),
              besideId,
              onBeside: (id) => {
                if (ready && id !== besideId) openSplit(ready.id, id)
              },
              onOpenOther: () => void onOpenBeside(),
              onSwap: swapSplit,
              onClose: closeSplit
            }}
            onNoSuchPage={(total) => showNotice(t('toolbar.noSuchPage', { total }))}
            onLeavePageBox={() => mainRef.current?.focus({ preventScroll: true })}
            onReadAloud={() => {
              if (ready) readAloud.start(ready)
            }}
          />
        )}
        <main ref={mainRef} className="app-content" tabIndex={-1}>
          {backend && pageActions && ready && sidebarOpen && !presenting && (
            <Sidebar
              tab={ready}
              renders={backend.renders}
              onGoto={onGoto}
              onPagesShown={setThumbnailsShown}
              organizer={{
                selection: pageSelection,
                onSelect: setPageSelection,
                canEdit: readyPages && !readyEdit.saving,
                disabledReason: readyPages ? null : t('pages.disabled.restricted'),
                canExtract: ready.info?.permissions.owner === true,
                actions: pageActions
              }}
            />
          )}
          <div className="app-document">
            {tabs.length === 0 && (
              <Welcome
                onOpen={() => void onOpen()}
                onOpenRecent={(path) => void onOpenRecent(path)}
                loadRecent={loadRecent}
                removeRecent={removeRecent}
                onConvert={onConvert}
                onMerge={() => setPageDialog({ kind: 'merge-files' })}
                onSettings={openSettings}
                onHelp={openHelp}
              />
            )}
            {tab?.status === 'error' && <ErrorBanner key={tab.id} kind={tab.error} onClose={() => closeTab(tab.id)} />}
            {backend && tab?.status === 'needs-password' && (
              <PasswordDialog
                key={tab.id}
                name={tab.name}
                onSubmit={async (password) => {
                  const outcome = await backend.loader.unlock(tab.id, password)
                  // Kept for printing this tab; forgotten when it closes.
                  if (outcome === 'done') setPrintPassword(tab.id, password)
                  return outcome
                }}
                onCancel={() => close(tab.id)}
              />
            )}
            {backend && panes && (
              <div className="split" data-split="">
                {panes.map(({ side, id, doc }) => {
                  const isActive = id === activeId
                  return (
                    <div
                      key={side}
                      className="split-pane"
                      data-pane={side}
                      data-active={isActive ? '' : undefined}
                      role="region"
                      aria-label={t(side === 'left' ? 'split.left' : 'split.right', { name: doc?.name ?? '' })}
                      // A press or the focus in a pane makes its document the active tab.
                      onPointerDownCapture={() => {
                        if (!isActive) activate(id)
                      }}
                      onFocus={() => {
                        if (!isActive) activate(id)
                      }}
                    >
                      {doc?.status === 'ready' && (
                        <Viewer
                          key={id}
                          tab={doc}
                          renders={backend.renders}
                          onChange={(patch) => update(id, patch)}
                          onScale={isActive ? onScale : undefined}
                          search={isActive && results?.docId === id ? results : null}
                          fieldPages={backend.engine.fieldPages}
                          active={isActive}
                          reading={readingDoc === id ? readingMark : null}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            )}
            {backend && ready && !panes && (
              <Viewer
                key={ready.id}
                tab={ready}
                renders={backend.renders}
                onChange={onChange}
                onScale={onScale}
                search={results?.docId === ready.id ? results : null}
                presentation={presentation.tabId === ready.id}
                fieldPages={backend.engine.fieldPages}
                reading={readingDoc === ready.id ? readingMark : null}
              />
            )}
            {backend && ready && searchOpen && (
              <SearchBar
                docId={ready.id}
                engine={backend.engine}
                currentPage={ready.currentPage}
                layoutRev={readyEdit.allRev}
                focusKey={searchFocus}
                onResults={setResults}
                onClose={closeSearch}
              />
            )}
            <Suspense fallback={null}>
              {speechBarShown && readAloud.reader && (
                <SpeechBar reader={readAloud.reader} voice={readingVoice?.name ?? null} />
              )}
            </Suspense>
            {ready?.info?.repaired && !repairedSeen.has(ready.id) && (
              <RepairedNote onDismiss={() => setRepairedSeen((seen) => new Set(seen).add(ready.id))} />
            )}
          </div>
          {backend && ready && toolsOpen && !presenting && (
            <ToolsPanel
              canAnnotate={readyCanAnnotate}
              busy={readyEdit.saving}
              canUndo={readyEdit.canUndo}
              canRedo={readyEdit.canRedo}
              onUndo={() => void backend.model.undo(ready.id)}
              onRedo={() => void backend.model.redo(ready.id)}
              onExportNotes={exportNotes}
              exporting={exporting}
              notify={notify}
              pages={
                pageActions && ready.info
                  ? {
                      docId: ready.id,
                      info: ready.info,
                      selected: selectedPages,
                      currentPage: ready.currentPage,
                      actions: pageActions,
                      openDialog: (kind) => setPageDialog({ kind, docId: ready.id })
                    }
                  : undefined
              }
              onConvert={onConvert}
            />
          )}
          {/* Shown in a transition under a boundary that is always there, as
              the dialogs below; hidden (not closed) while presenting. */}
          <Suspense fallback={null}>
            {help && (
              <div className="help-host" hidden={presenting}>
                <HelpPanel page={help.page} request={help.request} onClose={closeHelp} openSettings={openSettings} />
              </div>
            )}
          </Suspense>
        </main>
        {printing.progress && <PrintProgress progress={printing.progress} onCancel={cancelPrint} />}
        {pageDialogDeps && (
          <PageDialogs
            request={pageDialog}
            tab={(id) => tabs.find((other) => other.id === id && other.status === 'ready')}
            deps={pageDialogDeps}
            onClose={closePageDialog}
          />
        )}
        {/* The print and settings dialogs open in a transition, under a
            boundary that is always there: while their code loads the screen
            stays as it is, and the dialog shows as soon as it has loaded. A
            boundary mounted with the dialog would show its (empty) fallback
            first, and React holds back what follows a fallback for 300 ms. */}
        <Suspense fallback={null}>
          {backend && printDialogId && (
            <PrintDialog
              docId={printDialogId}
              tab={(id) => {
                const doc = tabs.find((other) => other.id === id && other.status === 'ready')
                return doc?.info ? { name: doc.name, currentPage: doc.currentPage, info: doc.info } : undefined
              }}
              engine={backend.engine}
              api={window.api}
              onPrint={(direct) => print(printTab(printDialogId), direct)}
              onSystemPrint={() => print(printTab(printDialogId))}
              onClose={closePrintDialog}
            />
          )}
        </Suspense>
        <Suspense fallback={null}>
          {settingsTab !== null && <SettingsDialog api={window.api} initial={settingsTab} onClose={closeSettings} />}
        </Suspense>
        <Suspense fallback={null}>
          {reportOpen && (
            <ReportDialog
              api={window.api}
              supportUrl={BRAND.supportUrl}
              openDocuments={tabs.length}
              speech={readingEngine}
              onClose={closeReport}
            />
          )}
        </Suspense>
        {convertDeps && convertRequest && (
          <Suspense fallback={null}>
            <ConvertDialogs
              request={convertRequest}
              tab={(id) => tabs.find((other) => other.id === id && other.status === 'ready')}
              selected={selectedPages}
              deps={convertDeps}
              onClose={closeConvert}
            />
          </Suspense>
        )}
        {tourOpen && (
          <Suspense fallback={null}>
            <Tour onDone={closeTour} openDefaultApps={window.api.openDefaultApps} />
          </Suspense>
        )}
        {notice && (
          <Notice key={notice.id} text={notice.text} action={notice.action} sticky={notice.sticky} onDismiss={dismissNotice} />
        )}
        {questions.length > 0 && (
          <SaveProblemDialog key={questions[0].id} problem={questions[0].problem} onChoose={questions[0].answer} />
        )}
        {/* Never two dialogs at once: a save's own question comes first. */}
        {unsavedQuestion && questions.length === 0 && (
          <CancelOnError key={unsavedQuestion.id} onError={() => unsavedQuestion.answer('cancel')}>
            <UnsavedDialog
              names={unsavedQuestion.names}
              onSave={() => unsavedQuestion.answer('save')}
              onDiscard={() => unsavedQuestion.answer('discard')}
              onCancel={() => unsavedQuestion.answer('cancel')}
            />
          </CancelOnError>
        )}
        {/* Not over another question, nor over a document's password. */}
        {backend && recoveryOffers && !unsavedQuestion && questions.length === 0 && tab?.status !== 'needs-password' && (
          <RecoveryDialog
            offers={recoveryOffers}
            busy={recoveryBusy}
            onRestore={(offer) => void restoreRecovery(offer)}
            onDiscard={(offer) => void discardRecovery([offer])}
            onDiscardAll={() => void discardRecovery(recoveryOffers)}
            onLater={() => setRecoveryOffers(null)}
          />
        )}
      </div>
    </EditContext.Provider>
  )
}
