// Sandboxed preload: only 'electron' may be imported at runtime. The shared
// module below is bundled in at build time.
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import {
  CLOSE_UNATTENDED,
  IPC,
  WINDOW_ROLE_ARG,
  type Api,
  type ConvertProgress,
  type PrintHostApi,
  type WindowRole
} from '../shared/ipc'

type OpenFilesListener = (paths: string[]) => void

/** The app's main window: everything its page may ask of the main process. */
function exposeApi(): void {
  // Paths can arrive before the renderer has subscribed (the app was started
  // with a file argument). They wait here and go to the first subscriber.
  const listeners = new Set<OpenFilesListener>()
  let pending: string[] = []

  ipcRenderer.on(IPC.openFiles, (_event, paths: string[]) => {
    if (listeners.size === 0) {
      pending.push(...paths)
      return
    }
    for (const listener of listeners) listener(paths)
  })

  // A PDF named on a command line is not there; the app's page listens before it asks for its startup paths.
  const missingListeners = new Set<() => void>()

  ipcRenderer.on(IPC.fileMissing, () => {
    for (const listener of missingListeners) listener()
  })

  // The window's full screen, kept from the start: the page may subscribe
  // after the main process told it (a reload while in full screen).
  const fullscreenListeners = new Set<(on: boolean) => void>()
  let fullscreen = false

  ipcRenderer.on(IPC.fullscreenChanged, (_event, on: unknown) => {
    fullscreen = on === true
    for (const listener of fullscreenListeners) listener(fullscreen)
  })

  // How far the running print job is; the app's progress panel listens.
  const printProgressListeners = new Set<(done: number, total: number) => void>()

  ipcRenderer.on(IPC.printProgress, (_event, done: number, total: number) => {
    for (const listener of printProgressListeners) listener(done, total)
  })

  // How far the running conversion is; the conversion window listens.
  const convertProgressListeners = new Set<(progress: ConvertProgress) => void>()

  ipcRenderer.on(IPC.convertProgress, (_event, progress: unknown) => {
    if (typeof progress !== 'object' || progress === null) return
    const { done, total } = progress as Record<string, unknown>
    if (typeof done !== 'number' || typeof total !== 'number') return
    for (const listener of convertProgressListeners) listener({ done, total })
  })

  // The main process asks before the window closes (or the app quits) with
  // unsaved changes. The app's page subscribes for as long as it is up.
  // Without it (it failed to draw, say) nobody can answer for the documents:
  // the window may close, but not as on the page's go-ahead, so the main
  // process keeps their recovery logs (CLOSE_UNATTENDED). The answer and the
  // hold go to the latest request.
  const closeListeners = new Set<() => void>()
  let openRequest: number | null = null

  ipcRenderer.on(IPC.closeRequest, (_event, id: unknown) => {
    if (typeof id !== 'number') return
    if (closeListeners.size === 0) {
      ipcRenderer.send(IPC.closeAnswer, id, CLOSE_UNATTENDED)
      return
    }
    openRequest = id
    for (const listener of closeListeners) listener()
  })

  // Paths of files the user really dropped (or picked). Only these may be sent
  // on for allow-listing: a File built in script has no path (''), so the page
  // cannot forge an entry and cannot get an arbitrary path string authorised.
  const droppedPaths = new Set<string>()

  // Only these functions reach the page; ipcRenderer itself is never exposed.
  const api: Api = {
    openFileDialog: () => ipcRenderer.invoke(IPC.openFileDialog),
    readFile: (path) => ipcRenderer.invoke(IPC.readFile, path),
    fileStamp: (path) => ipcRenderer.invoke(IPC.fileStamp, path),
    saveFile: (req) => ipcRenderer.invoke(IPC.saveFile, req),
    showSaveDialog: (suggestedPath) => ipcRenderer.invoke(IPC.saveDialog, suggestedPath),
    pathForDroppedFile: (file) => {
      const path = webUtils.getPathForFile(file)
      if (path !== '') droppedPaths.add(path)
      return path
    },
    allowDroppedPath: (path) =>
      droppedPaths.has(path) ? ipcRenderer.invoke(IPC.allowDroppedPath, path) : Promise.resolve(false),
    getSettings: () => ipcRenderer.invoke(IPC.getSettings),
    updateSettings: (patch) => ipcRenderer.invoke(IPC.updateSettings, patch),
    getSystemLocales: () => ipcRenderer.invoke(IPC.getSystemLocales),
    // Nothing of what the page passes goes on: main opens one fixed address.
    openDefaultApps: () => ipcRenderer.invoke(IPC.openDefaultApps),
    // None of these takes an argument: which file and which address are main's own.
    getInstallKind: () => ipcRenderer.invoke(IPC.getInstallKind),
    uninstallApp: () => ipcRenderer.invoke(IPC.uninstallApp),
    openInstalledApps: () => ipcRenderer.invoke(IPC.openInstalledApps),
    getVersion: () => ipcRenderer.invoke(IPC.getVersion),
    // Only the name goes: main opens its own fixed address.
    openAboutLink: (link) => ipcRenderer.invoke(IPC.openAboutLink, link),
    getRecent: () => ipcRenderer.invoke(IPC.getRecent),
    removeRecent: (path) => ipcRenderer.invoke(IPC.removeRecent, path),
    getStartupPaths: () => ipcRenderer.invoke(IPC.getStartupPaths),
    onOpenFiles: (cb) => {
      listeners.add(cb)
      if (pending.length > 0) {
        const paths = pending
        pending = []
        cb(paths)
      }
      return () => {
        listeners.delete(cb)
      }
    },
    onFileMissing: (cb) => {
      missingListeners.add(cb)
      return () => {
        missingListeners.delete(cb)
      }
    },
    reportTabs: (tabs, active) => ipcRenderer.send(IPC.reportTabs, { tabs, active }),
    restartWindow: () => ipcRenderer.invoke(IPC.restartWindow),
    takeStartupNotice: () => ipcRenderer.invoke(IPC.takeStartupNotice),
    setFullscreen: (on) => ipcRenderer.invoke(IPC.setFullscreen, on),
    onFullscreenChange: (cb) => {
      fullscreenListeners.add(cb)
      if (fullscreen) cb(true)
      return () => {
        fullscreenListeners.delete(cb)
      }
    },
    print: (job) => ipcRenderer.invoke(IPC.print, job),
    onPrintProgress: (cb) => {
      printProgressListeners.add(cb)
      return () => {
        printProgressListeners.delete(cb)
      }
    },
    cancelPrint: () => ipcRenderer.invoke(IPC.cancelPrint),
    listPrinters: () => ipcRenderer.invoke(IPC.listPrinters),
    printerDetails: (name, paper) => ipcRenderer.invoke(IPC.printerDetails, name, paper),
    openPrinterPreferences: (name) => ipcRenderer.invoke(IPC.openPrinterPreferences, name),
    onCloseRequest: (cb) => {
      closeListeners.add(cb)
      return () => {
        closeListeners.delete(cb)
        // The page went before it answered: nobody resolved its documents.
        if (closeListeners.size === 0 && openRequest !== null) {
          ipcRenderer.send(IPC.closeAnswer, openRequest, CLOSE_UNATTENDED)
          openRequest = null
        }
      }
    },
    answerClose: (proceed) => {
      if (openRequest === null) return
      ipcRenderer.send(IPC.closeAnswer, openRequest, proceed === true)
      openRequest = null
    },
    holdClose: () => {
      if (openRequest !== null) ipcRenderer.send(IPC.closeHold, openRequest)
    },
    listSignatures: () => ipcRenderer.invoke(IPC.listSignatures),
    addSignature: (png) => ipcRenderer.invoke(IPC.addSignature, png),
    deleteSignature: (id) => ipcRenderer.invoke(IPC.deleteSignature, id),
    openImageFile: () => ipcRenderer.invoke(IPC.openImageFile),
    getBookmarks: (path) => ipcRenderer.invoke(IPC.getBookmarks, path),
    setBookmarks: (path, items) => ipcRenderer.invoke(IPC.setBookmarks, path, items),
    saveExport: (kind, suggestedName, bytes, docPath, sources) =>
      ipcRenderer.invoke(IPC.saveExport, kind, suggestedName, bytes, docPath, ...(sources ? [sources] : [])),
    pickPdfs: (multi) => ipcRenderer.invoke(IPC.pickPdfs, multi),
    saveSplit: (baseName, parts, docPath) => ipcRenderer.invoke(IPC.saveSplit, baseName, parts, docPath),
    openWritten: (path) => ipcRenderer.invoke(IPC.openWritten, path),
    pickImages: () => ipcRenderer.invoke(IPC.pickImages),
    beginImageParts: (kind, baseName, pages, docPath) =>
      ipcRenderer.invoke(IPC.beginImageParts, kind, baseName, pages, docPath),
    writeImagePart: (token, bytes) => ipcRenderer.invoke(IPC.writeImagePart, token, bytes),
    endImageParts: (token) => ipcRenderer.invoke(IPC.endImageParts, token),
    showInFolder: (path) => ipcRenderer.invoke(IPC.showInFolder, path),
    copyText: (text) => ipcRenderer.invoke(IPC.copyText, text),
    bugReport: (input) => ipcRenderer.invoke(IPC.bugReport, input),
    // Nothing of what the page passes goes on: main opens one fixed address.
    openSupportPage: () => ipcRenderer.invoke(IPC.openSupportPage),
    pdfToWord: (bytes, suggestedName, docPath) => ipcRenderer.invoke(IPC.pdfToWord, bytes, suggestedName, docPath),
    onConvertProgress: (cb) => {
      convertProgressListeners.add(cb)
      return () => {
        convertProgressListeners.delete(cb)
      }
    },
    cancelConversion: () => ipcRenderer.invoke(IPC.cancelConversion),
    officeConverters: () => ipcRenderer.invoke(IPC.officeConverters),
    // Only the confirmation goes on, and only as `true`: never anything else of what the page passes.
    wordToPdf: (options) =>
      (options as { confirmHeld?: unknown } | null | undefined)?.confirmHeld === true
        ? ipcRenderer.invoke(IPC.wordToPdf, { confirmHeld: true })
        : ipcRenderer.invoke(IPC.wordToPdf),
    openLibreOfficeDownload: () => ipcRenderer.invoke(IPC.openLibreOfficeDownload),
    recoveryStart: (meta) => ipcRenderer.invoke(IPC.recoveryStart, meta),
    recoveryAppend: (id, lines) => ipcRenderer.invoke(IPC.recoveryAppend, id, lines),
    recoveryStop: (id) => ipcRenderer.invoke(IPC.recoveryStop, id),
    recoveryClear: (id) => ipcRenderer.invoke(IPC.recoveryClear, id),
    recoveryList: () => ipcRenderer.invoke(IPC.recoveryList),
    recoveryRead: (id) => ipcRenderer.invoke(IPC.recoveryRead, id),
    recoveryAddSource: (id, sourceId, bytes) => ipcRenderer.invoke(IPC.recoveryAddSource, id, sourceId, bytes),
    recoveryReadSource: (id, sourceId) => ipcRenderer.invoke(IPC.recoveryReadSource, id, sourceId),
    fontsRead: (id) => ipcRenderer.invoke(IPC.fontsRead, id),
    speechVoices: () => ipcRenderer.invoke(IPC.speechVoices),
    speechSynthesize: (text, voiceId, rate) => ipcRenderer.invoke(IPC.speechSynthesize, text, voiceId, rate),
    speechCancel: () => {
      ipcRenderer.invoke(IPC.speechCancel).catch(() => {})
    },
    // Takes no arguments: only Windows' speech settings page is ever opened.
    openSpeechSettings: () => ipcRenderer.invoke(IPC.openSpeechSettings)
  }

  contextBridge.exposeInMainWorld('api', api)
}

/** The hidden print window (print.html): the few calls it prepares (and, straight to a printer, sends) its job with. */
function exposePrintHost(): void {
  const printHost: PrintHostApi = {
    takeJob: () => ipcRenderer.invoke(IPC.printTakeJob),
    progress: (done, total) => ipcRenderer.send(IPC.printWindowProgress, done, total),
    ready: () => ipcRenderer.send(IPC.printWindowReady),
    fail: (reason) => ipcRenderer.send(IPC.printWindowFail, reason),
    paper: () => ipcRenderer.invoke(IPC.printWindowPaper),
    sheet: (png, landscape) => ipcRenderer.invoke(IPC.printWindowSheet, png, landscape)
  }
  contextBridge.exposeInMainWorld('printHost', printHost)
}

// Each window gets only its own API. Which window this is, the main process
// put on the renderer's command line (secureWebPreferences); unlike the
// page's address, the page cannot change that. The main process still
// answers each channel for its own window only: this is least privilege,
// not the protection itself.
const roleArg = process.argv.find((arg) => arg.startsWith(WINDOW_ROLE_ARG))
const role = roleArg?.slice(WINDOW_ROLE_ARG.length) as WindowRole | undefined
if (role === 'app') exposeApi()
else if (role === 'print') exposePrintHost()
