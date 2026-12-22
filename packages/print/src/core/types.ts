// The print job and printer types the main process, the hidden print window
// and the print dialog share (moved out of src/shared/ipc.ts, which re-exports them).
import type { Margins } from './printSheets'
import type { PrintSettings } from './settings'

/** What to print: pages of a file the renderer may read. */
export interface PrintJob {
  path: string
  /**
   * The document to print instead of the file on disk, when it has unsaved
   * changes. The path must still be readable for the page, and the bytes no
   * more than the main process's file size limit.
   */
  bytes?: Uint8Array
  /**
   * The file as it was read into the document on screen (a FileStamp). With
   * it the file is printed only while it is still that one; otherwise, or
   * when it cannot be read, the answer is 'changed' and the job can be sent
   * again with `bytes`.
   */
  stamp?: { size: number; mtimeMs: number; ino: string }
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

/** 'changed': the file is no longer the one `PrintJob.stamp` names, or cannot be read; nothing was printed. */
export type PrintFailure = 'cancelled' | 'not-permitted' | 'no-printer' | 'changed' | 'failed'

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
