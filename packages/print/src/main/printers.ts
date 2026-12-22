import { spawn as nodeSpawn } from 'node:child_process'
import { win32 } from 'node:path'
import type { PaperInfo, PrinterDetails, PrinterInfo } from '../core/types'
import type { Margins } from '../core/printSheets'
import { childEnv, killTree, windowsFolder, type ProtocolLine } from '@kadran/win-process/main/runner'
import {
  bridgeCommand,
  frame,
  openBridge as openPsBridge,
  type Bridge,
  type BridgeCommand
} from '@kadran/win-process/main/psBridge'

/**
 * The bridge to the Windows printers: Windows PowerShell running the app's
 * print.ps1 (see setPrintScript), hidden and without a shell, one process per
 * request. Everything it needs goes over its stdin (the printer's name, the
 * job, the sheets as PNG); its command line is always the same. The sheets
 * are never written to disk: each goes down the pipe and is printed and
 * dropped before the next is sent (`Spool.sheet` resolves when the printer
 * took it), so at most one sheet is ever on its way.
 *
 * A bridge that cannot start, runs in a restricted PowerShell or does not
 * answer is "not working" (null): the app then prints through the system's
 * print dialog instead. The protocol is described at the top of print.ps1.
 */

export type { PaperInfo, PrinterDetails, PrinterInfo }
export { bridgeCommand, type BridgeCommand }

export interface SpoolSpec {
  printer: string
  /** The paper's id (PaperInfo.id). */
  paper: number
  /** Copies the driver makes, collated; 1 to 32767. */
  copies: number
  duplex: 'simplex' | 'long' | 'short'
  color: boolean
  /** The job's name in the print queue. */
  title: string
  /** An absolute path the printer driver writes its output to instead of printing (tests only). */
  toFile?: string
}

export type SpoolResult = { ok: true } | { ok: false; reason: 'cancelled' | 'no-printer' | 'failed' }

export interface Spool {
  /**
   * Sends one sheet, a PNG of the whole paper, upright or on its side.
   * Resolves when the printer took it; rejects when the job is over (see
   * `end` for why) or a sheet is still on its way.
   */
  sheet(png: Uint8Array, landscape: boolean): Promise<void>
  /** Ends the job after the sheets sent: resolves once the process is gone. */
  end(): Promise<SpoolResult>
  /**
   * Aborts the job (the process is killed if it has not ended `cancelMs`
   * later); resolves once the process is gone, and `end` answers cancelled.
   * After `end` it only waits for the process: `end` answers as it does.
   */
  cancel(): Promise<void>
}

/** How long the bridge may take, in ms. */
export interface PrinterLimits {
  /** A list, the details, or the start of a job. */
  queryMs: number
  /** One sheet, or the end of the job. */
  sheetMs: number
  /** After a cancel closed its stdin, the time the process has to end before it is killed. */
  cancelMs: number
}

export interface PrinterDeps {
  bridge: BridgeCommand
  spawn: typeof nodeSpawn
  killTree: (pid: number) => Promise<void>
  limits: PrinterLimits
}

const LIMITS: PrinterLimits = { queryMs: 15_000, sheetMs: 120_000, cancelMs: 10_000 }
/** The longest stdout line print.ps1 writes, with room to spare. */
const MAX_LINE = 64 * 1024
/** As in print.ps1. */
const MAX_SHEET_BYTES = 512 * 1024 * 1024
/** Windows allows 220 characters; more than this is not a printer name. */
const MAX_NAME = 1024
const MAX_TITLE = 255
/** PrinterSettings.Copies is an Int16. */
const MAX_COPIES = 32767
const MAX_PAPERS = 1000
/** pt per hundredth of an inch. */
const PT = 0.72

const CONTROL = /[\u0000-\u001f\u007f-\u009f]/

/** Where print.ps1 is; none until the app says (see setPrintScript). */
let script: string | null = null

/**
 * Where print.ps1 is. The package has no default: each app sets it before it
 * asks the printers anything (Kadran PDF: resources/print in the source tree
 * or next to out/, and `<resources>/print` when packaged).
 */
export function setPrintScript(path: string): void {
  script = path
}

/** The script set with setPrintScript; an error when none was set. */
function printScript(): string {
  if (script === null) throw new Error('print.ps1 has no path: call setPrintScript first.')
  return script
}

function depsOf(given: Partial<PrinterDeps>): PrinterDeps {
  return {
    bridge: given.bridge ?? bridgeCommand(printScript(), process.env['SystemRoot'], process.env),
    spawn: given.spawn ?? nodeSpawn,
    killTree: given.killTree ?? killTree,
    limits: given.limits ?? LIMITS
  }
}

/** Starts print.ps1; null when it could not be started at all. */
function openBridge(deps: PrinterDeps, onLine: (line: ProtocolLine) => void): Bridge | null {
  return openPsBridge(deps, onLine, MAX_LINE)
}

type ErrorCode = 'no-printer' | 'failed' | 'restricted'

function errorCode(code: unknown): ErrorCode {
  return code === 'no-printer' || code === 'restricted' ? code : 'failed'
}

/** Runs one request that answers lines and `done`: 'done', an error code, or 'failed' for no answer. */
async function query(request: object, deps: PrinterDeps, collect: (line: ProtocolLine) => void): Promise<'done' | ErrorCode> {
  let outcome: 'done' | ErrorCode | null = null
  const bridge = openBridge(deps, (line) => {
    if (outcome !== null) return
    if (line.type === 'done') outcome = 'done'
    else if (line.type === 'error') outcome = errorCode(line['code'])
    else collect(line)
  })
  if (!bridge) return 'failed'
  bridge.write([frame(request)])
  bridge.closeInput()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    bridge.kill()
  }, deps.limits.queryMs)
  await bridge.exited
  clearTimeout(timer)
  return timedOut ? 'failed' : (outcome ?? 'failed')
}

function isPrinterName(name: unknown): name is string {
  return typeof name === 'string' && name.length > 0 && name.length <= MAX_NAME
}

/** The names the last list gave: the only ones the printer preferences open for. */
let listedNames = new Set<string>()

/** The printers, the default one marked (one at most); null when the bridge is not working. */
export async function listPrinters(given: Partial<PrinterDeps> = {}): Promise<PrinterInfo[] | null> {
  const found: PrinterInfo[] = []
  const outcome = await query({ type: 'list' }, depsOf(given), (line) => {
    const { name, isDefault } = line
    if (line.type !== 'printer' || !isPrinterName(name) || typeof isDefault !== 'boolean') return
    if (found.some((printer) => printer.name === name)) return
    found.push({ name, isDefault: isDefault && !found.some((printer) => printer.isDefault) })
  })
  if (outcome !== 'done') return null
  listedNames = new Set(found.map((printer) => printer.name))
  return found
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

const NO_MARGINS: Margins = { left: 0, top: 0, right: 0, bottom: 0 }

/**
 * The file a printer writes when it asks the user for a file name: one on
 * the PORTPROMPT: port (Microsoft Print to PDF, the XPS writer). Its driver
 * would show that question itself, from the hidden bridge (see print.ts,
 * which asks instead). OpenXPS when the driver's name says it is an XPS
 * writer, PDF otherwise; undefined for a printer that does not ask. `port`
 * is the printer's port as Windows keeps it (a pool lists several, with
 * commas).
 */
export function savesAsOf(port: unknown, driver: unknown): 'pdf' | 'oxps' | undefined {
  if (typeof port !== 'string') return undefined
  if (!port.split(',').some((one) => one.trim().toUpperCase() === 'PORTPROMPT:')) return undefined
  return typeof driver === 'string' && /\bXPS\b/i.test(driver) ? 'oxps' : 'pdf'
}

/**
 * The margins the printer cannot print on, as portrait pt, from the paper's
 * size and its printable area (both in hundredths of an inch, as the driver
 * gave them). Nothing sensible from the driver: no margins. Each is kept
 * within 0 and half the paper's side.
 */
function marginsOf(paper: { width: number; height: number }, area: unknown): Margins {
  if (!isRecord(area)) return NO_MARGINS
  const { x, y, width, height } = area
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return NO_MARGINS
  if (!positive(width) || !positive(height)) return NO_MARGINS
  let sides = { left: x, top: y, right: paper.width - x - width, bottom: paper.height - y - height }
  if (paper.width > paper.height) {
    // A paper the driver gives on its side is shown upright; which way it
    // turns is unknown, so each side gets the larger of the two that may land there.
    const across = Math.max(sides.top, sides.bottom)
    const along = Math.max(sides.left, sides.right)
    sides = { left: across, top: along, right: across, bottom: along }
  }
  const halfWidth = (Math.min(paper.width, paper.height) * PT) / 2
  const halfHeight = (Math.max(paper.width, paper.height) * PT) / 2
  const clamp = (value: number, most: number): number => Math.min(Math.max(value * PT, 0), most)
  return {
    left: clamp(sides.left, halfWidth),
    top: clamp(sides.top, halfHeight),
    right: clamp(sides.right, halfWidth),
    bottom: clamp(sides.bottom, halfHeight)
  }
}

/**
 * What a printer can do, and `paper` (or, when the printer lacks it, its
 * default paper) with its margins. Null for a printer that is not there, a
 * driver that answers nothing usable, or a bridge that is not working.
 */
export async function printerDetails(
  name: string,
  paper: number,
  given: Partial<PrinterDeps> = {}
): Promise<PrinterDetails | null> {
  if (!isPrinterName(name) || !Number.isSafeInteger(paper)) return null
  const papers: PaperInfo[] = []
  const sizes = new Map<number, { width: number; height: number }>()
  let details: ProtocolLine | null = null
  const outcome = await query({ type: 'details', printer: name, paper }, depsOf(given), (line) => {
    if (line.type === 'details') {
      details ??= line
      return
    }
    const { id, name: paperName, width, height } = line
    if (line.type !== 'paper' || papers.length >= MAX_PAPERS) return
    if (!Number.isSafeInteger(id) || typeof paperName !== 'string' || !positive(width) || !positive(height)) return
    const key = id as number
    if (sizes.has(key)) return
    sizes.set(key, { width, height })
    papers.push({
      id: key,
      name: paperName.slice(0, MAX_NAME),
      width: Math.min(width, height) * PT,
      height: Math.max(width, height) * PT
    })
  })
  const line = details as ProtocolLine | null
  if (outcome !== 'done' || line === null) return null
  const chosen = line['paper']
  const size = typeof chosen === 'number' ? sizes.get(chosen) : undefined
  if (size === undefined) return null
  const maxCopies = line['maxCopies']
  const savesAs = savesAsOf(line['port'], line['driver'])
  return {
    duplex: line['duplex'] === true,
    color: line['color'] === true,
    maxCopies: Number.isSafeInteger(maxCopies) && (maxCopies as number) >= 1 ? Math.min(maxCopies as number, MAX_COPIES) : 1,
    papers,
    paper: chosen as number,
    margins: marginsOf(size, line['area']),
    ...(savesAs ? { savesAs } : {})
  }
}

/** The print request for print.ps1; a TypeError for a spec that is not one. */
function printRequest(spec: SpoolSpec): object {
  if (!isPrinterName(spec.printer)) throw new TypeError('A print job needs a printer name.')
  if (!Number.isSafeInteger(spec.paper)) throw new TypeError('A print job needs a paper id.')
  if (!Number.isSafeInteger(spec.copies) || spec.copies < 1 || spec.copies > MAX_COPIES) {
    throw new TypeError(`Copies are 1 to ${MAX_COPIES}.`)
  }
  if (spec.duplex !== 'simplex' && spec.duplex !== 'long' && spec.duplex !== 'short') {
    throw new TypeError('Duplex is simplex, long or short.')
  }
  if (typeof spec.color !== 'boolean') throw new TypeError('Color is true or false.')
  if (typeof spec.title !== 'string') throw new TypeError('A print job needs a title.')
  if (spec.toFile !== undefined && (typeof spec.toFile !== 'string' || !win32.isAbsolute(spec.toFile))) {
    throw new TypeError('toFile is an absolute path.')
  }
  return {
    type: 'print',
    printer: spec.printer,
    paper: spec.paper,
    copies: spec.copies,
    duplex: spec.duplex,
    color: spec.color,
    title: spec.title.replace(new RegExp(CONTROL.source, 'g'), ' ').slice(0, MAX_TITLE),
    toFile: spec.toFile ?? null
  }
}

const OVER = 'The print job is over.'

/**
 * Starts a print job: resolves once the printer is ready for the first
 * sheet, or with a spool that is already over (a printer that is not there,
 * a job the driver refused: `end` says which). Null when the bridge is not
 * working. A TypeError for a spec that is not one.
 */
export async function startSpool(spec: SpoolSpec, given: Partial<PrinterDeps> = {}): Promise<Spool | null> {
  const request = printRequest(spec)
  const deps = depsOf(given)
  const { queryMs, sheetMs, cancelMs } = deps.limits
  let error: ErrorCode | null = null
  let done = false
  let over = false
  let ending = false
  let cancelled = false
  let timedOut = false
  let sent = 0
  let waiter: { n: number; resolve: () => void; reject: (error: Error) => void } | null = null
  // Two kinds of limit, kept apart so that a sheet taken late cannot clear
  // the other: one for the sheet on its way, one for the end or the cancel.
  let sheetTimer: ReturnType<typeof setTimeout> | undefined
  let stopTimer: ReturnType<typeof setTimeout> | undefined
  let markReady!: (ready: boolean) => void
  const ready = new Promise<boolean>((resolve) => (markReady = resolve))

  const bridge = openBridge(deps, (line) => {
    if (line.type === 'taken') {
      if (line['n'] === 0) {
        markReady(true)
      } else if (waiter && line['n'] === waiter.n) {
        clearTimeout(sheetTimer)
        waiter.resolve()
        waiter = null
      }
    } else if (line.type === 'done') {
      done = true
    } else if (line.type === 'error') {
      error ??= errorCode(line['code'])
    }
  })
  if (!bridge) return null

  /** Kills the job when the printer does not answer within `ms`. */
  const limit = (ms: number): ReturnType<typeof setTimeout> =>
    setTimeout(() => {
      timedOut = true
      bridge.kill()
    }, ms)

  void bridge.exited.then(() => {
    over = true
    clearTimeout(sheetTimer)
    clearTimeout(stopTimer)
    markReady(false)
    waiter?.reject(new Error(OVER))
    waiter = null
  })

  bridge.write([frame(request)])
  const startTimer = limit(queryMs)
  const isReady = await ready
  clearTimeout(startTimer)
  // It never got ready: a script that answered gives a spool that is over;
  // one that could not run or said nothing is a bridge not working.
  if (!isReady && (timedOut || error === null || error === 'restricted')) return null

  const result = (): SpoolResult => {
    if (done && !timedOut) return { ok: true }
    if (cancelled) return { ok: false, reason: 'cancelled' }
    return { ok: false, reason: error === 'no-printer' ? 'no-printer' : 'failed' }
  }
  let ended: Promise<SpoolResult> | null = null

  return {
    sheet(png, landscape) {
      if (over || ending || cancelled) return Promise.reject(new Error(OVER))
      if (waiter) return Promise.reject(new Error('A sheet is on its way already.'))
      if (!(png instanceof Uint8Array) || png.length < 1 || png.length > MAX_SHEET_BYTES) {
        return Promise.reject(new TypeError('A sheet is a PNG of 1 byte to 512 MB.'))
      }
      const n = ++sent
      return new Promise<void>((resolve, reject) => {
        waiter = { n, resolve, reject }
        sheetTimer = limit(sheetMs)
        bridge.write([frame({ type: 'sheet', landscape: landscape === true, length: png.length }), png])
      })
    },
    end() {
      if (!ended) {
        if (!over && !cancelled) {
          ending = true
          bridge.write([frame({ type: 'end' })])
          bridge.closeInput()
          stopTimer = limit(sheetMs)
        }
        ended = bridge.exited.then(result)
      }
      return ended
    },
    cancel() {
      // After the end block the job is finishing: nothing to abort.
      if (!over && !cancelled && !ending) {
        cancelled = true
        // A closed stdin before the end block aborts the job (AbortDoc).
        bridge.closeInput()
        stopTimer = setTimeout(() => bridge.kill(), cancelMs)
      }
      return bridge.exited
    }
  }
}

/**
 * Opens the printing preferences of a printer the last list gave, in
 * Windows' own window (printui). The one place a printer name is on a
 * command line: a name with a quote or a control character is refused, so
 * it cannot end printui's /n argument early. Not hidden: the window is the
 * point. True when it was started.
 */
export function openPrinterPreferences(
  name: string,
  given: { spawn?: typeof nodeSpawn; systemRoot?: string } = {}
): boolean {
  if (typeof name !== 'string' || !listedNames.has(name) || name.includes('"') || CONTROL.test(name)) return false
  try {
    const child = (given.spawn ?? nodeSpawn)(
      win32.join(windowsFolder(given.systemRoot ?? process.env['SystemRoot']), 'System32', 'rundll32.exe'),
      ['printui.dll,PrintUIEntry', '/e', '/n', name],
      // windowsHide would hide printui's window too (SW_HIDE in its startup info).
      { env: childEnv(process.env, {}), shell: false, windowsHide: false, stdio: 'ignore' }
    )
    child.on('error', () => {})
    child.unref()
    return true
  } catch {
    return false
  }
}
