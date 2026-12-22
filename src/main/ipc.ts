import { app, BrowserWindow, clipboard, dialog, ipcMain, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import {
  CLOSE_UNATTENDED,
  IPC,
  type AboutLink,
  MAX_COPY_CHARS,
  type BeginPartsResult,
  type Bookmark,
  type CloseAnswer,
  type ExportKind,
  type OfficeConverters,
  type OpenImageResult,
  type PdfToWordResult,
  type PickedImage,
  type FileStampResult,
  type PickedPdf,
  type ReadFileResult,
  type RecentEntry,
  type RecoveryLog,
  type RecoveryOffer,
  type SaveExportResult,
  type SaveResult,
  type SaveSplitResult,
  type SignatureEntry,
  type StartupNotice,
  type WordToPdfResult,
  type WritePartResult
} from '../shared/ipc'
import { version } from '../../package.json'
import { BRAND } from '../shared/brand'
import TEXTS from 'virtual:main-texts'
import { resolveLanguage } from '../shared/lang'
import type { Settings } from '../shared/settings-schema'
import { existsSync } from 'node:fs'
import { basename, extname, isAbsolute, join } from 'node:path'
import { getBookmarks, setBookmarks } from './bookmarks'
import { cancelConversion, pdfToWord, resolveConverter } from './convert/pdfToWord'
import {
  detectOffice,
  LIBREOFFICE_DOWNLOAD_URL,
  regTool,
  wordToPdf,
  type HeldWordFile,
  type OfficeCommand,
  type OfficeFound
} from './convert/wordToPdf'
import { defaultAppsPageUrl, openDefaultApps, registerWithWindows } from './defaultApp'
import { buildReport, reportInput, reportSecrets, type ReportFacts } from './diagnostics'
import {
  allowIfPdf,
  fileStamp,
  allowPath,
  allowReadWrite,
  allowWritten,
  askSavePath,
  canShowInFolder,
  readAllowed,
  saveDialogDefaultPath
} from './files'
import { PartsSessions, pickImages } from './imageFiles'
import { pickPdfs, saveSplit } from './pdfFiles'
import { whenPageGone } from './psBridge'
import { getRecent, removeRecent } from './recent'
import {
  noteSave,
  recoveryAddSource,
  recoveryAppend,
  recoveryClear,
  recoveryList,
  recoveryRead,
  recoveryReadSource,
  recoveryStart,
  recoveryStop
} from './recovery'
import { exportExtensions, isExportKind, saveAllowed, saveExport } from './safeSave'
import { isRecord } from '../shared/util'
import { getSettings, updateSettings } from './settings'
import { addSignature, deleteSignature, listSignatures, readImageFile } from './signatures'
import { fontsRead } from './systemFonts'

/**
 * Registers every `window.api` request. Each one is answered only for the
 * app's own window (`isAppSender`): an invoke from any other sender is
 * rejected, a message from it is ignored. Arguments come from the renderer
 * and are treated as untrusted: each handler checks their types, and a path
 * is only read when it is already on the allow list. Paths the renderer
 * wants newly allowed must also have a document path's shape (a local drive,
 * or a network share for a file the user dropped, see `allowIfPdf`), checked
 * before any file system call.
 */
export interface WindowHooks {
  /** True when a request comes from the app's own window and page (see security.isAppSender). */
  isAppSender(event: IpcMainEvent | IpcMainInvokeEvent): boolean
  /** The files the page should open as it starts (see Api.getStartupPaths). */
  startupPaths(sender: Electron.WebContents): string[] | Promise<string[]>
  /** An unchecked tab report from the page. */
  reportTabs(report: unknown): void
  /** Reloads the page's window so that its tabs come back. */
  restart(sender: Electron.WebContents): void
  /** The notice left for this page load, handed out once (see Api.takeStartupNotice). */
  takeStartupNotice(): StartupNotice | null
  /**
   * The answer to close request `id` (see Api.answerClose): `true` from the
   * page or `CLOSE_UNATTENDED` from its preload lets the close go on.
   */
  answerClose(id: number, answer: CloseAnswer): void
  /** The page holds close request `id` (see Api.holdClose). */
  holdClose(id: number): void
}

/** The addresses `Api.openAboutLink` opens, by name. */
const ABOUT_LINKS: Record<AboutLink, string> = {
  source: BRAND.sourceUrl,
  rate: BRAND.storeReviewUrl
}

export function registerIpc(hooks: WindowHooks): void {
  const handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown): void => {
    ipcMain.handle(channel, (event, ...args) => {
      if (!hooks.isAppSender(event)) throw new Error(`${channel} is only answered for the app's window.`)
      return fn(event, ...args)
    })
  }
  const on = (channel: string, fn: (event: IpcMainEvent, ...args: unknown[]) => void): void => {
    ipcMain.on(channel, (event, ...args) => {
      if (hooks.isAppSender(event)) fn(event, ...args)
    })
  }

  handle(IPC.openFileDialog, async (event): Promise<string[]> => {
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled) return []
    // Chosen by the user just now: readable and writable.
    result.filePaths.forEach(allowReadWrite)
    return result.filePaths
  })

  handle(IPC.readFile, async (_event, path): Promise<ReadFileResult> => {
    if (typeof path !== 'string') return { ok: false, code: 'not-allowed' }
    return readAllowed(path)
  })

  handle(IPC.fileStamp, async (_event, path): Promise<FileStampResult> =>
    typeof path === 'string' ? fileStamp(path) : { ok: false, code: 'not-allowed' }
  )

  // saveAllowed checks the write list before any file system call.
  handle(IPC.saveFile, async (_event, request): Promise<SaveResult> => {
    const note = isRecord(request) ? noteSave(request['log'], request['path']) : null
    const result = await saveAllowed(request)
    if (result.ok) await note?.(result.stamp)
    return result
  })

  handle(IPC.saveDialog, async (event, suggested): Promise<string | null> => {
    const path = await askSavePath(saveDialogShower(event), saveDialogDefaultPath(suggested), existsSync)
    if (path !== null) allowReadWrite(path)
    return path
  })

  handle(IPC.allowDroppedPath, async (_event, path): Promise<boolean> => typeof path === 'string' && allowIfPdf(path))

  // A failure of the handlers that use this is answered with a plain result,
  // never an error: an error's message would carry a path (with the user's
  // name) to the page.
  const quietly = <T>(fallback: T, run: () => Promise<T>): Promise<T> => run().catch(() => fallback)

  handle(IPC.getSettings, (): Settings => getSettings())

  // updateSettings validates every field, so any record is safe to merge.
  // When they cannot be written they stay as they were (updateSettings
  // changes nothing then), and the page gets them as they are.
  handle(IPC.updateSettings, (_event, patch): Promise<Settings> =>
    quietly(getSettings(), async () => (isRecord(patch) ? updateSettings(patch as Partial<Settings>) : getSettings()))
  )

  handle(IPC.getSystemLocales, (): string[] => app.getPreferredSystemLanguages())

  // Takes no arguments: the packaged app registers itself for this user
  // (defaultApp.ts), then only Windows' "Default apps" page is opened. A
  // test run records what would happen instead: no window may appear on
  // screen, and the registry is never written.
  handle(IPC.openDefaultApps, (): Promise<boolean> =>
    quietly(false, async () => {
      if (!app.isPackaged && process.env['E2E_USER_DATA_DIR']) {
        const record = globalThis as { __e2eExternal?: string[]; __e2eRegistration?: string[] }
        ;(record.__e2eExternal ??= []).push(defaultAppsPageUrl())
        ;(record.__e2eRegistration ??= []).push('skipped')
        return true
      }
      // The Store package's .pdf association is in its manifest; HKCU writes
      // from inside an MSIX are virtualized and would do nothing.
      return openDefaultApps({
        packaged: app.isPackaged && !process.windowsStore,
        store: process.windowsStore === true,
        register: () => registerWithWindows(process.execPath, join(process.resourcesPath, 'icons', 'kadran-pdf.ico')),
        openExternal: (url) => shell.openExternal(url)
      })
    })
  )

  // package.json's version, built in: Electron's app.getVersion() gives its
  // own version when it runs a script rather than a packaged app.
  handle(IPC.getVersion, (): string => version)

  // Takes a name, never an address: only About's fixed addresses are ever
  // opened, and nothing goes with them. A test run records the address
  // instead: no browser may open.
  handle(IPC.openAboutLink, (_event, link): Promise<boolean> =>
    quietly(false, async () => {
      if (typeof link !== 'string' || !Object.hasOwn(ABOUT_LINKS, link)) return false
      const url = ABOUT_LINKS[link as AboutLink]
      if (!app.isPackaged && process.env['E2E_USER_DATA_DIR']) {
        ;((globalThis as { __e2eExternal?: string[] }).__e2eExternal ??= []).push(url)
        return true
      }
      await shell.openExternal(url)
      return true
    })
  )

  handle(IPC.getRecent, (): RecentEntry[] => getRecent())

  handle(IPC.removeRecent, (_event, path): void => {
    if (typeof path === 'string') removeRecent(path)
  })

  handle(IPC.getStartupPaths, (event): string[] | Promise<string[]> => hooks.startupPaths(event.sender))

  on(IPC.reportTabs, (_event, report) => hooks.reportTabs(report))

  handle(IPC.restartWindow, (event): void => hooks.restart(event.sender))

  handle(IPC.takeStartupNotice, (): StartupNotice | null => hooks.takeStartupNotice())

  handle(IPC.setFullscreen, (event, on): void => {
    BrowserWindow.fromWebContents(event.sender)?.setFullScreen(on === true)
  })

  on(IPC.closeAnswer, (_event, id, answer) => {
    if (!Number.isInteger(id)) return
    hooks.answerClose(id as number, answer === true || answer === CLOSE_UNATTENDED ? answer : false)
  })

  on(IPC.closeHold, (_event, id) => {
    if (Number.isInteger(id)) hooks.holdClose(id as number)
  })

  // signatures.ts checks the bytes (a PNG within the limits) and the id (a
  // UUID, the only thing a path is built from) before any file system call.
  // A failure is answered with a plain result (`quietly`).
  handle(IPC.listSignatures, (): Promise<SignatureEntry[] | null> => quietly(null, listSignatures))

  handle(IPC.addSignature, (_event, png): Promise<SignatureEntry | null> => quietly(null, () => addSignature(png)))

  handle(IPC.deleteSignature, (_event, id): Promise<boolean> => quietly(false, () => deleteSignature(id)))

  // bookmarks.ts answers only for paths on the read list and checks every
  // item. Bookmarks hold paths and the user's labels: a failure is answered
  // with an empty list, never an error that would carry them to the page.
  handle(IPC.getBookmarks, (_event, path): Promise<Bookmark[]> => quietly([], async () => getBookmarks(path)))

  handle(IPC.setBookmarks, (_event, path, items): Promise<Bookmark[]> =>
    quietly([], async () => setBookmarks(path, items))
  )

  // safeSave.ts checks the request before the dialog shows and refuses any
  // path the page may read or write. The path comes only from the dialog.
  handle(IPC.saveExport, (event, kind, suggestedName, bytes, docPath, sources): Promise<SaveExportResult> =>
    quietly<SaveExportResult>({ ok: false, reason: 'failed' }, () =>
      // A kind that is not one is refused before the dialog shows; 'pdf' only names the filter then.
      saveExport(kind, suggestedName, bytes, docPath, exportDialogShower(event, isExportKind(kind) ? kind : 'pdf'), {
        sources
      })
    )
  )

  // recovery.ts checks every argument (a UUID id, strings without line
  // breaks, the size limits, a start only for a file the page may read)
  // before any file system call. The logs hold the user's notes and paths:
  // a failure is a plain result, never an error that would carry them.
  handle(IPC.recoveryStart, (_event, meta): Promise<boolean> => quietly(false, () => recoveryStart(meta)))

  handle(IPC.recoveryAppend, (_event, id, lines): Promise<boolean> => quietly(false, () => recoveryAppend(id, lines)))

  handle(IPC.recoveryStop, (_event, id): Promise<void> => quietly(undefined, () => recoveryStop(id)))

  handle(IPC.recoveryClear, (_event, id): Promise<void> => quietly(undefined, () => recoveryClear(id)))

  handle(IPC.recoveryList, (): Promise<RecoveryOffer[]> => quietly([], recoveryList))

  handle(IPC.recoveryRead, (_event, id): Promise<RecoveryLog | null> => quietly(null, () => recoveryRead(id)))

  handle(IPC.recoveryAddSource, (_event, id, sourceId, bytes): Promise<boolean> =>
    quietly(false, () => recoveryAddSource(id, sourceId, bytes))
  )

  handle(IPC.recoveryReadSource, (_event, id, sourceId): Promise<Uint8Array | null> =>
    quietly(null, () => recoveryReadSource(id, sourceId))
  )

  // Takes a font id only, never a path: systemFonts.ts checks it against its
  // table and reads only that file from Windows' Fonts folder.
  handle(IPC.fontsRead, (_event, id): Promise<Uint8Array | null> => quietly(null, () => fontsRead(id)))

  // The paths stay here: only the files' names and bytes go to the page, and
  // no path is put on a list.
  handle(IPC.pickPdfs, (event, multi): Promise<PickedPdf[] | 'cancelled'> =>
    quietly<PickedPdf[] | 'cancelled'>('cancelled', () => pickPdfs(multi === true, pdfDialogShower(event)))
  )

  // pdfFiles.ts checks the request before the dialog shows and writes
  // nothing when a file would be one the page may read or write. The folder
  // comes only from the dialog.
  handle(IPC.saveSplit, (event, baseName, parts, docPath): Promise<SaveSplitResult> =>
    quietly<SaveSplitResult>({ ok: false, reason: 'failed', written: 0 }, () =>
      saveSplit(baseName, parts, docPath, splitFolderShower(event), splitOverwriteAsker(event))
    )
  )

  // files.ts checks the path (a string, a local drive, one this run wrote)
  // before any file system call, and allows it to be read only.
  handle(IPC.openWritten, (_event, path): Promise<boolean> => quietly(false, () => allowWritten(path)))

  // The path stays here: only the file's name and bytes go to the page.
  handle(IPC.openImageFile, (event): Promise<OpenImageResult> =>
    quietly<OpenImageResult>({ ok: false, reason: 'read-failed' }, async () => {
      const path = await imageDialogShower(event)()
      return path === null ? { ok: false, reason: 'cancelled' } : readImageFile(path)
    })
  )

  // The paths stay here: only the files' names and bytes go to the page, and
  // no path is put on a list.
  handle(IPC.pickImages, (event): Promise<PickedImage[] | 'cancelled'> =>
    quietly<PickedImage[] | 'cancelled'>('cancelled', () => pickImages(imagesDialogShower(event)))
  )

  // A page image export to a folder, part by part. imageFiles.ts checks
  // every request; the folder comes only from the dialog, and the split's
  // folder dialog and overwrite question are reused. A session belongs to
  // the window that began it and ends when its page goes: a reload, a
  // crash, the window closing.
  const parts = new PartsSessions()
  const watched = new WeakSet<Electron.WebContents>()
  const watchOwner = (sender: Electron.WebContents): void => {
    if (watched.has(sender)) return
    watched.add(sender)
    const id = sender.id
    sender.on('did-navigate', () => parts.drop(id))
    sender.on('render-process-gone', () => parts.drop(id))
    sender.once('destroyed', () => parts.drop(id))
  }

  handle(IPC.beginImageParts, (event, kind, baseName, pages, docPath): Promise<BeginPartsResult> =>
    quietly<BeginPartsResult>({ ok: false, reason: 'failed' }, async () => {
      watchOwner(event.sender)
      return parts.begin(
        event.sender.id,
        kind,
        baseName,
        pages,
        docPath,
        splitFolderShower(event),
        splitOverwriteAsker(event)
      )
    })
  )

  handle(IPC.writeImagePart, (event, token, bytes): Promise<WritePartResult> =>
    quietly<WritePartResult>({ ok: false, reason: 'failed' }, () => parts.write(event.sender.id, token, bytes))
  )

  handle(IPC.endImageParts, (event, token): Promise<number> => quietly(0, async () => parts.end(event.sender.id, token)))

  // PDF to Word with the helper (convert/pdfToWord.ts checks the request
  // before the dialog shows; the target comes only from the dialog). The
  // progress goes to the window that asked; when that window's page goes,
  // the conversion is cancelled (cancelWhenGone).
  handle(IPC.pdfToWord, (event, bytes, suggestedName, docPath): Promise<PdfToWordResult> => {
    const sender = event.sender
    const own = cancelWhenGone(sender)
    return quietly<PdfToWordResult>({ ok: false, reason: 'failed' }, () =>
      pdfToWord(bytes, suggestedName, docPath, {
        converter: resolveConverter({
          packaged: app.isPackaged,
          resourcesPath: process.resourcesPath,
          appPath: app.getAppPath(),
          execPath: process.execPath,
          env: process.env,
          exists: existsSync
        }),
        choose: exportDialogShower(event, 'docx'),
        progress: (progress) => {
          if (!sender.isDestroyed()) sender.send(IPC.convertProgress, progress)
        },
        onClaimed: own.onClaimed,
        // For the developer only; the user never sees the helper's output.
        stderr: app.isPackaged ? undefined : (tail) => console.error(`PDF to Word helper failed:\n${tail}`)
      })
    ).finally(own.stop)
  })

  handle(IPC.cancelConversion, (): void => cancelConversion())

  // Word to PDF with Word or LibreOffice (convert/wordToPdf.ts). What is on
  // the computer is looked up at the first request, never at start (§5.2),
  // and kept for the run; a look that failed, or that found nothing (one may
  // be installed meanwhile), is not. Both dialogs are main's own; no path
  // comes from the page. When the page that asked goes, the conversion is
  // cancelled.
  // A file the user is asked about first (a downloaded one, or one that
  // refers to addresses outside itself, which a converter may ask) is held
  // for the window that picked it, until its next request or until its page
  // goes; all a page can pass is that the user confirmed it.
  const heldWordFiles = new WeakMap<Electron.WebContents, { file: HeldWordFile; stopWatching: () => void }>()
  const dropHeldWordFile = (sender: Electron.WebContents): HeldWordFile | null => {
    const held = heldWordFiles.get(sender)
    if (!held) return null
    heldWordFiles.delete(sender)
    held.stopWatching()
    return held.file
  }
  let office: Promise<OfficeFound> | null = null
  const officeFound = (): Promise<OfficeFound> => {
    if (office) return office
    const look = findOffice()
    office = look
    const forget = (): void => {
      if (office === look) office = null
    }
    look.then((found) => {
      if (!found.word && found.soffice === null) forget()
    }, forget)
    return look
  }

  handle(IPC.officeConverters, (): Promise<OfficeConverters> =>
    quietly<OfficeConverters>({ word: false, libreOffice: false }, async () => {
      const found = await officeFound()
      return { word: found.word, libreOffice: found.soffice !== null }
    })
  )

  handle(IPC.wordToPdf, (event, options): Promise<WordToPdfResult> => {
    const sender = event.sender
    const own = cancelWhenGone(sender)
    return quietly<WordToPdfResult>({ ok: false, reason: 'failed' }, async () =>
      wordToPdf({
        office: await officeFound(),
        pick: wordDialogShower(event),
        choose: exportDialogShower(event, 'pdf'),
        script: app.isPackaged
          ? join(process.resourcesPath, 'office', 'word-to-pdf.ps1')
          : join(__dirname, '..', '..', 'resources', 'office', 'word-to-pdf.ps1'),
        profileDir: join(app.getPath('userData'), 'office-profile'),
        systemRoot: process.env['SystemRoot'] ?? '',
        wordRunner: testWordRunner(),
        hold: {
          take: () => dropHeldWordFile(sender),
          keep: (file) => {
            dropHeldWordFile(sender)
            heldWordFiles.set(sender, { file, stopWatching: whenPageGone(sender, () => dropHeldWordFile(sender)) })
          }
        },
        confirmHeld: (options as { confirmHeld?: unknown } | null | undefined)?.confirmHeld === true,
        onClaimed: own.onClaimed,
        // For the developer only; the user never sees a program's output.
        stderr: app.isPackaged ? undefined : (tail) => console.error(`Word to PDF failed:\n${tail}`)
      })
    ).finally(own.stop)
  })

  // Takes no arguments: only the one fixed address is ever opened, nothing is sent.
  handle(IPC.openLibreOfficeDownload, (): Promise<boolean> =>
    quietly(false, async () => {
      if (!app.isPackaged && process.env['E2E_USER_DATA_DIR']) {
        ;((globalThis as { __e2eExternal?: string[] }).__e2eExternal ??= []).push(LIBREOFFICE_DOWNLOAD_URL)
        return true
      }
      await shell.openExternal(LIBREOFFICE_DOWNLOAD_URL)
      return true
    })
  )

  // files.ts checks the path (a string, a local drive, a file this run
  // wrote that is still that file, or a file on the read list: recent,
  // session, recovered, dropped, opened or saved documents) before any file system
  // call. Nothing is opened or run: the
  // file manager only shows it. A test run records it instead: no Explorer
  // window may appear.
  handle(IPC.showInFolder, (_event, path): Promise<boolean> =>
    quietly(false, async () => {
      if (!(await canShowInFolder(path))) return false
      if (!app.isPackaged && process.env['E2E_USER_DATA_DIR']) {
        ;((globalThis as { __e2eShown?: string[] }).__e2eShown ??= []).push(path as string)
        return true
      }
      shell.showItemInFolder(path as string)
      return true
    })
  )

  // Ctrl+A, Ctrl+C: a whole document's text. The page gathers it page by
  // page after the copy event is over, so it cannot hand it to that event.
  // Only plain text, and only up to MAX_COPY_CHARS. The write is awaited
  // (Electron's writeText is a promise): true only once the text is on the
  // clipboard, and a write that fails (the clipboard held by another
  // program) is a plain false, not an unhandled rejection.
  handle(IPC.copyText, (_event, text): Promise<boolean> =>
    quietly(false, async () => {
      if (typeof text !== 'string' || text.length > MAX_COPY_CHARS) return false
      await clipboard.writeText(text)
      return true
    })
  )

  // "Report a bug": main writes the report and hides paths, the user name,
  // e-mail addresses and file names in it (diagnostics.ts). The page passes
  // only its error log, a count and the read-aloud engine, all checked.
  // Nothing is sent: the page shows the text for the user to copy or save.
  handle(IPC.bugReport, (_event, input): Promise<string> =>
    quietly('', async () => {
      const checked = reportInput(input)
      if (!checked) return ''
      const settings = getSettings()
      const facts: ReportFacts = {
        product: BRAND.productName,
        version,
        versions: {
          electron: process.versions.electron ?? '',
          chrome: process.versions.chrome ?? '',
          node: process.versions.node
        },
        windows: typeof process.getSystemVersion === 'function' ? process.getSystemVersion() : '',
        arch: process.arch,
        language: resolveLanguage(settings.language, app.getPreferredSystemLanguages()),
        settings
      }
      return buildReport(checked, facts, reportSecrets())
    })
  )

  // Takes no arguments: only BRAND.supportUrl, a fixed https address, is
  // ever opened, and nothing goes with it. There is none yet (false).
  handle(IPC.openSupportPage, (): Promise<boolean> =>
    quietly(false, async () => {
      const url = BRAND.supportUrl
      if (url === null || !url.startsWith('https://')) return false
      if (!app.isPackaged && process.env['E2E_USER_DATA_DIR']) {
        ;((globalThis as { __e2eExternal?: string[] }).__e2eExternal ??= []).push(url)
        return true
      }
      await shell.openExternal(url)
      return true
    })
  )
}

/**
 * Cancels a request's conversion when the page that asked goes
 * (`whenPageGone`): only once that request holds the conversion slot
 * (`onClaimed`), so a window whose request was answered 'busy' never cancels
 * another one's. `stop` ends it.
 */
function cancelWhenGone(sender: Electron.WebContents): { onClaimed(cancel: () => void): void; stop(): void } {
  let gone = false
  let cancelOwn: (() => void) | null = null
  const stop = whenPageGone(sender, () => {
    gone = true
    cancelOwn?.()
  })
  return {
    onClaimed: (cancel) => {
      cancelOwn = cancel
      if (gone) cancel()
    },
    stop
  }
}

/**
 * For end-to-end tests only (a packaged build ignores it): E2E_OFFICE 'none'
 * is a computer with neither Word nor LibreOffice; an absolute path to a
 * `.mjs`/`.js` script that is there is a Word whose script is that one, run
 * by the app itself as Node (see testWordRunner). Otherwise the registry
 * and Program Files are looked at.
 */
async function findOffice(): Promise<OfficeFound> {
  const test = app.isPackaged ? undefined : process.env['E2E_OFFICE']
  if (test === 'none') return { word: false, soffice: null }
  if (test) return { word: testWordRunner() !== undefined, soffice: null }
  const reg = regTool(process.env['SystemRoot'] ?? '')
  return detectOffice({
    regExists: (key) => reg.exists(key),
    regDefault: (key) => reg.defaultValue(key),
    exists: existsSync,
    env: process.env
  })
}

/** E2E_OFFICE's script as what runs instead of PowerShell and the Word script; undefined when there is none. */
function testWordRunner(): OfficeCommand | undefined {
  const script = app.isPackaged ? undefined : process.env['E2E_OFFICE']
  if (!script || script === 'none' || !isAbsolute(script) || !existsSync(script)) return undefined
  if (!['.mjs', '.js'].includes(extname(script).toLowerCase())) return undefined
  return { command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1' } }
}

/** The Word files Word to PDF takes. The filter name stays untranslated: the main process has no i18n. */
const WORD_FILTER: Electron.FileFilter = { name: 'Word', extensions: ['docx', 'doc', 'rtf', 'odt'] }

/**
 * Shows the open dialog for a Word file, once per call: the path the user
 * chose (it stays in the main process), or null when cancelled.
 *
 * For end-to-end tests only: with E2E_OPEN_WORD_PATH set, no dialog is
 * shown and every call answers that path. A packaged build ignores it.
 */
function wordDialogShower(event: IpcMainInvokeEvent): () => Promise<string | null> {
  const testPath = app.isPackaged ? undefined : process.env['E2E_OPEN_WORD_PATH']
  if (testPath) return async () => testPath
  return async () => {
    const options: Electron.OpenDialogOptions = { properties: ['openFile'], filters: [WORD_FILTER] }
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  }
}

/**
 * Shows the open dialog for the images to make a PDF of (PNG and JPEG,
 * several at once), once per call: the paths the user chose, or null when
 * cancelled.
 *
 * For end-to-end tests only: with E2E_PICK_IMAGES set, no dialog is shown
 * and every call answers its paths, separated by '|'. A packaged build
 * ignores the variable.
 */
function imagesDialogShower(event: IpcMainInvokeEvent): () => Promise<string[] | null> {
  const testPaths = app.isPackaged ? undefined : process.env['E2E_PICK_IMAGES']
  if (testPaths) return async () => testPaths.split('|').filter((path) => path !== '')
  return async () => {
    // The filter name stays untranslated: the main process has no i18n.
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'PNG, JPEG', extensions: ['png', 'jpg', 'jpeg'] }]
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled ? null : result.filePaths
  }
}

/**
 * Shows the open dialog for an image (PNG or JPEG), once per call: the path
 * the user chose, or null when cancelled.
 *
 * For end-to-end tests only: with E2E_OPEN_IMAGE_PATH set, no dialog is
 * shown. The variable holds the answers of the dialogs, one per call,
 * separated by '|': a path, or 'cancel'; after the last one, a dialog is
 * cancelled. A packaged build ignores the variable.
 */
let testImageAnswers: string[] | null = null
function imageDialogShower(event: IpcMainInvokeEvent): () => Promise<string | null> {
  const testAnswers = app.isPackaged ? undefined : process.env['E2E_OPEN_IMAGE_PATH']
  if (testAnswers) {
    testImageAnswers ??= testAnswers.split('|')
    const answers = testImageAnswers
    return async () => {
      const answer = answers.shift()
      return answer === undefined || answer === 'cancel' ? null : answer
    }
  }
  return async () => {
    // The filter name stays untranslated: the main process has no i18n.
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile'],
      filters: [{ name: 'PNG, JPEG', extensions: ['png', 'jpg', 'jpeg'] }]
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  }
}

/** The save dialog's filter for each kind of export. The names stay untranslated: the main process has no i18n. */
const EXPORT_FILTERS: Record<ExportKind | 'docx', Electron.FileFilter> = {
  png: { name: 'PNG', extensions: ['png'] },
  jpg: { name: 'JPEG', extensions: ['jpg', 'jpeg'] },
  txt: { name: 'Text', extensions: ['txt'] },
  pdf: { name: 'PDF', extensions: ['pdf'] },
  docx: { name: 'Word', extensions: ['docx'] }
}

/**
 * The save dialog for an export of `kind`, once per call: it starts on the
 * path the caller gives (the document's folder and the suggested name, or
 * the name alone) and answers a path ending in one of the kind's extensions
 * (see `askSavePath`), or null when cancelled.
 *
 * For end-to-end tests only: with E2E_EXPORT_DIR set, no dialog is shown and
 * the answer is `<E2E_EXPORT_DIR>/<the suggested name>`. A packaged build
 * ignores the variable.
 */
function exportDialogShower(
  event: IpcMainInvokeEvent,
  kind: ExportKind | 'docx'
): (defaultPath: string) => Promise<string | null> {
  const testDir = app.isPackaged ? undefined : process.env['E2E_EXPORT_DIR']
  if (testDir) return async (defaultPath) => join(testDir, basename(defaultPath))
  const show = async (defaultPath: string): Promise<string | null> => {
    const options: Electron.SaveDialogOptions = { defaultPath, filters: [EXPORT_FILTERS[kind]] }
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    return result.canceled || !result.filePath ? null : result.filePath
  }
  return (defaultPath) => askSavePath(show, defaultPath, existsSync, exportExtensions(kind))
}

/**
 * Shows the open dialog for PDFs (several when `multi`), once per call: the
 * paths the user chose, or null when cancelled.
 *
 * For end-to-end tests only: with E2E_OPEN_PDF_PATHS set, no dialog is shown
 * and every call answers its paths, separated by '|'. A packaged build
 * ignores the variable.
 */
function pdfDialogShower(event: IpcMainInvokeEvent): (multi: boolean) => Promise<string[] | null> {
  const testPaths = app.isPackaged ? undefined : process.env['E2E_OPEN_PDF_PATHS']
  if (testPaths) return async () => testPaths.split('|').filter((path) => path !== '')
  return async (multi) => {
    // The filter name stays untranslated: the main process has no i18n.
    const options: Electron.OpenDialogOptions = {
      properties: multi ? ['openFile', 'multiSelections'] : ['openFile'],
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled ? null : result.filePaths
  }
}

/**
 * Shows the folder dialog for the parts of a split, once per call: it starts
 * in `start` when there is one, and answers the folder the user chose, or
 * null when cancelled.
 *
 * For end-to-end tests only: with E2E_SPLIT_DIR set, no dialog is shown and
 * the answer is that folder. A packaged build ignores the variable.
 */
function splitFolderShower(event: IpcMainInvokeEvent): (start: string | null) => Promise<string | null> {
  const testDir = app.isPackaged ? undefined : process.env['E2E_SPLIT_DIR']
  if (testDir) return async () => testDir
  return async (start) => {
    const options: Electron.OpenDialogOptions = {
      properties: ['openDirectory', 'createDirectory'],
      ...(start === null ? {} : { defaultPath: start })
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  }
}

/** At most this many of the files that exist are named in the overwrite question. */
const OVERWRITE_NAMES_SHOWN = 10

/**
 * Asks with a native question, in the app's language, whether the files of a
 * split that exist (`names`) may be replaced. True for "Replace"; the safe
 * answer, "Cancel", is the default and what Esc gives.
 *
 * For end-to-end tests only: with E2E_USER_DATA_DIR (every test launch) or
 * E2E_SPLIT_OVERWRITE set, no question is ever shown. The answer is
 * E2E_SPLIT_OVERWRITE ('yes' to replace, anything else not to). A packaged
 * build ignores both.
 */
function splitOverwriteAsker(event: IpcMainInvokeEvent): (names: string[]) => Promise<boolean> {
  if (!app.isPackaged && (process.env['E2E_USER_DATA_DIR'] || process.env['E2E_SPLIT_OVERWRITE'] !== undefined)) {
    const answer = process.env['E2E_SPLIT_OVERWRITE'] === 'yes'
    return async () => answer
  }
  return async (names) => {
    const text = TEXTS[resolveLanguage(getSettings().language, app.getPreferredSystemLanguages())].export.splitOverwrite
    const shown = names.slice(0, OVERWRITE_NAMES_SHOWN)
    const options: Electron.MessageBoxOptions = {
      type: 'question',
      message: text.message,
      detail: names.length > shown.length ? [...shown, '…'].join('\n') : shown.join('\n'),
      buttons: [text.replace, text.cancel],
      defaultId: 1,
      cancelId: 1,
      noLink: true
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const { response } = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options)
    return response === 0
  }
}

/** Asks the page what becomes of its unsaved changes before the window closes (see Api.onCloseRequest). */
export function sendCloseRequest(win: BrowserWindow, id: number): void {
  if (!win.isDestroyed()) win.webContents.send(IPC.closeRequest, id)
}

/**
 * Shows the Save As dialog for one `showSaveDialog` request, once per call:
 * the path the user chose, or null when cancelled.
 *
 * For end-to-end tests only: with E2E_SAVE_DIALOG_PATH set, no dialog is
 * shown. The variable holds the answers of the dialogs one request shows,
 * separated by '|': a path, or 'cancel'; after the last one, a dialog is
 * cancelled. Each dialog's starting path is recorded in
 * `globalThis.__e2eSaveDialogCalls`. A packaged build ignores the variable.
 */
function saveDialogShower(event: IpcMainInvokeEvent): (defaultPath: string) => Promise<string | null> {
  const testAnswers = app.isPackaged ? undefined : process.env['E2E_SAVE_DIALOG_PATH']
  if (testAnswers) {
    const answers = testAnswers.split('|')
    return async (defaultPath) => {
      ;((globalThis as { __e2eSaveDialogCalls?: string[] }).__e2eSaveDialogCalls ??= []).push(defaultPath)
      const answer = answers.shift()
      return answer === undefined || answer === 'cancel' ? null : answer
    }
  }
  return async (defaultPath) => {
    // The filter name stays untranslated: the main process has no i18n.
    const options: Electron.SaveDialogOptions = {
      defaultPath,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    return result.canceled || !result.filePath ? null : result.filePath
  }
}

/** Tells the renderer whether its window is now in full screen. */
export function sendFullscreen(win: BrowserWindow, on: boolean): void {
  if (!win.isDestroyed()) win.webContents.send(IPC.fullscreenChanged, on)
}

/** Asks the renderer to open `paths`; they are put on the allow list first. */
export function sendOpenFiles(win: BrowserWindow, paths: string[]): void {
  if (paths.length === 0) return
  paths.forEach(allowPath)
  win.webContents.send(IPC.openFiles, paths)
}

/** Tells the renderer that a file named on a command line is not there. */
export function sendFileMissing(win: BrowserWindow): void {
  win.webContents.send(IPC.fileMissing)
}
