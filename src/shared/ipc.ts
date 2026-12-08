import type { Margins } from './printSheets'
import type { PrintSettings, Settings } from './settings-schema'

export interface RecentEntry {
  path: string
  name: string
  lastPage: number
  openedAt: number
}

export type FileErrorCode = 'not-found' | 'not-allowed' | 'too-large' | 'read-failed'

/**
 * A file's identity on disk, taken when it is read or saved. A save to the
 * same path is refused while the file on disk no longer matches it.
 */
export interface FileStamp {
  size: number
  mtimeMs: number
  /** The file index (inode), as a decimal string: a file replaced by another one has a new one. */
  ino: string
}

export type ReadFileResult = { ok: true; bytes: Uint8Array; stamp: FileStamp } | { ok: false; code: FileErrorCode }

/**
 * Why a save failed. 'changed-on-disk': another program changed (or removed)
 * the file since it was read; 'read-only': the file is marked read-only;
 * 'locked': the file could not be replaced, because another program has it
 * open or because replacing it is not permitted (Windows reports both the
 * same way), so the message must cover both; 'no-permission': the folder
 * cannot be written to; 'disk-full': no space left. 'not-allowed': the path
 * is not writable for the page (see Api.saveFile).
 */
export type SaveErrorCode =
  | 'not-allowed'
  | 'changed-on-disk'
  | 'read-only'
  | 'locked'
  | 'no-permission'
  | 'disk-full'
  | 'failed'

/**
 * A complete save: the main process keeps nothing between requests, so after
 * 'changed-on-disk' the same request can be sent again, with the same bytes
 * and `overwriteChanged: true`, once the user chose to overwrite.
 */
export interface SaveRequest {
  path: string
  /** The whole file; it must be a PDF (start with `%PDF-`). */
  bytes: Uint8Array
  /** The file as it was read or last saved; null for a new target (Save As). */
  expected: FileStamp | null
  /** True after the user chose to overwrite a file that changed on disk. */
  overwriteChanged: boolean
}

export type SaveResult = { ok: true; stamp: FileStamp } | { ok: false; code: SaveErrorCode }

/** How a notes export went (see Api.saveExport); `path` is where the user chose to save it. */
export type SaveExportResult = { ok: true; path: string } | { ok: false; reason: 'cancelled' | SaveErrorCode }

/** What `saveExport` writes: UTF-8 text, a PDF, or a page image (PNG, JPEG). */
export type ExportKind = 'txt' | 'pdf' | 'png' | 'jpg'

/** What the parts of a page image export are (see Api.beginImageParts). */
export type ImageKind = 'png' | 'jpg'

/**
 * An image the user picked to make a PDF of (see Api.pickImages): its name
 * (plain text, only to show) and, when it can be used, its bytes (a PNG or
 * JPEG). Never its path.
 */
export type PickedImage =
  | { ok: true; name: string; bytes: Uint8Array }
  | { ok: false; name: string; reason: 'too-large' | 'unreadable' | 'unsupported' }

/**
 * How beginning a page image export to a folder went (see
 * Api.beginImageParts): the session's token and the folder the user chose,
 * or why not.
 */
export type BeginPartsResult =
  | { ok: true; token: string; folder: string }
  | { ok: false; reason: 'cancelled' | 'not-allowed' | 'failed' }

/** How writing one part of a page image export went (see Api.writeImagePart). */
export type WritePartResult = { ok: true } | { ok: false; reason: SaveErrorCode }

/** A source PDF for `insert-pdf`: the SHA-256 of its bytes, 64 lowercase hex digits (the main process computes it). */
export type SourceId = string

/** How many sources a document (and so its recovery log) holds at most; also how many PDFs one pick reads. */
export const MAX_SOURCES = 20

/**
 * The Windows fonts overlay text that Helvetica cannot draw is stamped
 * with, in their order of preference (see `chooseOverlayFont`): the only
 * files `fontsRead` reads.
 */
export const OVERLAY_FONT_IDS = ['arial', 'yahei', 'yugothic', 'malgun'] as const
export type OverlayFontId = (typeof OVERLAY_FONT_IDS)[number]

export const isOverlayFontId = (x: unknown): x is OverlayFontId => (OVERLAY_FONT_IDS as readonly unknown[]).includes(x)

/** The largest file an export writes (a notes list, a new file from the page tools, a page image); shared by main and the engine. */
export const MAX_EXPORT_BYTES = 200 * 1024 ** 2

/**
 * The most pixels an image may claim to be turned into a PDF page: a tiny
 * file can claim a huge size, and decoding it would run the engine's WASM
 * memory (2 GiB at most, never given back) out.
 */
export const MAX_IMAGE_PIXELS = 100_000_000

/** The longest text, in UTF-16 code units, that `Api.copyText` puts on the clipboard (a whole document's text). */
export const MAX_COPY_CHARS = 50_000_000

/** The most lines of the error log a bug report takes (the last ones), and the most characters of each. */
export const MAX_REPORT_LINES = 50
export const MAX_REPORT_LINE = 1000

/** Which read-aloud engine the page uses, for a bug report; 'unknown' until reading was set up. */
export type ReportSpeech = 'onecore' | 'web' | 'none' | 'unknown'

/** What the page puts into a bug report (see Api.bugReport): no names, no paths of its own. */
export interface BugReportInput {
  /** The page's recent errors and warnings, the oldest first. */
  log: string[]
  /** How many documents are open. */
  openDocuments: number
  speech: ReportSpeech
}

/**
 * A PDF the user picked (see Api.pickPdfs): its name (plain text, only to
 * show) and, when it can be used, its bytes and their SHA-256. Never its path.
 */
export type PickedPdf =
  | { ok: true; name: string; id: SourceId; bytes: Uint8Array }
  | { ok: false; name: string; reason: 'too-large' | 'unreadable' | 'not-pdf' }

/**
 * How saving the parts of a split went (see Api.saveSplit): the folder the
 * user chose and how many files were written, or why not and how many were
 * written before it stopped.
 */
export type SaveSplitResult =
  | { ok: true; folder: string; count: number }
  | { ok: false; reason: 'cancelled' | SaveErrorCode; written: number }

/** How far a conversion run in another process is (see Api.onConvertProgress): `done` of `total` steps. */
export interface ConvertProgress {
  done: number
  total: number
}

/**
 * Why a conversion run in another process failed. 'busy': another one is
 * running; 'no-helper': the program that converts is not there;
 * 'encrypted': the document is encrypted (never handed to another process);
 * 'timeout': the program fell silent or took too long; 'failed': anything
 * else, the program's own reasons included. The rest are the save's;
 * 'changed-on-disk' there means the target is no longer as it was when the
 * user chose it (another program created or changed it meanwhile), and it
 * was left alone.
 */
export type ConvertFailure = 'cancelled' | 'busy' | 'no-helper' | 'encrypted' | 'timeout' | 'failed' | SaveErrorCode

/**
 * How a PDF to Word conversion went (see Api.pdfToWord): where the Word file
 * was written and the pages that could not be converted (1-based, in order;
 * usually none), or why not.
 */
export type PdfToWordResult = { ok: true; path: string; skipped: number[] } | { ok: false; reason: ConvertFailure }

/** The programs on this computer that can turn a Word file into a PDF (see Api.officeConverters). */
export interface OfficeConverters {
  word: boolean
  libreOffice: boolean
}

/**
 * How a Word to PDF conversion went (see Api.wordToPdf): where the PDF was
 * written and which program made it, or why not. 'no-converter': neither
 * Word nor LibreOffice is there; 'unsupported': the file is not a Word file
 * of a kind that can be converted (.docx, .doc, .rtf, .odt, by its
 * signature); 'too-large': over 100 MB; 'unreadable': it could not be read;
 * 'from-internet': the file carries a mark that it came from the internet
 * (Zone.Identifier, zone 3 or 4); 'remote-content': it carries none, but
 * refers to something outside itself that is loaded without a click, or
 * could not be read to tell. Neither was converted; main holds the file for
 * this window until the next call, which converts it only with
 * `{ confirmHeld: true }`. There, 'changed-on-disk' means the held file
 * changed or went meanwhile, and 'cancelled' that nothing was held.
 */
export type WordToPdfResult =
  | { ok: true; path: string; via: 'word' | 'libreoffice' }
  | { ok: false; reason: 'no-converter' | 'unsupported' | 'too-large' | 'unreadable' | 'from-internet' | 'remote-content' | ConvertFailure }

/** Api.wordToPdf's one option: the user confirmed converting the file main holds for this window. */
export interface WordToPdfOptions {
  confirmHeld?: boolean
}

/** A recovery log as read back (see Api.recoveryRead): its lines and the sources kept beside it. */
export interface RecoveryLog {
  lines: string[]
  sources: SourceId[]
}

/** What to print: pages of a file the renderer may read. */
export interface PrintJob {
  path: string
  /**
   * The document to print instead of the file on disk, when it has unsaved
   * changes. The path must still be readable for the page, and the bytes no
   * more than the main process's file size limit.
   */
  bytes?: Uint8Array
  /** For a protected document. Lives in memory only; never stored or logged. */
  password?: string
  /** 0-based, in the order they are printed. */
  pages: number[]
  /** The resolution the pages are drawn with; 300 by default. */
  dpi: number
  /**
   * Straight to the printer, sheet by sheet, with these settings. Without it
   * the job goes through the system's print dialog.
   */
  direct?: DirectPrint
}

/** How a job goes straight to the printer. */
export interface DirectPrint {
  /** Exactly as the settings validator would keep them; anything else refuses the job. */
  settings: PrintSettings
  /** 1 to MAX_PRINT_COPIES. */
  copies: number
  /** The job's name in the print queue. */
  title: string
}

/** A Windows OneCore voice, as the speech bridge lists it; `id` is Windows' own (VoiceInformation.Id). */
export interface SpeechVoiceInfo {
  id: string
  name: string
  /** A BCP 47 tag, e.g. tr-TR. */
  lang: string
}

/** The longest text, in UTF-16 code units, `Api.speechSynthesize` takes at once (a sentence or so). */
export const MAX_SPEECH_TEXT = 2000

/** A printer as Windows lists it. */
export interface PrinterInfo {
  name: string
  isDefault: boolean
}

/** A paper a printer takes: its driver's id (RawKind) and name, and its size in pt, always upright (width <= height). */
export interface PaperInfo {
  id: number
  name: string
  width: number
  height: number
}

/** What a printer can do, and its chosen paper with the margins it cannot print on there (portrait pt). */
export interface PrinterDetails {
  duplex: boolean
  color: boolean
  /** The most copies the driver makes itself, 1 or more. */
  maxCopies: number
  papers: PaperInfo[]
  /** The chosen paper's id: the one asked for when the printer has it, else the printer's default. */
  paper: number
  margins: Margins
  /**
   * Only for a printer that asks the user for a file name (Microsoft Print
   * to PDF, the XPS writer): the kind of file it writes.
   */
  savesAs?: 'pdf' | 'oxps'
}

export type PrintFailure = 'cancelled' | 'not-permitted' | 'no-printer' | 'failed'

export type PrintResult = { ok: true } | { ok: false; reason: PrintFailure }

/** A print job as the hidden print window receives it: the file itself, not its path. */
export interface PrintWindowJob {
  bytes: Uint8Array
  password?: string
  pages: number[]
  dpi: number
  /** For a job that goes straight to the printer: how its sheets are laid out. */
  direct?: { settings: PrintSettings; copies: number }
}

/** The paper of a job that goes straight to the printer, as the printer has it. */
export interface PrintPaper {
  /** Upright, in pt. */
  paper: { width: number; height: number }
  /** What the printer cannot print on, for the upright paper (pt). */
  margins: Margins
  /** The most copies the driver makes itself. */
  maxCopies: number
  /** Both sides of the paper are printed. */
  duplex: boolean
}

/**
 * What the hidden print window can ask of the main process, exposed to it
 * as `window.printHost`. The main process answers these for the print
 * window of the running job only.
 */
export interface PrintHostApi {
  /** The job to prepare. Handed out once; null when there is none. */
  takeJob(): Promise<PrintWindowJob | null>
  /** `done` of `total` pages are drawn. */
  progress(done: number, total: number): void
  /** Every page is drawn and laid out: the document can be printed. */
  ready(): void
  /** The job cannot be printed. */
  fail(reason: 'not-permitted' | 'failed'): void
  /**
   * For a job that goes straight to the printer, once the document is open
   * and may be printed: the printer is looked up and the job started. Asked
   * once; null when the job is over (the main process has ended it).
   */
  paper(): Promise<PrintPaper | null>
  /**
   * Sends one sheet (a PNG of the whole paper, as turned) to the printer;
   * resolves when the printer took it. False: the job is over or cancelled,
   * send no more.
   */
  sheet(png: Uint8Array, landscape: boolean): Promise<boolean>
}

/** An open tab as the renderer reports it to the main process. `page` is 0-based. */
export interface TabState {
  path: string
  page: number
  /** True once the document has opened (not loading or waiting for a password). */
  opened: boolean
  /** True while the document has changes that are not saved. */
  dirty: boolean
}

/** A saved signature: a PNG kept in the user's profile (see main/signatures.ts). */
export interface SignatureEntry {
  id: string
  png: Uint8Array
  createdAt: number
}

/** A bookmark label's length, in characters (code points), at most. */
export const MAX_BOOKMARK_LABEL = 200

/**
 * A personal bookmark on a page of a file (see main/bookmarks.ts). Kept in
 * the user's profile, never in the PDF. `page` is 0-based; `label` is the
 * user's own text, at most 200 characters.
 */
export interface Bookmark {
  id: string
  page: number
  label: string
  createdAt: number
}

/**
 * An image file the user picked (see Api.openImageFile): its name (plain
 * text, only to show) and its bytes, a PNG or JPEG.
 */
export type OpenImageResult =
  | { ok: true; name: string; bytes: Uint8Array }
  | { ok: false; reason: 'cancelled' | 'too-large' | 'unsupported' | 'read-failed' }

/**
 * Unsaved edits of a document, logged as they were made (see
 * main/recovery.ts) and offered back after a crash. `path` and `stamp` name
 * the file the edits apply to (the tab's base); `actions` is how many there
 * are; `updatedAt` is ms since epoch.
 */
export interface RecoveryOffer {
  id: string
  path: string
  name: string
  stamp: FileStamp
  updatedAt: number
  actions: number
  /** False when the edits cannot be replayed: the file is gone or changed since, or the log is not complete. */
  applicable: boolean
  reason: 'missing' | 'changed' | 'truncated' | null
}

/** What starts a recovery log: the tab's id and the file its edits apply to. */
export interface RecoveryStart {
  id: string
  path: string
  stamp: FileStamp
  /** The log this one takes the place of (a restored offer's): not counted against the limit on logs. */
  replaces?: string
}

/** A message the main process leaves for the next page load (see Api.takeStartupNotice). */
export type StartupNotice = 'crash-loop'

/** Everything the renderer can ask of the main process, exposed as `window.api`. */
export interface Api {
  openFileDialog(): Promise<string[]>
  readFile(path: string): Promise<ReadFileResult>
  /**
   * Writes a whole PDF through a temp file and a rename, so the file on disk
   * is either the old one or the new one, never half written.
   *
   * The path must be on the main process's write list, which is not the read
   * list: it holds files the user opened through the main process (open
   * dialog, command line, second instance), session files that were writable
   * when their tab was recorded, and Save As results. A file opened from the
   * recent list or dropped onto the window is readable but not writable:
   * Ctrl+S on it answers 'not-allowed', and the save flow then opens Save As
   * pre-filled with that path (the user picking it there makes it writable).
   */
  saveFile(req: SaveRequest): Promise<SaveResult>
  /**
   * Native Save As dialog; the chosen path (always ending in .pdf) becomes
   * readable and writable. Null when cancelled. When the user typed a name
   * without `.pdf` and the name with `.pdf` exists, the dialog is shown again
   * on that name, so the native dialog asks before it is overwritten.
   */
  showSaveDialog(suggestedPath: string): Promise<string | null>
  pathForDroppedFile(file: File): string
  /** Adds the path to the allow list when it is an existing `.pdf` file. */
  allowDroppedPath(path: string): Promise<boolean>
  getSettings(): Promise<Settings>
  updateSettings(patch: Partial<Settings>): Promise<Settings>
  getSystemLocales(): Promise<string[]>
  /**
   * Registers the packaged app with Windows for this user (HKCU), then opens
   * its page in "Default apps" of Windows Settings (or the plain page), where
   * the user makes it the PDF program; nothing else, and nothing of what the
   * page passes. False when it could not be registered or opened.
   */
  openDefaultApps(): Promise<boolean>
  /** The program's version: package.json's, as built (not Electron's). */
  getVersion(): Promise<string>
  getRecent(): Promise<RecentEntry[]>
  removeRecent(path: string): Promise<void>
  /**
   * The files to open as the page starts: those from the command line (or a
   * second instance) that are still waiting, else the last session when the
   * setting allows it. They are handed out once; ask on every page load.
   */
  getStartupPaths(): Promise<string[]>
  /** Subscribes to files the main process wants opened; returns an unsubscribe function. */
  onOpenFiles(cb: (paths: string[]) => void): () => void
  /** Tells the main process which tabs are open, so it can save the session and the recent list. */
  reportTabs(tabs: TabState[], active: number): void
  /** Reloads the window (after the PDF engine stopped); the open tabs come back. */
  restartWindow(): Promise<void>
  /**
   * What the page should tell the user as it starts: 'crash-loop' when the
   * window crashed again and again and was loaded without its tabs. Handed
   * out once; null when there is nothing to tell.
   */
  takeStartupNotice(): Promise<StartupNotice | null>
  setFullscreen(on: boolean): Promise<void>
  /** Subscribes to the window entering (true) and leaving (false) full screen; returns an unsubscribe function. */
  onFullscreenChange(cb: (on: boolean) => void): () => void
  /**
   * Prints pages of a file through the system's print dialog, or straight to
   * a printer with `job.direct`. Resolves when the job was handed to the
   * printer, was cancelled or failed. One job runs at a time; another one
   * asked for meanwhile fails.
   */
  print(job: PrintJob): Promise<PrintResult>
  /** The printers, the default one marked; null when they cannot be listed (print through the system dialog then). */
  listPrinters(): Promise<PrinterInfo[] | null>
  /** What a printer the last list gave can do, with `paper` (or its default paper); null when it cannot be asked. */
  printerDetails(name: string, paper: number): Promise<PrinterDetails | null>
  /** Opens Windows' preferences of a printer the last list gave; false when it could not. */
  openPrinterPreferences(name: string): Promise<boolean>
  /** Subscribes to how many pages of the running print job are drawn; returns an unsubscribe function. */
  onPrintProgress(cb: (done: number, total: number) => void): () => void
  /** Cancels the running print job, whose `print` call then resolves as cancelled. */
  cancelPrint(): Promise<void>
  /**
   * Subscribes to the main process asking, before the window closes or the
   * app quits, what becomes of unsaved changes; the request is answered
   * with `answerClose`. The main process may send it again while it waits
   * (see main/closeGuard.ts); the answer goes to the latest one. Returns an
   * unsubscribe function. While nothing is subscribed (the app's page is not
   * up: it failed to draw, say) a request is answered at once, and so is one
   * still open when the last subscriber leaves: `CLOSE_UNATTENDED`, which
   * lets the window close but keeps the recovery logs of unsaved edits.
   */
  onCloseRequest(cb: () => void): () => void
  /** The answer to the open close request: true lets the window close (or the app quit), false keeps it. */
  answerClose(proceed: boolean): void
  /** Tells the main process the open close request is in hand: the user is being asked. */
  holdClose(): void
  /** The saved signatures, the newest first; null when they cannot be read. */
  listSignatures(): Promise<SignatureEntry[] | null>
  /**
   * Saves a signature (a PNG of at most 2 MB). Null when it is refused (not
   * a PNG, too large, or 20 are saved already) or could not be written.
   */
  addSignature(png: Uint8Array): Promise<SignatureEntry | null>
  /** Deletes a saved signature; its file is removed. False when it could not be. */
  deleteSignature(id: string): Promise<boolean>
  /** Native open dialog for PNG/JPEG; the file is read in main and returned, its path is never exposed. */
  openImageFile(): Promise<OpenImageResult>
  /**
   * The bookmarks of a file the page may read, by page; an empty list for
   * any other path, or when they cannot be read.
   */
  getBookmarks(path: string): Promise<Bookmark[]>
  /**
   * Replaces the bookmarks of a file the page may read and returns what was
   * kept: invalid items are dropped, labels trimmed to 200 characters, at
   * most 500 per file, sorted by page. An empty list removes the file's
   * entry. Any other path changes nothing and gets an empty list.
   */
  setBookmarks(path: string, items: Bookmark[]): Promise<Bookmark[]>
  /**
   * Saves an export: the native save dialog opens on `suggestedName` (a
   * file name only) in the folder of `docPath` (the document the export is
   * from, used only when the page may read it) with a filter for the kind,
   * its extension made sure of (`.jpg` or `.jpeg` for 'jpg'), and the bytes
   * (UTF-8 text, a PDF, a PNG or a JPEG, as the kind says; at most 200 MB)
   * are written there safely. A path that is a document the page may read or write (any
   * open one), or another name for the same file, is refused as
   * 'not-allowed', so the user's PDF is never replaced; the path becomes
   * neither readable nor writable for the page (a PDF can be opened through
   * `openWritten`).
   */
  saveExport(kind: ExportKind, suggestedName: string, bytes: Uint8Array, docPath: string): Promise<SaveExportResult>
  /**
   * The native open dialog for PNG and JPEG images, several at once. The
   * files are read in the main process (at most 100, each at most 50 MB and
   * MAX_IMAGE_PIXELS, 256 MB in all) and returned with their names, in the
   * order picked; their paths are never exposed nor put on any list.
   */
  pickImages(): Promise<PickedImage[] | 'cancelled'>
  /**
   * Begins a page image export to a folder: the files are named
   * `<baseName> - <n>.<png|jpg>`, n being each page's number (1-based; `pages`
   * are 0-based, 1 to 10 000 of them, strictly increasing). The folder dialog
   * starts at the folder of `docPath` when the page may read it. Nothing is
   * written when one of the files would be a document the page may read or
   * write, or another name for one ('not-allowed'); files that exist are
   * asked about once. Each window has one session at a time: a new one
   * closes the one before.
   */
  beginImageParts(kind: ImageKind, baseName: string, pages: number[], docPath: string): Promise<BeginPartsResult>
  /**
   * Writes the next part of the session (an image of its kind, at most
   * 200 MB), safely. The first failure closes the session, and so does the
   * last part.
   */
  writeImagePart(token: string, bytes: Uint8Array): Promise<WritePartResult>
  /** Closes the session (when it is not closed already) and says how many of its parts were written. */
  endImageParts(token: string): Promise<number>
  /**
   * Shows a file this run wrote (an export, a split's part, a page image) in
   * its folder in the file manager. False, and nothing happens, for any other
   * path, or when the file was replaced since it was written.
   */
  showInFolder(path: string): Promise<boolean>
  /**
   * Puts plain text on the clipboard (Ctrl+A, Ctrl+C: a whole document's
   * text). False, and the clipboard is left as it was, for anything that is
   * not a string or is longer than MAX_COPY_CHARS, or when the clipboard
   * cannot be written.
   */
  copyText(text: string): Promise<boolean>
  /**
   * The diagnostic text of a bug report, made by the main process: the
   * program's, Electron's, Chrome's, Node's and Windows' versions, the UI
   * language, a few settings (never the author or printer name), the number
   * of open documents, the read-aloud engine and the page's recent errors
   * (the last MAX_REPORT_LINES, each cut to MAX_REPORT_LINE characters).
   * Paths, the user name, e-mail addresses and file names are hidden
   * (shared/redact). Nothing is sent anywhere. '' for a malformed request.
   */
  bugReport(input: BugReportInput): Promise<string>
  /**
   * Opens BRAND.supportUrl, the one fixed address, in the default browser;
   * nothing of the page goes with it. False when there is none (as now) or
   * it could not be opened.
   */
  openSupportPage(): Promise<boolean>
  /**
   * The native open dialog for PDFs (several when `multi`). The files are read
   * in the main process and returned with their names and SHA-256s; their
   * paths are never exposed nor made readable or writable for the page.
   */
  pickPdfs(multi: boolean): Promise<PickedPdf[] | 'cancelled'>
  /**
   * Saves the parts of a split (1 to 1000 PDFs of at most 200 MB each) as
   * `<baseName> - <n>.pdf` (n from 1) in a folder the user chooses, which
   * starts at the folder of `docPath` when the page may read it. Nothing is
   * written when one of the files would be a document the page may read or
   * write, or another name for one ('not-allowed'). Files that exist are
   * asked about once, with a native question. The files are written one by
   * one, safely; the first failure stops it. They become neither readable nor
   * writable for the page (each can be opened through `openWritten`).
   */
  saveSplit(baseName: string, parts: Uint8Array[], docPath: string): Promise<SaveSplitResult>
  /**
   * Makes a PDF that this run wrote (a PDF export or a split's part) readable
   * for the page, so it can be opened like any file; never writable. False,
   * and nothing changes, for any other path, or when the file was replaced
   * since it was written.
   */
  openWritten(path: string): Promise<boolean>
  /**
   * Converts a PDF (`bytes`, the document as shown; never an encrypted one)
   * to Word with the helper that comes with the app. The native save dialog
   * opens first, on `suggestedName` in the folder of `docPath` when the page
   * may read it, with a `.docx` filter; nothing runs before the user chose.
   * A path that is a document the page may read or write, or another name
   * for one, is refused ('not-allowed'). The helper runs hidden, in a folder
   * of its own that is removed however the run ends; its progress comes
   * through `onConvertProgress`. A target that is no longer as it was when
   * the user chose it is never written over ('changed-on-disk'). The Word file is written safely and can be
   * shown in its folder (`showInFolder`). One conversion runs at a time.
   */
  pdfToWord(bytes: Uint8Array, suggestedName: string, docPath: string): Promise<PdfToWordResult>
  /** Subscribes to how far the running conversion is; returns an unsubscribe function. */
  onConvertProgress(cb: (progress: ConvertProgress) => void): () => void
  /** Cancels the running conversion, whose request then resolves as 'cancelled'; nothing is written. */
  cancelConversion(): Promise<void>
  /** Whether Word or LibreOffice is on this computer, looked up once per run (see wordToPdf). */
  officeConverters(): Promise<OfficeConverters>
  /**
   * Converts a Word file to PDF with Word (hidden, macros off, read-only)
   * or, without it or when it fails, with LibreOffice (headless, in a
   * profile of the app's own). The native open dialog picks the file (its
   * path stays in the main process), then the save dialog opens on
   * `<name>.pdf` in its folder; nothing runs before the user chose. The
   * file is copied into a folder of the app's own that is removed however
   * the run ends. The PDF is written safely, never over a document the page
   * may read or write, nor over a file that changed meanwhile
   * ('changed-on-disk'), and can then be opened (`openWritten`). One
   * conversion runs at a time.
   *
   * A file marked as downloaded from the internet ('from-internet'), or
   * that refers to something outside itself ('remote-content'), is not
   * converted at first: main holds it for this window, for one call.
   * After the user confirms, `{ confirmHeld: true }` converts that
   * held file without the open dialog. No path ever comes from the page.
   */
  wordToPdf(options?: WordToPdfOptions): Promise<WordToPdfResult>
  /**
   * Opens LibreOffice's official download page in the default browser;
   * nothing else, and nothing is sent. False when it could not be opened.
   */
  openLibreOfficeDownload(): Promise<boolean>
  /**
   * Begins (or begins again, empty) the recovery log `<userData>/recovery/<id>`
   * of a tab whose file the page may read and that is still as `stamp` says.
   * False when it was refused or could not be written.
   */
  recoveryStart(meta: RecoveryStart): Promise<boolean>
  /**
   * Appends lines (one action each, no line breaks) to a log that was
   * started. False when nothing was written: the log is not there, or this
   * would make it too long, in which case it is marked incomplete and
   * takes no more lines.
   */
  recoveryAppend(id: string, lines: string[]): Promise<boolean>
  /** Marks a recovery log incomplete (the page missed writing part of it): it takes no more lines and is never replayed. */
  recoveryStop(id: string): Promise<void>
  /** Removes a recovery log. */
  recoveryClear(id: string): Promise<void>
  /**
   * The recovery logs on disk, the newest first. The files of those that can
   * be replayed become readable for the page (and writable when they were
   * when their log began).
   */
  recoveryList(): Promise<RecoveryOffer[]>
  /**
   * The lines of a recovery log (a last line cut short is left out) and the
   * sources kept beside it. Null when there is no such log.
   */
  recoveryRead(id: string): Promise<RecoveryLog | null>
  /**
   * Keeps the bytes of source `sourceId` (their SHA-256) beside a started
   * log, once. False when refused (a hash that is not the bytes', a log not
   * started or stopped) or not written; a source that would make the log too
   * large stops it.
   */
  recoveryAddSource(id: string, sourceId: SourceId, bytes: Uint8Array): Promise<boolean>
  /** The bytes of a source kept beside a log, checked against their SHA-256; null when there are none (or they changed). */
  recoveryReadSource(id: string, sourceId: SourceId): Promise<Uint8Array | null>
  /**
   * The bytes of the Windows font `id` (one of OVERLAY_FONT_IDS, read from
   * the Fonts folder of Windows), for overlay text. Null when the file is
   * not there or cannot be read, and for anything that is not such an id.
   */
  fontsRead(id: OverlayFontId): Promise<Uint8Array | null>
  /**
   * The Windows OneCore voices, through the speech bridge (Windows
   * PowerShell, started at the first request and ended after a minute of
   * rest). Null when the bridge is not working: no PowerShell, a restricted
   * one (then not tried again this run), or no answer in time.
   */
  speechVoices(): Promise<SpeechVoiceInfo[] | null>
  /**
   * `text` read by the voice `voiceId` (one the last `speechVoices` listed)
   * at `rate` (0.5 to 2, 1 is normal), as a WAV kept in memory only: the
   * text goes to the bridge over its stdin, never to its command line nor
   * to disk. Null when refused (a text that is not a string, is blank or is
   * longer than MAX_SPEECH_TEXT; another rate or voice; two requests waiting
   * already), cancelled, or failed. Requests are made one after another.
   */
  speechSynthesize(text: string, voiceId: string, rate: number): Promise<Uint8Array | null>
  /** Answers every request not answered yet with null; the bridge keeps running. */
  speechCancel(): void
  /** Opens Windows' speech settings (ms-settings:speech), where voices are added; false when it could not. */
  openSpeechSettings(): Promise<boolean>
}

/**
 * The preload's answer to a close request that no page is there to answer
 * (nothing subscribed to it, or the last subscriber left while it was open).
 * The window may close, but nobody resolved the documents' unsaved changes:
 * unlike the page's own go-ahead (`true`), it leaves their recovery logs for
 * the next start to offer.
 */
export const CLOSE_UNATTENDED = 'unattended'

/** An answer to a close request: the page's `true` (go on) or `false` (stay), or `CLOSE_UNATTENDED`. */
export type CloseAnswer = boolean | typeof CLOSE_UNATTENDED

/** Which of the app's windows a renderer belongs to. */
export type WindowRole = 'app' | 'print'

/**
 * The renderer command-line switch that names its window's role (followed by
 * the role). The main process sets it; the preload reads it.
 */
export const WINDOW_ROLE_ARG = '--app-window-role='

export const IPC = {
  openFileDialog: 'file:open-dialog',
  readFile: 'file:read',
  saveFile: 'file:save',
  saveDialog: 'file:save-dialog',
  allowDroppedPath: 'file:allow-dropped',
  getSettings: 'settings:get',
  updateSettings: 'settings:update',
  getSystemLocales: 'system:locales',
  openDefaultApps: 'settings:default-apps',
  getVersion: 'about:version',
  getRecent: 'recent:get',
  removeRecent: 'recent:remove',
  getStartupPaths: 'file:startup-paths',
  openFiles: 'file:open-files',
  reportTabs: 'session:report-tabs',
  restartWindow: 'window:restart',
  takeStartupNotice: 'window:startup-notice',
  setFullscreen: 'window:set-fullscreen',
  fullscreenChanged: 'window:fullscreen-changed',
  print: 'print:run',
  printProgress: 'print:progress',
  cancelPrint: 'print:cancel',
  closeRequest: 'window:close-request',
  closeAnswer: 'window:close-answer',
  closeHold: 'window:close-hold',
  listSignatures: 'signatures:list',
  addSignature: 'signatures:add',
  deleteSignature: 'signatures:delete',
  openImageFile: 'image:open',
  getBookmarks: 'bookmarks:get',
  setBookmarks: 'bookmarks:set',
  saveExport: 'export:save',
  pickPdfs: 'pdf:pick',
  saveSplit: 'split:save',
  pickImages: 'image:pick',
  beginImageParts: 'image-parts:begin',
  writeImagePart: 'image-parts:write',
  endImageParts: 'image-parts:end',
  showInFolder: 'file:show-in-folder',
  copyText: 'clipboard:write-text',
  bugReport: 'report:make',
  openSupportPage: 'report:open-support-page',
  openWritten: 'file:open-written',
  pdfToWord: 'convert:pdf-to-word',
  convertProgress: 'convert:progress',
  cancelConversion: 'convert:cancel',
  officeConverters: 'convert:office-converters',
  wordToPdf: 'convert:word-to-pdf',
  openLibreOfficeDownload: 'convert:libreoffice-download',
  recoveryStart: 'recovery:start',
  recoveryAppend: 'recovery:append',
  recoveryStop: 'recovery:stop',
  recoveryClear: 'recovery:clear',
  recoveryList: 'recovery:list',
  recoveryRead: 'recovery:read',
  recoveryAddSource: 'recovery:add-source',
  recoveryReadSource: 'recovery:read-source',
  fontsRead: 'fonts:read',
  listPrinters: 'print:list-printers',
  printerDetails: 'print:printer-details',
  openPrinterPreferences: 'print:printer-preferences',
  printTakeJob: 'print-window:take-job',
  printWindowProgress: 'print-window:progress',
  printWindowReady: 'print-window:ready',
  printWindowFail: 'print-window:fail',
  printWindowPaper: 'print-window:paper',
  printWindowSheet: 'print-window:sheet',
  speechVoices: 'speech:voices',
  speechSynthesize: 'speech:synthesize',
  speechCancel: 'speech:cancel',
  openSpeechSettings: 'speech:open-settings'
} as const

declare global {
  interface Window {
    api: Api
    /** Only in the hidden print window. */
    printHost?: PrintHostApi
  }
}
