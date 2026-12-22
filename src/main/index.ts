import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { app, BrowserWindow, Menu, nativeTheme, powerMonitor, powerSaveBlocker, screen, session } from 'electron'
import { BRAND } from '../shared/brand'
import type { StartupNotice } from '../shared/ipc'
import type { Theme } from '../shared/settings-schema'
import { createCloseGuard } from './closeGuard'
import { confirmUnanswered } from './closeDialog'
import { initConvertTemp, removeJobsSync } from './convert/jobs'
import { cancelAllRuns, restartAllRunTimers } from './convert/runner'
import { createCrashLimiter } from './crashLimiter'
import { registerWithWindows } from './defaultApp'
import {
  allowPath,
  allowReadWrite,
  allowWrite,
  isAllowed,
  isLocalDrivePath,
  isWriteAllowed,
  pdfPathsFromArgv
} from './files'
import { installLanguage, readInstallInfo, type InstallInfo } from './installInfo'
import { computerWoke, initKeepAwake } from './keepAwake'
import { loadWindowState, MIN_SIZE, placeWindow, saveWindowState } from './windowState'
import { goOffline, prepareOffline } from './offline'
import { registerIpc, sendCloseRequest, sendFileMissing, sendFullscreen, sendOpenFiles } from './ipc'
import { getRecent, initRecent, touchRecent, touchRecentMany } from './recent'
import { failPrintWindow, refusesToClose, registerPrint } from './print'
import {
  bringToFront,
  createSecureWindow,
  hardenWebContents,
  isAppSender,
  isOffscreenForTests,
  isStrayPage,
  loadRendererPage,
  rendererDevUrl,
  showWindow
} from './security'
import { exportKeyWithReg, reRegisterIfMoved } from './reRegister'
import { getSession, initSession, setSession } from './session'
import { disposeSpeech, registerSpeech } from './speech'
import { getSettings, initSettings, updateSettings } from './settings'
import { initSignatures } from './signatures'
import { createAppUninstaller, registerUninstall, type Uninstaller } from './uninstall'
import { initBookmarks } from './bookmarks'
import { clearPageLogsSync, forgetPageLogs, initRecovery } from './recovery'
import {
  createHangWatch,
  createPathQueue,
  createTabTracker,
  namesMissingPdf,
  parseTabsReport,
  reportsUnsaved,
  sessionToSave,
  startupChoice
} from './startup'

/** The window's colour before the page has drawn, so it does not flash in the other theme. */
function windowBackground(theme: Theme): string {
  const dark = theme === 'dark' || (theme === 'system' && nativeTheme.shouldUseDarkColors)
  return dark ? '#1f1f1f' : '#f3f3f3'
}

// The window and taskbar icon. The packaged exe carries the same icon itself:
// electron-builder writes it into the executable (package.json, build.win.icon).
const WINDOW_ICON = app.isPackaged
  ? join(process.resourcesPath, 'icons', 'kadran-pdf.ico')
  : join(__dirname, '..', '..', 'resources', 'icons', 'kadran-pdf.ico')

function createWindow(userData: string): BrowserWindow {
  // Where and how large it was last time, on a screen still connected
  // (windowState.ts). A test run off screen neither reads nor keeps it.
  const offscreen = isOffscreenForTests()
  const placed = placeWindow(offscreen ? null : loadWindowState(userData), screen.getAllDisplays())
  const win = createSecureWindow('app', {
    ...(placed.x !== undefined && placed.y !== undefined ? { x: placed.x, y: placed.y } : {}),
    width: placed.width,
    height: placed.height,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    title: BRAND.productName,
    icon: WINDOW_ICON,
    backgroundColor: windowBackground(getSettings().theme)
  })
  win.once('ready-to-show', () => {
    // Maximising shows the window too.
    if (placed.maximized && !offscreen) win.maximize()
    else showWindow(win)
  })
  // Kept at every close that is asked (a close the page holds back is asked
  // again, and kept again). Not in full screen, whose bounds are the screen's.
  win.on('close', () => {
    if (offscreen || win.isDestroyed() || win.isFullScreen()) return
    saveWindowState(userData, { ...win.getNormalBounds(), maximized: win.isMaximized() })
  })
  // The page keeps its own state of full screen (and presentation) in step.
  win.on('enter-full-screen', () => sendFullscreen(win, true))
  win.on('leave-full-screen', () => sendFullscreen(win, false))
  // A page that loads again (after the engine stopped) learns where it is;
  // its preload keeps the value until the page subscribes.
  win.webContents.on('dom-ready', () => {
    if (win.isFullScreen()) sendFullscreen(win, true)
  })
  // Without an application menu (see below) the developer tools have no
  // key; unpackaged runs get F12 back. A packaged build has none.
  if (!app.isPackaged) {
    win.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') {
        event.preventDefault()
        win.webContents.toggleDevTools()
      }
    })
  }
  void loadRendererPage(win, 'index.html')
  return win
}

/** A failed write of the session or the recent list is logged; it must never stop the app. */
function safely(what: string, fn: () => void): void {
  try {
    fn()
  } catch (error) {
    console.error(`Could not save the ${what}:`, error)
  }
}

/** The least time between two recoveries of the app's window (from a foreign page or a crash). */
const RECOVERY_GAP_MS = 5000
/** At most this many recoveries with the tabs in RECOVERY_WINDOW_MS; then the window comes back without them. */
const MAX_RECOVERIES = 3
const RECOVERY_WINDOW_MS = 60_000

/** How long after the window shows that an installed copy checks its registration (reRegister.ts). */
const RE_REGISTER_DELAY_MS = 5000

function start(): void {
  // Command-line files and those a second instance passed before the page
  // was ready; the page takes them when it asks for its startup paths.
  const queue = createPathQueue()
  let win: BrowserWindow | null = null
  /**
   * True once the page has asked for its startup paths since the window last
   * navigated, and while its renderer is neither gone nor hung. Files that
   * arrive meanwhile are queued for the page that comes back.
   */
  let pageReady = false
  /** The page was ready when it stopped answering: it is ready again if it answers before it is ended. */
  let readyBeforeHang = false
  /**
   * Set once the session was saved for quitting; later reports no longer
   * change it. That happens only for a close that goes through (closeGuard).
   */
  let saved = false
  /** A command line named a PDF that is not there; the page has not been told yet. */
  let fileMissing = false
  const tellFileMissing = (): void => {
    if (!fileMissing || !pageReady || !win || win.isDestroyed()) return
    fileMissing = false
    sendFileMissing(win)
  }
  /** The page's last report says a document has unsaved changes (see reportsUnsaved). */
  let unsaved = false
  /** "Uninstall this app" (uninstall.ts), once the app is ready. */
  let uninstaller: Uninstaller | null = null

  const schedule = (fn: () => void, ms: number): (() => void) => {
    const timer = setTimeout(fn, ms)
    return () => clearTimeout(timer)
  }
  const tracker = createTabTracker({
    touchRecent: (path, page) => safely('recent list', () => touchRecent(path, page)),
    touchRecentMany: (entries) => safely('recent list', () => touchRecentMany(entries)),
    // Main decides, as it records the tabs, which files are writable; the
    // renderer has no say (see session.ts).
    setSession: (paths, absent) =>
      safely('session', () => setSession(sessionToSave(paths, absent, isWriteAllowed))),
    keepsAbsent: () => getSettings().restoreTabs,
    schedule
  })
  const saveForQuit = (byPage = false): void => {
    if (saved) return
    saved = true
    tracker.close()
    // The recovery logs the page began are of no more use when the close
    // goes through on the page's word (its documents saved, or let go with
    // Don't save) or with nothing unsaved (edits undone). They stay when the
    // user closed past a page that did not answer, or when no page was there
    // to answer (it failed to draw): a next start offers them.
    if (byPage || !unsaved) clearPageLogsSync()
  }

  // Closing the window or quitting with unsaved changes asks the page first.
  const guard = createCloseGuard({
    hasDirty: () => unsaved,
    pageAnswers: () => pageReady && win !== null && !win.isDestroyed() && !win.webContents.isCrashed(),
    refusesToClose,
    ask: (id) => {
      if (win) sendCloseRequest(win, id)
    },
    saveForQuit,
    closeWindow: () => {
      if (win && !win.isDestroyed()) win.close()
    },
    quit: () => app.quit(),
    now: Date.now,
    confirmUnanswered: () => confirmUnanswered(win && !win.isDestroyed() ? win : null),
    // The app stays: an uninstall that asked for this close is off with it.
    onStay: () => uninstaller?.stay()
  })
  /**
   * The page was replaced or its process is gone: its documents went with
   * it, and a question it was asked will not be answered.
   */
  const pageGone = (): void => {
    unsaved = false
    guard.reset()
    tracker.newPage()
    // Its recovery logs are kept for the page that comes next to offer.
    forgetPageLogs()
  }

  /** What the next page load is told as it starts (see Api.takeStartupNotice). */
  let startupNotice: StartupNotice | null = null
  /** True when the next page load is to open no tabs: neither those that were open nor the session. */
  let withoutTabs = false
  /**
   * Loads the app's page into its window again. The page starts over and
   * asks for its startup paths: the tabs that were open are waiting for it,
   * each at its last page. Whatever an earlier reloadWithoutTabs left for a
   * page that never took it is dropped: this page is to get its tabs back.
   */
  const reloadWithTabs = (): void => {
    if (!win || win.isDestroyed()) return
    tracker.flush()
    queue.unshift(tracker.paths())
    withoutTabs = false
    startupNotice = null
    pageReady = false
    readyBeforeHang = false
    void loadRendererPage(win, 'index.html')
  }

  /**
   * Loads the app's page again without any tab, for a window that crashed
   * too often: the tabs that were open may be what crashes it. Files that
   * were waiting are dropped; the page is told why its tabs are gone.
   */
  const reloadWithoutTabs = (): void => {
    if (!win || win.isDestroyed()) return
    tracker.flush()
    queue.take()
    withoutTabs = true
    startupNotice = 'crash-loop'
    pageReady = false
    readyBeforeHang = false
    void loadRendererPage(win, 'index.html')
  }
  const crashes = createCrashLimiter({ max: MAX_RECOVERIES, windowMs: RECOVERY_WINDOW_MS, now: Date.now })

  // Every window the app ever opens (the main window, the hidden print window
  // and any later one) is locked to its own page: no navigation, no new
  // windows. Set up here, before any window exists, so none can be missed.
  let lastRecovery = 0
  let recoveryTimer: ReturnType<typeof setTimeout> | undefined
  /**
   * Brings the app's window back from a page that is not its own, or from a
   * renderer process that is gone. At most once every RECOVERY_GAP_MS, so
   * that it can never loop; one that comes sooner is not dropped but waits
   * for its turn. After MAX_RECOVERIES within RECOVERY_WINDOW_MS the page
   * comes back without its tabs.
   */
  const recover = (): void => {
    if (recoveryTimer !== undefined) return
    const wait = lastRecovery + RECOVERY_GAP_MS - Date.now()
    if (wait > 0) {
      recoveryTimer = setTimeout(() => {
        recoveryTimer = undefined
        // Only when it is still needed.
        const contents = win && !win.isDestroyed() ? win.webContents : null
        if (contents && (isStrayPage(contents) || contents.isCrashed())) recover()
      }, wait)
      return
    }
    lastRecovery = Date.now()
    if (crashes.allow()) {
      reloadWithTabs()
      return
    }
    console.error("The app's window crashed too often; loading it without its tabs.")
    reloadWithoutTabs()
  }
  app.on('web-contents-created', (_event, contents) => {
    const devUrl = rendererDevUrl()
    hardenWebContents(contents, {
      devOrigin: devUrl ? new URL(devUrl).origin : undefined,
      onStray: () => {
        console.error("A window left the app's own page.")
        // The print window is given up with its job. The app's window gets
        // its page back, with the tabs that were open (as after a restart).
        if (failPrintWindow(contents)) return
        if (win && !win.isDestroyed() && contents === win.webContents) recover()
      }
    })
  })

  // Double-clicking another PDF while the app runs starts a second process,
  // which quits at once; its files arrive here and open as tabs.
  app.on('second-instance', (_event, argv, workingDirectory) => {
    const paths = pdfPathsFromArgv(argv, workingDirectory)
    paths.forEach(allowReadWrite)
    const target = win && !win.isDestroyed() ? win : null
    if (target && pageReady) sendOpenFiles(target, paths)
    else queue.push(paths)
    fileMissing ||= namesMissingPdf(argv, workingDirectory)
    tellFileMissing()
    if (target) bringToFront(target)
  })

  app.whenReady().then(() => {
    // No application menu: the default one would claim Ctrl+R (reload),
    // Ctrl+W (close the window), F11, Ctrl+0/+/- (page zoom), F5 and
    // Ctrl+Shift+I (developer tools) before the page sees them. The page's
    // own shortcuts (renderer/shortcuts.ts) take these keys instead.
    Menu.setApplicationMenu(null)
    // Before the first window: no host resolver, no web permission, no spell
    // checker dictionary fetched from Google (offline.ts).
    goOffline(app, session.defaultSession)
    // Conversions and prints keep Windows from sleeping while they run, and
    // their time limits start over when it wakes (keepAwake.ts).
    initKeepAwake(() => {
      const id = powerSaveBlocker.start('prevent-app-suspension')
      return () => powerSaveBlocker.stop(id)
    })
    powerMonitor.on('resume', () => {
      restartAllRunTimers()
      computerWoke()
    })
    const userData = app.getPath('userData')
    initSettings(userData)
    // A copy the installer made has its install.json beside the exe; a Store
    // build or an unpacked one has none. On the first run the app speaks the
    // language chosen in the installer (installLanguage).
    const installInfo: InstallInfo | null =
      app.isPackaged && !process.windowsStore ? readInstallInfo(dirname(process.execPath)) : null
    const language = installLanguage(getSettings(), installInfo)
    if (language !== null) updateSettings({ language })
    // A test run must not meet the first-run tour unless it asks for it
    // (E2E_TOUR=1); a packaged build ignores the variables.
    if (testUserData && process.env['E2E_TOUR'] !== '1' && !getSettings().tourSeen) updateSettings({ tourSeen: true })
    initRecent(userData)
    initSession(userData)
    initSignatures(userData)
    initBookmarks(userData)
    initRecovery(userData)
    // Only where the conversion jobs will go; nothing is created until the
    // first one, and old leftovers are swept a little later (§5.2). A test
    // profile keeps them in itself.
    initConvertTemp(
      testUserData ? join(userData, 'convert-tmp') : join(app.getPath('temp'), `${BRAND.appId}-convert`)
    )
    // Files the user opened before stay readable: the renderer may reopen them
    // from the recent list or when restoring the last session. Only those on
    // a local drive: the files are user data, not to be trusted blindly.
    // Readable only: a session file becomes writable when startupPaths hands
    // it out and it was writable when recorded; recent files never do (see
    // files.ts, writeList).
    for (const entry of getRecent()) if (isLocalDrivePath(entry.path)) allowPath(entry.path)
    for (const entry of getSession()) if (isLocalDrivePath(entry.path)) allowPath(entry.path)
    const argvPaths = pdfPathsFromArgv(process.argv, process.cwd())
    argvPaths.forEach(allowReadWrite)
    queue.push(argvPaths)
    const commandLine = argvPaths.length > 0
    fileMissing ||= namesMissingPdf(process.argv, process.cwd())

    // Every request of the app's page is answered for its own window only.
    const fromAppWindow = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
      isAppSender(event, win && !win.isDestroyed() ? win.webContents : null)

    registerIpc({
      isAppSender: fromAppWindow,
      startupPaths: async (sender) => {
        const fromAppPage = win !== null && !win.isDestroyed() && sender === win.webContents
        // After too many crashes the session is not reopened; files that
        // arrived since (from a second instance) still are.
        const skipSession = withoutTabs
        withoutTabs = false
        const entries = getSession()
        const session = entries.map((entry) => entry.path)
        const writableInSession = new Set(entries.filter((entry) => entry.writable).map((entry) => entry.path))
        const restoreTabs = !skipSession && getSettings().restoreTabs
        const choice = await startupChoice({
          queue,
          commandLine,
          restoreTabs,
          session,
          stat,
          // Ready only now: files a second instance passes while the drives are
          // asked wait in the queue, taken right after, rather than reaching a
          // page that has not had its startup paths yet.
          ready: () => {
            if (fromAppPage && win && !win.isDestroyed() && sender === win.webContents) pageReady = true
            tellFileMissing()
          }
        })
        const { absent } = choice
        if (absent) tracker.setAbsent(entries.filter((entry) => absent.includes(entry.path)))
        if (choice.session.length !== session.length) {
          const kept = choice.session.map((path) => ({ path, writable: writableInSession.has(path) }))
          safely('session', () => setSession(kept))
        }
        // Everything handed out is readable. Write is granted here only to
        // session files that were writable when their tab was recorded.
        // Queued paths need nothing: those from the command line or a second
        // instance were made writable as they came, and the tabs a reload
        // brings back keep whatever they had (a page asking for a reload
        // must not turn a recent-list tab writable).
        choice.open.forEach(allowPath)
        for (const path of choice.open) if (writableInSession.has(path)) allowWrite(path)
        return choice.open
      },
      reportTabs: (raw) => {
        // Followed even once the session is saved: the question before
        // closing must know what the page holds now.
        unsaved = reportsUnsaved(raw) ?? unsaved
        if (saved) return
        const report = parseTabsReport(raw, isAllowed)
        if (report) tracker.report(report)
      },
      restart: (sender) => {
        if (win && !win.isDestroyed() && sender === win.webContents) reloadWithTabs()
      },
      takeStartupNotice: () => {
        const notice = startupNotice
        startupNotice = null
        return notice
      },
      answerClose: (id, answer) => guard.answer(id, answer),
      holdClose: (id) => guard.hold(id)
    })

    registerPrint(fromAppWindow)
    registerSpeech(fromAppWindow)
    uninstaller = createAppUninstaller(installInfo, testUserData)
    registerUninstall(fromAppWindow, uninstaller)

    win = createWindow(userData)
    const appWindow = win
    // An installed copy whose folder was moved registers itself again, from
    // where it is now, once the window is up (reRegister.ts). Nothing is
    // shown; the timer does not keep the app running.
    if (installInfo !== null) {
      appWindow.once('show', () => {
        setTimeout(() => {
          void reRegisterIfMoved({
            exePath: process.execPath,
            installed: true,
            exportKey: (key) => exportKeyWithReg(key),
            exists: existsSync,
            register: () => registerWithWindows(process.execPath, WINDOW_ICON)
          })
        }, RE_REGISTER_DELAY_MS).unref()
      })
    }
    // A renderer that crashed (or was ended, see below) leaves an empty
    // window: the page is loaded again, with the tabs that were open. Not
    // after a clean exit, which only happens as the window closes.
    appWindow.webContents.on('render-process-gone', (_event, details) => {
      // A process that is gone no longer hangs; the next one is not to be
      // ended for what this one did. Files that come before the next page
      // asks for its startup paths wait for it in the queue.
      hang.responsive()
      pageReady = false
      readyBeforeHang = false
      pageGone()
      if (details.reason === 'clean-exit') return
      console.error(`The app window's process is gone (${details.reason}).`)
      recover()
    })
    // A page that stops answering is given HANG_KILL_MS to come back; then
    // its process is ended and the handler above brings the page back. Not
    // while its developer tools are open (only in unpackaged runs): a page
    // held at a breakpoint looks the same.
    const hang = createHangWatch({
      schedule,
      canKill: () => !appWindow.isDestroyed() && !appWindow.webContents.isDevToolsOpened(),
      kill: () => {
        console.error("The app window's page has not answered; restarting it.")
        appWindow.webContents.forcefullyCrashRenderer()
      }
    })
    appWindow.on('unresponsive', () => {
      console.error("The app window's page is not answering.")
      // Files of a second instance wait in the queue meanwhile: for the page
      // that is loaded after this one is ended, or for this one if it answers.
      readyBeforeHang ||= pageReady
      pageReady = false
      hang.unresponsive()
    })
    appWindow.on('responsive', () => {
      hang.responsive()
      if (!readyBeforeHang || appWindow.isDestroyed()) return
      readyBeforeHang = false
      pageReady = true
      sendOpenFiles(appWindow, queue.take())
      tellFileMissing()
    })
    // Only a navigation that was committed replaces the page. A load that
    // merely starts may still be blocked by will-navigate, and the page that
    // stays must keep getting the files of a second instance.
    win.webContents.on('did-navigate', () => {
      pageReady = false
      readyBeforeHang = false
      pageGone()
    })
    // The window's X, Alt+F4, the taskbar's Close window. print.ts's own
    // listener comes first and holds the close while the print dialog
    // opens; the guard sees the same lock (refusesToClose).
    win.on('close', (event) => guard.onWindowClose(() => event.preventDefault()))
    // Windows is shutting down, restarting or logging off: held while the
    // page asks about unsaved changes, as for a quit (Windows then lists the
    // app as keeping it from ending the session). Once the session really
    // ends nothing can be held any more: the session is saved, and unsaved
    // changes are lost.
    win.on('query-session-end', (event) => {
      // No uninstaller is started into a session that is ending.
      uninstaller?.stay()
      guard.onSessionEnding(() => event.preventDefault())
    })
    win.on('session-end', () => {
      uninstaller?.stay()
      saveForQuit()
    })
  })

  // Every quit: the last window closed, a quit from the taskbar, Playwright.
  // Not while the print dialog is just opening on its hidden window.
  app.on('before-quit', (event) => guard.onBeforeQuit(() => event.preventDefault()))
  app.on('window-all-closed', () => app.quit())
  // The app is going: a conversion still running is killed with all it
  // started, and this run's job folders go with it.
  app.on('will-quit', (event) => {
    cancelAllRuns()
    removeJobsSync()
    disposeSpeech()
    // The very last thing: every window is closed and nothing of the app
    // runs but this process, which ends now.
    uninstaller?.onWillQuit(event)
  })
}

// The installer's shortcuts carry this id, so that the window groups with
// them on the taskbar. A Store package has an id of its own, which Windows
// gives the process; another one would keep a pinned icon and the window apart.
if (!process.windowsStore) app.setAppUserModelId(BRAND.userModelId)

// End-to-end tests point the app at a throw-away profile so they never read
// or change the developer's real data. A packaged build ignores the variable.
// This comes before the single-instance lock, which is held per profile.
const testUserData = app.isPackaged ? undefined : process.env['E2E_USER_DATA_DIR']
if (testUserData) app.setPath('userData', testUserData)

// A test run off screen makes no sound (read aloud plays through the page's
// AudioContext). The switch must be set before the app is ready.
if (isOffscreenForTests()) app.commandLine.appendSwitch('mute-audio')

// The app never goes online: Chromium's own traffic, name lookups and proxy
// auto-detection are switched off before the app is ready (offline.ts).
prepareOffline(app)

if (app.requestSingleInstanceLock()) {
  start()
} else {
  // Another instance runs; it was handed our command line. No window here.
  app.quit()
}
