// Printing through the system's print dialog.
//
// The pages are prepared in a hidden window (print.html): it draws them with
// its own engine worker at the print resolution, one <img> per page on a
// sheet of exactly the page's size, and says when it is ready. That window
// is then printed and closed.
//
// A job has two phases. While the pages are being prepared it can be
// cancelled, and it ends with the app's window. Once the hidden window was
// handed to the printer the system dialog is open on top of it: from then on
// only the print call's own answer ends the job, and the hidden window is
// not destroyed before it (unless the app itself quits).
//
// During the dialog the app's window is locked like the owner of any modal
// dialog: disabled, and it refuses to close. Electron tells nothing between
// "print was called" and "the job is spooled" (the callback is the only
// signal; there is no event for the dialog closing), so the lock cannot
// follow the dialog exactly. It is therefore bounded: it is released by
// itself after LOCK_MAX_MS, and a close or quit asked for after
// LOCK_MIN_MS releases it and goes through. Releasing only frees the app's
// window; the job and its hidden window carry on. The app can never be left
// unusable or unclosable by a print call that does not answer.
//
// A job with `direct` goes straight to a printer instead, with no dialog
// and no lock. The hidden window opens the document and checks that it may
// be printed; only then does it ask for the paper, and the printer is looked
// up and its job started (printers.ts); for a printer that asks for a file
// name (Microsoft Print to PDF, the XPS writer) main first asks for that file
// itself, over the app's window. The window draws the sheets one by
// one and hands each over; it goes down the bridge's stdin, and the next one
// is sent once the printer took it. A cancel, the app's page going (closed,
// reloaded, crashed) or the hidden window breaking aborts the job at the
// printer, and the job is over once the bridge's process is gone.
import { writeFileSync } from 'node:fs'
import { join, win32 } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, type WebContents, type WebContentsPrintOptions } from 'electron'
import {
  IPC,
  type DirectPrint,
  type FileStamp,
  type PrinterDetails,
  type PrinterInfo,
  type PrintPaper,
  type PrintResult,
  type PrintWindowJob
} from '../shared/ipc'
import { parsePrintJob } from '../shared/printPages'
import { expandCopies } from '../shared/printSheets'
import { sameStamp } from '../shared/stamp'
import { messageOf } from '../shared/util'
import TEXTS from 'virtual:main-texts'
import { resolveLanguage } from '../shared/lang'
import { isDocumentPathShape } from './docPath'
import { fileStamp, isAllowed, MAX_FILE_BYTES, readAllowed } from './files'
import {
  listPrinters,
  openPrinterPreferences,
  printerDetails,
  setPrintScript,
  startSpool,
  type Spool,
  type SpoolResult
} from './printers'
import { holdAwake } from './keepAwake'
import { chooseOutputFile, outputName } from './printOutput'
import { createListedCheck, exportTargetRefused, nodeSafeSaveFs } from './safeSave'
import { createSecureWindow, focusWindow, loadRendererPage } from './security'
import { getSettings } from './settings'

const DONE: PrintResult = { ok: true }
const CANCELLED: PrintResult = { ok: false, reason: 'cancelled' }
const FAILED: PrintResult = { ok: false, reason: 'failed' }
const CHANGED: PrintResult = { ok: false, reason: 'changed' }
const NOT_PERMITTED: PrintResult = { ok: false, reason: 'not-permitted' }
const NO_PRINTER: PrintResult = { ok: false, reason: 'no-printer' }

/** The only printer the tests print to, and only into a file. */
const TEST_PRINTER = 'Microsoft Print to PDF'

/** True for an end-to-end test run of an unpackaged build. */
function isTestRun(): boolean {
  return !app.isPackaged && Boolean(process.env['E2E_USER_DATA_DIR'])
}

/**
 * For end-to-end tests only: with E2E_PRINT_TO_FILE naming a folder, a direct
 * job is printed by Microsoft Print to PDF into `print-<n>.pdf` there (any
 * other printer is refused). A test run without it prints nothing at all. A
 * packaged build ignores both variables.
 */
function testOutputFolder(): string | null {
  if (app.isPackaged) return null
  const folder = process.env['E2E_PRINT_TO_FILE']
  return folder && win32.isAbsolute(folder) ? folder : null
}

let testFiles = 0

/**
 * How long the print window may take to load and ask for its job. Tests of
 * unpackaged builds may shorten it; a packaged build ignores the variable.
 */
function startTimeoutMs(): number {
  const override = app.isPackaged ? Number.NaN : Number(process.env['E2E_PRINT_START_TIMEOUT_MS'])
  return Number.isFinite(override) && override > 0 ? override : 30_000
}

/**
 * What Electron reports when the user cancels the system dialog (see
 * PrintReasonFromPrintStatus in Electron's patches/chromium/printing.patch).
 */
const REASON_CANCELED = 'Print job canceled'

/**
 * No page size and no margins are passed on purpose: with the default
 * margins Chromium takes each sheet's size and margins from the page's own
 * `@page` rules (a non-default margin type makes it ignore the CSS page
 * size). What then happens to a sheet, as read in the sources (Electron
 * 45.3.1, Chromium 156; not yet confirmed on a real printer):
 *
 * - For a dialog print Electron sets the scaling to "centre on the paper,
 *   shrink to fit" (InitPrintSettings in patches/chromium/printing.patch).
 * - Blink lays the sheet out at its CSS size and fits it onto the paper the
 *   user chose, taking the paper in the sheet's own orientation: a
 *   landscape page is fitted onto the paper turned sideways, so it is not
 *   shrunk for being landscape. A sheet larger than the paper is shrunk in
 *   proportion; a smaller one is centred, never enlarged
 *   (PageBoxDefaultSizeWithSourceOrientation and TargetShrinkScaleFactor in
 *   blink/renderer/core/layout/pagination_utils.cc).
 * - The browser then draws every page onto the printer's sheet turned to
 *   match it, centred, keeping its proportions, and shrunk only when it is
 *   larger than the area the printer can print on (autorotate in
 *   chrome/browser/printing/print_job.cc, RenderPDFPageToDC in
 *   chrome/services/printing/pdf_to_emf_converter.cc). On a printer that
 *   cannot print to the paper's edge, a page of the paper's own size
 *   therefore comes out slightly smaller than 100 %.
 */
const PRINT_OPTIONS: WebContentsPrintOptions = { silent: false, printBackground: true }

type PrintDone = (success: boolean, failureReason: string) => void
type Printer = (contents: WebContents, options: WebContentsPrintOptions, done: PrintDone) => void

const systemPrinter: Printer = (contents, options, done) => contents.print(options, done)

/**
 * For end-to-end tests only: with E2E_FAKE_PRINT set, the system dialog is
 * not opened. The call is recorded (with the size of every page image, and
 * the document as a PDF when E2E_PRINT_PDF names a file) in
 * `globalThis.__e2ePrintCalls` and answered as the variable says: `1`
 * printed, `cancel` cancelled in the dialog, `fail` failed, `hold` the
 * dialog stays open until the test calls `globalThis.__e2ePrintRelease`
 * with the answer. A packaged build ignores the variables.
 */
function testPrinter(): Printer | null {
  if (app.isPackaged) return null
  const mode = process.env['E2E_FAKE_PRINT']
  if (!mode) return null
  return (contents, options, done) => {
    const store = globalThis as { __e2ePrintCalls?: unknown[]; __e2ePrintRelease?: PrintDone }
    const record = async (): Promise<void> => {
      const images: unknown = await contents.executeJavaScript(
        '[...document.images].map((i) => ({ width: i.naturalWidth, height: i.naturalHeight, complete: i.complete }))'
      )
      const pdfPath = process.env['E2E_PRINT_PDF']
      if (pdfPath) writeFileSync(pdfPath, await contents.printToPDF({ preferCSSPageSize: true, printBackground: true }))
      ;(store.__e2ePrintCalls ??= []).push({ options, images })
    }
    if (mode === 'hold') store.__e2ePrintRelease = done
    record().then(
      () => {
        if (mode === 'hold') return
        if (mode === 'cancel') done(false, REASON_CANCELED)
        else if (mode === 'fail') done(false, 'Print job failed')
        else done(true, '')
      },
      () => done(false, 'Print job failed')
    )
  }
}

/** A job straight to the printer, as it goes. */
interface DirectJob {
  request: DirectPrint
  /** Set by the window's one call for the paper; settles with the spool, or null when none was started. */
  starting: Promise<Spool | null> | null
  spool: Spool | null
  /** A sheet is on its way to the printer. */
  sheetOnWay: boolean
  /** Every sheet was sent and the job is ending; it cannot be cancelled any more. */
  ending: Promise<SpoolResult> | null
}

function resultOf(spooled: SpoolResult): PrintResult {
  if (spooled.ok) return DONE
  if (spooled.reason === 'cancelled') return CANCELLED
  return spooled.reason === 'no-printer' ? NO_PRINTER : FAILED
}

/** Ends what the printer has of a job: waits for an ending one, aborts any other. Never rejects. */
async function stopSpool(direct: DirectJob): Promise<void> {
  const spool = direct.spool ?? (await direct.starting)
  if (!spool) return
  if (direct.ending) await direct.ending
  else await spool.cancel()
}

/** The printers the app's window was last given: the only names a job or a question may name. */
let listed: PrinterInfo[] = []

/** Lists the printers and remembers them as the printable ones; null when they cannot be listed. Never rejects. */
async function listForApp(): Promise<PrinterInfo[] | null> {
  try {
    const printers = await listPrinters()
    if (printers) listed = printers
    return printers
  } catch (error) {
    console.error('The printers could not be listed:', messageOf(error))
    return null
  }
}

const isListed = (name: unknown): name is string =>
  typeof name === 'string' && listed.some((printer) => printer.name === name)

const isPaperId = (paper: unknown): paper is number =>
  typeof paper === 'number' && Number.isInteger(paper) && paper >= 1 && paper <= 65535

/**
 * Asks, over the app's window, for the file a printer that asks for a file
 * name (PrinterDetails.savesAs) writes: the path chosen, or null when the
 * user cancelled. Main asks instead of the driver, whose own question would
 * come from the hidden bridge and might never be seen. A document the
 * program has open or opened is refused, by any name for it, and the user is
 * asked again (printOutput.ts). The filter names stay untranslated.
 */
async function askOutputFile(owner: WebContents, title: string, type: 'pdf' | 'oxps'): Promise<string | null> {
  const texts = TEXTS[resolveLanguage(getSettings().language, app.getPreferredSystemLanguages())]
  const win = (): BrowserWindow | null => (owner.isDestroyed() ? null : BrowserWindow.fromWebContents(owner))
  const listed = createListedCheck(nodeSafeSaveFs)
  return chooseOutputFile({
    suggested: outputName(title, type, texts.print.fileName),
    show: async (defaultPath) => {
      const options: Electron.SaveDialogOptions = {
        defaultPath,
        filters: [type === 'oxps' ? { name: 'OpenXPS', extensions: ['oxps'] } : { name: 'PDF', extensions: ['pdf'] }]
      }
      const parent = win()
      const result = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
      return result.canceled || !result.filePath ? null : result.filePath
    },
    refused: (path) => exportTargetRefused(path, nodeSafeSaveFs, listed),
    warn: async () => {
      const options: Electron.MessageBoxOptions = { type: 'warning', message: texts.pages.saveError['not-allowed'], noLink: true }
      const parent = win()
      if (parent) await dialog.showMessageBox(parent, options)
      else await dialog.showMessageBox(options)
    }
  })
}

/**
 * Looks the printer of a direct job up and starts its job: the paper, its
 * margins and what the printer does go to the window. The settings were
 * checked with the job; the printer named is one the app's window was given.
 * A printer that asks for a file name gets the file main asked the user for
 * (`owner` is the app window's contents); a cancel there cancels the job.
 * Never rejects.
 */
async function openDirect(
  { settings, copies, title }: DirectPrint,
  owner: WebContents
): Promise<{ spool: Spool; paper: PrintPaper } | PrintResult> {
  try {
    let name = settings.printer
    if (name === null) {
      const printers = await listForApp()
      if (!printers) return FAILED
      name = printers.find((printer) => printer.isDefault)?.name ?? null
      if (name === null) return NO_PRINTER
    }
    const folder = testOutputFolder()
    if (folder !== null && name !== TEST_PRINTER) return FAILED
    const details: PrinterDetails | null = await printerDetails(name, settings.paper)
    if (!details) return NO_PRINTER
    const paper = details.papers.find((candidate) => candidate.id === details.paper)
    if (!paper) return FAILED
    // A booklet is printed on both sides, turned over the short edge.
    const duplex = !details.duplex ? 'simplex' : settings.booklet ? 'short' : settings.duplex
    // The same rule the window repeats the sheets by.
    const { driverCopies } = expandCopies([], copies, details.maxCopies, duplex !== 'simplex')
    // Chosen here only (the test hook's folder, or the user's answer), never by IPC.
    let toFile: string | null = null
    if (folder !== null) {
      toFile = win32.join(folder, `print-${++testFiles}.pdf`)
    } else if (details.savesAs) {
      toFile = await askOutputFile(owner, title, details.savesAs)
      if (toFile === null) return CANCELLED
    }
    const spool = await startSpool({
      printer: name,
      paper: details.paper,
      copies: driverCopies,
      duplex,
      color: settings.color,
      title,
      ...(toFile !== null ? { toFile } : {})
    })
    if (!spool) return FAILED
    return {
      spool,
      paper: {
        paper: { width: paper.width, height: paper.height },
        margins: details.margins,
        maxCopies: details.maxCopies,
        duplex: duplex !== 'simplex'
      }
    }
  } catch (error) {
    // Only the message: no printer name, path or title.
    console.error('The printer could not be started:', messageOf(error))
    return FAILED
  }
}

interface ActiveJob {
  /** The hidden window's contents; the only sender its IPC is answered for. */
  contents: WebContents
  /** The app window's contents, which asked for the job and gets its progress. */
  owner: WebContents
  /** For a job straight to the printer; null for one through the system dialog. */
  direct: DirectJob | null
  /** The document and its password, until the print window has taken them. */
  payload: PrintWindowJob | null
  /** True once the window was handed to the printer: the system dialog may be open. */
  printing: boolean
  /** True while the app's window is locked for the dialog. */
  locked: boolean
  /** When the window was handed to the printer (ms). */
  printedAt: number
  /** Frees the app's window; the job itself goes on. */
  unlock(): void
  /** The print window has loaded and taken its job. */
  started(): void
  /** Hands the window to the printer; the app's window is modal-locked until the answer. */
  print(printer: Printer): void
  /**
   * The print window broke (its process is gone, it left its page). Before
   * the dialog phase the job fails at once. During it the print call is
   * given a moment to answer by itself first, so that the window is not
   * destroyed under an open dialog unless it has to be.
   */
  fail(): void
  finish(result: PrintResult): void
}

/** How long a broken print window waits for the print call's own answer. */
const DIALOG_GRACE_MS = 5000
/** The longest the app's window stays locked for one print call. */
export const LOCK_MAX_MS = 2 * 60_000
/**
 * How long a close or quit is refused once the dialog opened. Long enough
 * that a close already on its way does not tear the dialog's owner down as
 * the dialog appears; after it, the user's wish to close wins.
 */
export const LOCK_MIN_MS = 5000

/** True from the moment a job is accepted until its result is known. */
let busy = false
/** The app window's contents that asked for the job, while `busy`. */
let busyOwner: WebContents | null = null
/** A cancel that arrived while the job's file was still being read. */
let cancelRequested = false
let active: ActiveJob | null = null

/**
 * Prepares the job in a hidden window and prints that window, or (`direct`)
 * sends the sheets it draws straight to the printer. Never rejects; a direct
 * job resolves once its printer process is gone.
 */
function printInWindow(owner: WebContents, payload: PrintWindowJob, direct: DirectPrint | null): Promise<PrintResult> {
  return new Promise((resolve) => {
    const ownerWindow = BrowserWindow.fromWebContents(owner)
    // Owned by the app's window, so that the system dialog stays in front of it.
    const win = createSecureWindow('print', {
      show: false,
      parent: ownerWindow ?? undefined
    })
    const contents = win.webContents
    let startTimer: ReturnType<typeof setTimeout> | undefined
    let graceTimer: ReturnType<typeof setTimeout> | undefined
    let lockTimer: ReturnType<typeof setTimeout> | undefined
    // While the dialog is open the app's window stays: closing it would
    // destroy the dialog's owner in the middle of the dialog. Not for ever,
    // though (see refusesToClose).
    const keepOpen = (event: { preventDefault(): void }): void => {
      if (refusesToClose()) event.preventDefault()
    }
    const onOwnerGone = (): void => {
      // While the lock holds, the print call's answer (or the hidden
      // window's own end) finishes the job; nothing is destroyed from here.
      // Without it the app's window was closed for good: all of it goes.
      if (!job.locked) job.finish(CANCELLED)
    }
    // A direct job also ends with the page that asked for it (reloaded,
    // crashed): nothing is left to show its progress or cancel it.
    const onOwnerPageGone = (): void => job.finish(CANCELLED)
    const job: ActiveJob = {
      contents,
      owner,
      direct: direct && { request: direct, starting: null, spool: null, sheetOnWay: false, ending: null },
      payload,
      printing: false,
      locked: false,
      printedAt: 0,
      unlock() {
        if (!job.locked) return
        job.locked = false
        clearTimeout(lockTimer)
        if (ownerWindow && !ownerWindow.isDestroyed()) {
          ownerWindow.off('close', keepOpen)
          ownerWindow.setEnabled(true)
        }
      },
      // From here on the job takes as long as its pages take; the progress
      // panel's Cancel is the way out.
      started: () => clearTimeout(startTimer),
      print(printer) {
        job.printing = true
        job.printedAt = Date.now()
        if (ownerWindow && !ownerWindow.isDestroyed()) {
          job.locked = true
          ownerWindow.prependListener('close', keepOpen)
          ownerWindow.setEnabled(false)
          lockTimer = setTimeout(() => {
            console.error('The print call has not answered; the window is usable again.')
            job.unlock()
          }, LOCK_MAX_MS)
        }
        try {
          printer(contents, PRINT_OPTIONS, (success, failureReason) => {
            if (success) return job.finish(DONE)
            if (failureReason === REASON_CANCELED) return job.finish(CANCELLED)
            console.error(`The print job failed: ${failureReason || 'unknown reason'}`)
            job.finish(FAILED)
          })
        } catch (error) {
          console.error('The print dialog could not be opened:', messageOf(error))
          job.finish(FAILED)
        }
      },
      fail() {
        // A direct job that is ending no longer needs its window.
        if (job.direct) {
          if (!job.direct.ending) job.finish(FAILED)
        } else if (!job.printing) job.finish(FAILED)
        else graceTimer ??= setTimeout(() => job.finish(FAILED), DIALOG_GRACE_MS)
      },
      finish(result) {
        if (active !== job) return
        active = null
        clearTimeout(startTimer)
        clearTimeout(graceTimer)
        // The document and the password are not kept past the job.
        job.payload = null
        owner.off('destroyed', onOwnerGone)
        owner.off('did-navigate', onOwnerPageGone)
        owner.off('render-process-gone', onOwnerPageGone)
        if (job.locked) {
          job.unlock()
          // The dialog was in front; the app's window comes back to it.
          if (ownerWindow && !ownerWindow.isDestroyed()) focusWindow(ownerWindow)
        }
        if (!win.isDestroyed()) win.destroy()
        // A direct job is over once its printer process is.
        if (job.direct) void stopSpool(job.direct).then(() => resolve(result))
        else resolve(result)
      }
    }
    active = job
    startTimer = setTimeout(() => {
      console.error('The print window did not start in time.')
      job.finish(FAILED)
    }, startTimeoutMs())

    owner.once('destroyed', onOwnerGone)
    if (direct) {
      owner.on('did-navigate', onOwnerPageGone)
      owner.on('render-process-gone', onOwnerPageGone)
    }
    // Closed by anything but `finish` (which is a no-op by then).
    win.on('closed', () => job.finish(FAILED))
    contents.on('render-process-gone', (_event, details) => {
      console.error(`The print window's process is gone (${details.reason}).`)
      job.fail()
    })
    contents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
      if (!isMainFrame) return
      console.error(`The print window could not be loaded (${code} ${description}).`)
      job.finish(FAILED)
    })
    // The hidden window has no console of its own to look at. Its messages
    // never contain the document or the password.
    contents.on('console-message', ({ level, message }) => {
      if (level === 'warning') console.warn(`[print] ${message}`)
      else if (level === 'error') console.error(`[print] ${message}`)
    })
    loadRendererPage(win, 'print.html').catch(() => {
      // A window destroyed while loading (a cancel) rejects too; a real
      // failure was reported by did-fail-load already.
      job.finish(FAILED)
    })
  })
}

/**
 * The file at `path` while it is the one `stamp` names, before and after it
 * is read (another program may be writing it); null when it is not, or
 * cannot be read. One that changed is not read at all.
 */
async function readIfStill(path: string, stamp: FileStamp): Promise<Uint8Array | null> {
  const still = async (): Promise<boolean> => {
    const now = await fileStamp(path)
    return now.ok && sameStamp(now.stamp, stamp)
  }
  if (!(await still())) return null
  const file = await readAllowed(path)
  return file.ok && (await still()) ? file.bytes : null
}

async function runPrint(owner: WebContents, raw: unknown): Promise<PrintResult> {
  const request = parsePrintJob(raw)
  // One job at a time: a second one is refused, not queued.
  if (!request || busy) return FAILED
  // Before any file system call: only a file on a local drive or a network
  // share, and only one the page was given (the allow list: a share path is
  // on it only when the user opened it). The renderer's word is not taken.
  if (!isDocumentPathShape(request.path) || !isAllowed(request.path)) return FAILED
  const { direct } = request
  if (direct) {
    // A test run prints only into a file; a named printer must be one the
    // app's window was given in this run (no other name reaches the spooler).
    if (isTestRun() && testOutputFolder() === null) return FAILED
    if (direct.settings.printer !== null && !isListed(direct.settings.printer)) return FAILED
  }
  busy = true
  busyOwner = owner
  cancelRequested = false
  // The computer does not go to sleep in the middle of a print (keepAwake.ts).
  const letSleep = holdAwake()
  try {
    let bytes: Uint8Array | null
    if (request.bytes !== undefined) {
      // The document with its unsaved changes: the file is not read, but the
      // page must still have been given it, and the bytes are bounded like a
      // file that is read.
      if (!isAllowed(request.path)) return FAILED
      if (request.bytes.length === 0 || request.bytes.length > MAX_FILE_BYTES) return FAILED
      bytes = request.bytes
    } else if (request.stamp !== undefined) {
      // The document on screen is printed: when the file is no longer what
      // was opened, the page is told and sends the document itself.
      bytes = await readIfStill(request.path, request.stamp)
    } else {
      const file = await readAllowed(request.path)
      if (!file.ok) return FAILED
      bytes = file.bytes
    }
    if (cancelRequested || owner.isDestroyed()) return CANCELLED
    if (bytes === null) return CHANGED
    const payload: PrintWindowJob = { bytes, pages: request.pages, dpi: request.dpi }
    if (request.password !== undefined) payload.password = request.password
    if (direct) payload.direct = { settings: direct.settings, copies: direct.copies }
    return await printInWindow(owner, payload, direct ?? null)
  } catch (error) {
    // Only the message: the job itself (path, password) is never logged.
    console.error('Printing failed:', messageOf(error))
    active?.finish(FAILED)
    return FAILED
  } finally {
    letSleep()
    busy = false
    busyOwner = null
  }
}

/** The running job when `sender` is its print window. */
function jobOf(sender: WebContents): ActiveJob | null {
  return active && active.contents === sender ? active : null
}

/**
 * Ends the running job as failed when `contents` is its print window (it
 * left its page, say). Returns whether it was.
 */
export function failPrintWindow(contents: WebContents): boolean {
  const job = jobOf(contents)
  if (!job) return false
  job.fail()
  return true
}

/**
 * Asked when the app's window is to close or the app to quit. True while
 * that must not happen: the system dialog has just opened on the hidden
 * window. Once the dialog phase has lasted LOCK_MIN_MS the lock is released
 * instead and the answer is false: the user wants out, and gets out.
 */
export function refusesToClose(): boolean {
  const job = active
  if (!job?.locked) return false
  if (Date.now() - job.printedAt < LOCK_MIN_MS) return true
  job.unlock()
  return false
}

/**
 * Registers printing: the app window's requests, answered only for senders
 * `isAppSender` lets through (it throws for any other), and the print
 * window's own channel, answered only for the running job's print window.
 */
export function registerPrint(isAppSender: (event: Electron.IpcMainInvokeEvent) => boolean): void {
  const printer = testPrinter() ?? systemPrinter
  const refuseStranger = (event: Electron.IpcMainInvokeEvent, channel: string): void => {
    if (!isAppSender(event)) throw new Error(`${channel} is only answered for the app's window.`)
  }
  // The default path fits unpackaged runs (src/main and out/main).
  if (app.isPackaged) setPrintScript(join(process.resourcesPath, 'print', 'print.ps1'))

  ipcMain.handle(IPC.listPrinters, (event): Promise<PrinterInfo[] | null> => {
    refuseStranger(event, IPC.listPrinters)
    return listForApp()
  })

  ipcMain.handle(IPC.printerDetails, async (event, name: unknown, paper: unknown): Promise<PrinterDetails | null> => {
    refuseStranger(event, IPC.printerDetails)
    if (!isListed(name) || !isPaperId(paper)) return null
    try {
      return await printerDetails(name, paper)
    } catch (error) {
      console.error('The printer could not be asked:', messageOf(error))
      return null
    }
  })

  // Windows' own preferences window of a listed printer. A test run records
  // the request instead: no window may appear on screen.
  ipcMain.handle(IPC.openPrinterPreferences, (event, name: unknown): boolean => {
    refuseStranger(event, IPC.openPrinterPreferences)
    if (!isListed(name)) return false
    if (!isTestRun()) return openPrinterPreferences(name)
    return openPrinterPreferences(name, {
      spawn: (() => {
        ;((globalThis as { __e2ePrinterPreferences?: string[] }).__e2ePrinterPreferences ??= []).push(name)
        return { on: () => {}, unref: () => {} }
      }) as never
    })
  })

  ipcMain.handle(IPC.print, (event, raw: unknown): Promise<PrintResult> => {
    refuseStranger(event, IPC.print)
    return runPrint(event.sender, raw)
  })

  ipcMain.handle(IPC.cancelPrint, (event): void => {
    refuseStranger(event, IPC.cancelPrint)
    if (active) {
      // Not while the system dialog may be open: that dialog has its own
      // Cancel. Nor once every sheet of a direct job is with the printer.
      if (active.owner === event.sender && !active.printing && !active.direct?.ending) active.finish(CANCELLED)
    } else if (busy && busyOwner === event.sender) {
      cancelRequested = true
    }
  })

  ipcMain.handle(IPC.printTakeJob, (event): PrintWindowJob | null => {
    const job = jobOf(event.sender)
    if (!job) return null
    const { payload } = job
    job.payload = null
    if (payload) job.started()
    return payload
  })

  ipcMain.on(IPC.printWindowProgress, (event, done: unknown, total: unknown) => {
    const job = jobOf(event.sender)
    if (!job || job.printing || typeof done !== 'number' || typeof total !== 'number') return
    if (!job.owner.isDestroyed()) job.owner.send(IPC.printProgress, done, total)
  })

  ipcMain.on(IPC.printWindowFail, (event, reason: unknown) => {
    const job = jobOf(event.sender)
    if (!job || job.printing || job.direct?.ending) return
    job.finish(reason === 'not-permitted' ? NOT_PERMITTED : FAILED)
  })

  ipcMain.on(IPC.printWindowReady, (event) => {
    const job = jobOf(event.sender)
    if (!job || job.printing) return
    if (job.direct) endDirect(job, job.direct)
    else job.print(printer)
  })

  // A direct job's window has opened the document and may print it: now the
  // printer is looked up and its job started. Once per job.
  ipcMain.handle(IPC.printWindowPaper, async (event): Promise<PrintPaper | null> => {
    const job = jobOf(event.sender)
    const direct = job?.direct
    if (!job || !direct || direct.starting) return null
    const opening = openDirect(direct.request, job.owner)
    direct.starting = opening.then((opened) => ('spool' in opened ? opened.spool : null))
    const opened = await opening
    if (!('spool' in opened)) {
      job.finish(opened)
      return null
    }
    direct.spool = opened.spool
    // Ended meanwhile: finish() aborts the job that has just started.
    return active === job ? opened.paper : null
  })

  // One sheet of a direct job: answered once the printer took it. False
  // tells the window to send no more (the job is over).
  ipcMain.handle(IPC.printWindowSheet, async (event, png: unknown, landscape: unknown): Promise<boolean> => {
    const job = jobOf(event.sender)
    const direct = job?.direct
    if (!job || !direct) return false
    const { spool } = direct
    if (!spool || direct.ending || direct.sheetOnWay || !(png instanceof Uint8Array) || typeof landscape !== 'boolean') {
      job.finish(FAILED)
      return false
    }
    direct.sheetOnWay = true
    try {
      await spool.sheet(png, landscape)
      return active === job
    } catch {
      // The job is over at the printer; its end says why.
      if (active === job) {
        direct.ending ??= spool.end()
        job.finish(resultOf(await direct.ending))
      }
      return false
    } finally {
      direct.sheetOnWay = false
    }
  })
}

/** Every sheet of a direct job was sent: the printer finishes it, and the job ends with its answer. */
function endDirect(job: ActiveJob, direct: DirectJob): void {
  if (direct.ending) return
  const { spool } = direct
  if (!spool || direct.sheetOnWay) {
    job.finish(FAILED)
    return
  }
  direct.ending = spool.end()
  void direct.ending.then((spooled) => job.finish(resultOf(spooled)))
}
