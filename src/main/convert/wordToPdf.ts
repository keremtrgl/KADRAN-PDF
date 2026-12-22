import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { lstat, mkdir, open, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, win32 } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { FileStamp, WordToPdfResult } from '../../shared/ipc'
import { exportDefaultName, MAX_FILE_BYTES, noteWritten } from '../files'
import { exportTargetRefused, looksLikePdf, nodeSafeSaveFs, writeFileSafely, type SafeSaveFs } from '../safeSave'
import { readBounded } from '../signatures'
import { onWake } from '../keepAwake'
import { newJob, type Job } from './jobs'
import { cancelRun, claimConversion, releaseConversion, stampOf, type Running } from './pdfToWord'
import { hasRemoteContent } from './remoteContent'
import { childEnv, runProcess, type ProtocolLine, type RunHandle, type RunOutcome } from './runner'

/**
 * Word to PDF with a program on the user's computer (§5.4): Microsoft Word,
 * hidden and driven by PowerShell through COM (resources/office/
 * word-to-pdf.ps1), or, without it or when it fails, LibreOffice, headless
 * and in a profile of the app's own. Neither is there: the window says so
 * politely and offers LibreOffice's download page.
 *
 * As with PDF to Word (pdfToWord.ts, whose one conversion slot it shares):
 * the dialogs come first, the file is copied into a job folder of its own
 * (so the user's file is never locked; its Mark-of-the-Web goes with the
 * copy), the program runs hidden and without a shell (runner.ts), its output
 * is used only when it is a whole PDF, and is written to the user's target
 * as an export is (safeSave.ts). Whatever else happens, nothing is written
 * there, and the job folder goes. Loading the module does nothing (§5.2).
 *
 * The programs open the file without Protected View, and turning link
 * updates off (the script's Word options, the LibreOffice profile) does not
 * keep them from asking the addresses in it: Word asked for a remote template
 * and a linked picture all the same. So a file marked as from the internet,
 * or that refers outside itself (remoteContent.ts), is converted only once
 * the user confirmed it.
 */

/** LibreOffice's official download page: the one address the app ever opens for it. */
export const LIBREOFFICE_DOWNLOAD_URL = 'https://www.libreoffice.org/download/download-libreoffice/'

/** The largest Word file that is converted. */
export const MAX_WORD_BYTES = 100 * 1024 ** 2

export type WordExt = 'docx' | 'doc' | 'rtf' | 'odt'

const WORD_EXTS: readonly WordExt[] = ['docx', 'doc', 'rtf', 'odt']

const ZIP = [0x50, 0x4b, 0x03, 0x04]
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const RTF = [0x7b, 0x5c, 0x72, 0x74, 0x66] // '{\rtf'

const startsWith = (bytes: Uint8Array, signature: number[]): boolean =>
  bytes.length >= signature.length && signature.every((byte, i) => bytes[i] === byte)

/** True when `bytes` carry the signature of a file of kind `ext`: a ZIP for docx and odt, OLE for doc, `{\rtf` for rtf. */
export function sniffWordFile(bytes: Uint8Array, ext: WordExt): boolean {
  if (ext === 'docx' || ext === 'odt') return startsWith(bytes, ZIP)
  if (ext === 'doc') return startsWith(bytes, OLE)
  return startsWith(bytes, RTF)
}

/** The first zone of a Mark-of-the-Web that is not trusted: 3 is the internet, 4 restricted sites. */
const FIRST_UNTRUSTED_ZONE = 3

/** The most of a Zone.Identifier stream that is read and carried. */
const MAX_MARK_BYTES = 64 * 1024

/** What stands for a stream that cannot be read, or is too long to carry: the safe side. */
const INTERNET_MARK = new TextEncoder().encode('[ZoneTransfer]\r\nZoneId=3\r\n')

const markPath = (path: string): string => `${path}:Zone.Identifier`

/**
 * The errors of opening a Zone.Identifier stream that mean there is no mark.
 * ENOENT: no such stream, and a volume whose file names take no ':' (FAT and
 * exFAT answer ERROR_INVALID_NAME, which Node gives as ENOENT). EINVAL and
 * ENOTSUP: a volume or a server that refuses streams.
 */
const NO_MARK: readonly unknown[] = ['ENOENT', 'EINVAL', 'ENOTSUP']

/**
 * The Mark-of-the-Web of the file at `path`: its Zone.Identifier stream as
 * it is, or null when it has none. One that is there but cannot be read (held
 * by another program, say) is taken as the internet's.
 */
async function readMark(path: string): Promise<Uint8Array | null> {
  try {
    await (await open(markPath(path), 'r')).close()
  } catch (error) {
    return NO_MARK.includes((error as NodeJS.ErrnoException | null)?.code) ? null : INTERNET_MARK
  }
  const stream = await readBounded(markPath(path), MAX_MARK_BYTES)
  return stream === null || stream === 'too-large' ? INTERNET_MARK : stream
}

/**
 * True for a mark of the internet or of restricted sites, and, the safe
 * side, for one that names no zone. The text is UTF-8, or UTF-16 with its
 * byte order mark.
 */
function fromInternet(mark: Uint8Array): boolean {
  const utf16 = mark[0] === 0xff && mark[1] === 0xfe
  const text = Buffer.from(mark.buffer, mark.byteOffset, mark.byteLength).toString(utf16 ? 'utf16le' : 'utf8')
  const match = /^\s*ZoneId\s*=\s*(\d+)\s*$/im.exec(text)
  return match === null || Number(match[1]) >= FIRST_UNTRUSTED_ZONE
}

/** A file kept for the user's confirmation: its path, which stays in the main process, and its stamp from before it was read. */
export interface HeldWordFile {
  path: string
  stamp: FileStamp
}

/** One window's held file. `take` answers it and forgets it; `keep` holds one, in place of any other. */
export interface WordFileHold {
  take(): HeldWordFile | null
  keep(file: HeldWordFile): void
}

/**
 * The settings of the app's own LibreOffice profile: Writer never updates
 * links as it loads a document (Update/Link 0), and links a document outside
 * the trusted locations makes (linked images) are blocked. Update/Link is
 * Writer's own enum, stored as it is: NEVER=0, MANUAL=1, AUTOMATIC=2
 * (LibreOffice source, sw linkenum.hxx; the labels in Writer.xcs are wrong).
 */
const LIBREOFFICE_SETTINGS = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
  '<item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item>',
  '<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="BlockUntrustedRefererLinks" oor:op="fuse"><value>true</value></prop></item>',
  '</oor:items>',
  ''
].join('\n')

/** Writes LIBREOFFICE_SETTINGS over the profile's user settings, which LibreOffice itself rewrites as it exits. */
async function pinLibreOfficeSettings(profileDir: string): Promise<void> {
  const user = join(profileDir, 'user')
  await mkdir(user, { recursive: true })
  await writeFile(join(user, 'registrymodifications.xcu'), LIBREOFFICE_SETTINGS)
}

/** What is on this computer: Word (by its COM class), and LibreOffice's soffice.exe, by its absolute path. */
export interface OfficeFound {
  word: boolean
  soffice: string | null
}

const isDrivePath = (path: string): boolean => /^[A-Za-z]:[\\/]/.test(path)

const WORD_KEY = 'HKCR\\Word.Application\\CLSID'
const LIBREOFFICE_KEYS = [
  'HKLM\\SOFTWARE\\LibreOffice\\UNO\\InstallPath',
  'HKLM\\SOFTWARE\\WOW6432Node\\LibreOffice\\UNO\\InstallPath'
]

/**
 * Looks for Word and LibreOffice. Word: its COM class is registered.
 * LibreOffice, in order: the install path of its registry key (64-bit, then
 * 32-bit) with `soffice.exe`, then `%ProgramFiles%` and `%ProgramFiles(x86)%`
 * `\LibreOffice\program\soffice.exe`. Only an absolute path on a drive to a
 * file that is there is taken.
 */
export async function detectOffice(deps: {
  regExists(key: string): Promise<boolean>
  regDefault(key: string): Promise<string | null>
  exists(path: string): boolean
  env: NodeJS.ProcessEnv
}): Promise<OfficeFound> {
  const word = await deps.regExists(WORD_KEY)
  const candidates: string[] = []
  for (const key of LIBREOFFICE_KEYS) {
    const folder = await deps.regDefault(key)
    if (folder) candidates.push(win32.join(folder, 'soffice.exe'))
  }
  for (const name of ['ProgramFiles', 'ProgramFiles(x86)']) {
    const folder = deps.env[name]
    if (folder) candidates.push(win32.join(folder, 'LibreOffice', 'program', 'soffice.exe'))
  }
  const soffice = candidates.find((path) => isDrivePath(path) && deps.exists(path)) ?? null
  return { word, soffice }
}

/** Windows' own folder: SystemRoot when it is an absolute path on a drive, else C:\Windows. */
function windowsFolder(systemRoot: string): string {
  return isDrivePath(systemRoot) ? systemRoot : 'C:\\Windows'
}

/** The longest a registry query may take, and the most of its output that is read. */
const REG_TIMEOUT_MS = 10_000
const REG_MAX_OUTPUT = 64 * 1024

/** Runs reg.exe with `args`: its exit code and stdout, or null when it could not run. Never rejects. */
function runReg(
  reg: string,
  args: string[],
  start: typeof spawn
): Promise<{ code: number | null; out: string } | null> {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>
    try {
      child = start(reg, args, {
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
        env: childEnv(process.env, {})
      })
    } catch {
      resolve(null)
      return
    }
    let out = ''
    const timer = setTimeout(() => {
      child.kill()
      resolve(null)
    }, REG_TIMEOUT_MS)
    child.stdout?.on('data', (chunk: Buffer) => {
      if (out.length < REG_MAX_OUTPUT) out += chunk.toString('utf8')
    })
    child.on('error', () => {
      clearTimeout(timer)
      resolve(null)
    })
    child.on('close', (code: number | null) => {
      clearTimeout(timer)
      resolve({ code, out })
    })
  })
}

/**
 * The registry, read through Windows' own reg.exe (`<systemRoot>\System32`,
 * never found through PATH), hidden and without a shell. `exists`: the key
 * is there. `defaultValue`: the key's default string value, or null. The
 * value's label is in the system's language ("(Default)", "(Varsayılan)"),
 * so the line is matched by its type. Never rejects.
 */
export function regTool(
  systemRoot: string,
  deps: { spawn?: typeof spawn } = {}
): { exists(key: string): Promise<boolean>; defaultValue(key: string): Promise<string | null> } {
  const reg = win32.join(windowsFolder(systemRoot), 'System32', 'reg.exe')
  const start = deps.spawn ?? spawn
  return {
    async exists(key) {
      return (await runReg(reg, ['query', key], start))?.code === 0
    },
    async defaultValue(key) {
      const result = await runReg(reg, ['query', key, '/ve'], start)
      if (result?.code !== 0) return null
      for (const line of result.out.split(/\r?\n/)) {
        const match = /^\s+\S.*?\s{4}REG_(?:EXPAND_)?SZ\s{4}(.*)$/.exec(line)
        // A key without a default value lists it all the same, with a note in brackets.
        if (match && match[1].trim() !== '' && !match[1].startsWith('(')) return match[1].trim()
      }
      return null
    }
  }
}

/** How a program that converts is started: the command, its arguments, and what is added to its environment. */
export interface OfficeCommand {
  command: string
  args: string[]
  env: Record<string, string>
}

/**
 * Windows PowerShell from System32 running the Word script, with no
 * profile, no prompts and no logo. The paths go in the environment
 * (PDFAPP_IN, PDFAPP_OUT, and PDFAPP_STOP, the file whose coming asks the
 * script to stop), never on a command line: no quoting, no code page,
 * nothing a path could run.
 */
export function wordCommand(
  script: string,
  input: string,
  output: string,
  systemRoot: string,
  stop?: string
): OfficeCommand {
  return {
    command: win32.join(windowsFolder(systemRoot), 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    args: ['-NoProfile', '-NonInteractive', '-NoLogo', '-ExecutionPolicy', 'Bypass', '-File', script],
    env: { PDFAPP_IN: input, PDFAPP_OUT: output, ...(stop === undefined ? {} : { PDFAPP_STOP: stop }) }
  }
}

/**
 * soffice converting `input` into `outDir`, headless, in the app's own
 * LibreOffice profile (`profileDir`, as a file URL, its letters encoded), so
 * the user's own LibreOffice and its settings are never touched.
 */
export function libreOfficeCommand(
  soffice: string,
  input: string,
  outDir: string,
  profileDir: string
): { command: string; args: string[] } {
  return {
    command: soffice,
    args: [
      `-env:UserInstallation=${pathToFileURL(profileDir).href}`,
      '--headless',
      '--invisible',
      '--norestore',
      '--nologo',
      '--nodefault',
      '--nolockcheck',
      '--convert-to',
      'pdf',
      '--outdir',
      outDir,
      input
    ]
  }
}

export interface WordToPdfDeps {
  office: OfficeFound
  /** The Word file dialog: the chosen path (it stays in the main process), or null. */
  pick(): Promise<string | null>
  /** The save dialog: starts on `defaultPath`, answers the chosen path or null. */
  choose(defaultPath: string): Promise<string | null>
  /** resources/office/word-to-pdf.ps1. */
  script: string
  /** `<userData>/office-profile`: LibreOffice's profile, kept from run to run. */
  profileDir: string
  systemRoot: string
  /**
   * For end-to-end tests: what runs instead of PowerShell and the script
   * (E2E_OFFICE, a Node script), with PDFAPP_IN and PDFAPP_OUT added to `env`.
   */
  wordRunner?: OfficeCommand
  /** The window's held file. Every request takes it, whatever it answers. */
  hold?: WordFileHold
  /** The user confirmed the held file: it is converted, without the open dialog. */
  confirmHeld?: boolean
  /** Called once this request holds the conversion slot, with a cancel for this run alone (see PdfToWordDeps). */
  onClaimed?(cancel: () => void): void
  fs?: SafeSaveFs
  run?: typeof runProcess
  /** The longest time the programs of one request may take in all, in ms (180 s). */
  totalMs?: number
  /** How long the Word script has, once asked to stop, before it is ended (STOP_GRACE_MS). */
  stopGraceMs?: number
  /** Gets the end of a failed program's stderr, for the developer only. */
  stderr?(tail: string): void
}

const TOTAL_MS = 180_000

/**
 * How long the Word script has, once asked to stop (a cancel, the time limit),
 * to close its own document and let Word go its careful way (word-to-pdf.ps1)
 * before PowerShell's tree is ended. Word itself is never ended from here.
 */
const STOP_GRACE_MS = 15_000

/** The end of a whole PDF: `%%EOF` in its last bytes. */
const EOF = Buffer.from('%%EOF', 'latin1')
const TAIL = 1024

/**
 * The program's output when it is a whole PDF (a header near the start,
 * `%%EOF` near the end: not one still being written) of at most
 * MAX_FILE_BYTES; null for anything else.
 */
async function readPdf(path: string): Promise<Uint8Array | null> {
  try {
    const info = await lstat(path)
    if (!info.isFile() || info.size > MAX_FILE_BYTES) return null
    const bytes = await readFile(path)
    if (!looksLikePdf(bytes) || bytes.subarray(-TAIL).indexOf(EOF) === -1) return null
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  } catch {
    return null
  }
}

/** When the programs of one request must be done; moved when the computer wakes. */
interface Deadline {
  at: number
}

/** How one program's run ended: its PDF, or why not. */
type Attempt = { pdf: Uint8Array } | { stop: 'cancelled' | 'timeout' } | { failed: true }

/**
 * Runs one program, in the time left until `deadline`, and reads its PDF at
 * `output`; nothing runs when that has passed, or after a cancel. The output
 * counts only after exit 0, a `done` line when `needsDone` (the Word script
 * says it is done; soffice says nothing), and a whole PDF.
 *
 * LibreOffice is ended with its tree on a cancel or at the deadline. The Word
 * script (`stopFile` given) is asked to stop instead: the file is created,
 * and the script, between Word's steps, closes its own document and quits
 * Word only when nothing else is open in it, or shows it and leaves it to
 * the user (Windows may have handed it a document the user opened). Only
 * when it has not ended STOP_GRACE_MS later (stuck in a call to Word) is
 * PowerShell's tree ended. Word, which DCOM started outside that tree, is
 * never ended from here, not even by the PID the script reports: whether it
 * holds a document of the user's cannot be told from outside, and a hidden
 * Word left behind is better than lost work.
 */
async function attempt(
  command: OfficeCommand,
  output: string,
  needsDone: boolean,
  job: Job,
  deps: WordToPdfDeps,
  running: Running,
  deadline: Deadline,
  stopFile?: string
): Promise<Attempt> {
  if (running.cancelled) return { stop: 'cancelled' }
  // Never 0 for the runner, where it means no limit.
  const left = deadline.at - Date.now()
  if (left <= 0) return { stop: 'timeout' }
  const grace = deps.stopGraceMs ?? STOP_GRACE_MS
  const seen = { done: false }
  const onLine = (line: ProtocolLine): void => {
    if (line.type === 'done') seen.done = true
  }
  const handle = (deps.run ?? runProcess)(
    {
      command: command.command,
      args: command.args,
      env: childEnv(process.env, command.env),
      cwd: job.dir,
      idleMs: 0,
      // The script's own limit comes first (below); the runner's is the backstop.
      totalMs: stopFile === undefined ? left : left + grace
    },
    onLine
  )
  /** Why the script was asked to stop, once it was. */
  let stopping: 'cancelled' | 'timeout' | null = null
  let graceTimer: ReturnType<typeof setTimeout> | undefined
  const askToStop = (why: 'cancelled' | 'timeout'): void => {
    if (stopping !== null || stopFile === undefined) return
    stopping = why
    try {
      writeFileSync(stopFile, '')
    } catch {
      // It cannot be asked: its tree is ended now, Word left as it is.
      handle.cancel()
      return
    }
    graceTimer = setTimeout(() => handle.cancel(), grace)
  }
  let limitTimer = stopFile === undefined ? undefined : setTimeout(() => askToStop('timeout'), left)
  // The computer woke (the deadline started over, see convert): so does the script's own limit.
  const offWake = onWake(() => {
    if (limitTimer === undefined || stopping !== null) return
    clearTimeout(limitTimer)
    limitTimer = setTimeout(() => askToStop('timeout'), Math.max(1, deadline.at - Date.now()))
  })
  const current: RunHandle =
    stopFile === undefined
      ? handle
      : {
          get pid() {
            return handle.pid
          },
          done: handle.done,
          cancel: () => askToStop('cancelled'),
          alsoKill: (pid) => handle.alsoKill(pid)
        }
  running.handle = current
  // A cancel while the program was being started found no process to stop.
  if (running.cancelled) current.cancel()
  const outcome: RunOutcome = await handle.done
  offWake()
  clearTimeout(limitTimer)
  clearTimeout(graceTimer)
  running.handle = null
  if (running.cancelled || stopping === 'cancelled') return { stop: 'cancelled' }
  // Before the outcome: a script stuck past the time limit is ended with `cancel` too.
  if (stopping === 'timeout' || outcome.kind === 'timeout') return { stop: 'timeout' }
  if (outcome.kind === 'cancelled') return { stop: 'cancelled' }
  if (outcome.kind === 'spawn-failed') return { failed: true }
  if (outcome.code !== 0 || (needsDone && !seen.done)) {
    deps.stderr?.(outcome.stderrTail)
    return { failed: true }
  }
  const pdf = await readPdf(output)
  return pdf ? { pdf } : { failed: true }
}

/**
 * The `wordToPdf` request from the renderer, which never passes a path: the
 * file comes from the open dialog and stays here. In order:
 *
 * 1. The window's held file is taken, whatever comes next. 'busy' while another conversion runs (PDF to Word too); 'no-converter'
 *    when neither Word nor LibreOffice is there. No dialog opens for either.
 * 2. The open dialog (`pick`); cancelled: 'cancelled'. A file that is not
 *    .docx, .doc, .rtf or .odt (any case), or whose signature does not fit
 *    its kind, is 'unsupported'; over MAX_WORD_BYTES 'too-large'; one that
 *    cannot be read 'unreadable'. One marked as from the internet is held
 *    for the window and answered 'from-internet'; one that is not, but
 *    refers outside itself (or cannot be read to tell), 'remote-content'.
 *    With `confirmHeld` no dialog opens and the held file is converted,
 *    whatever it was held for: 'cancelled' without one, 'changed-on-disk'
 *    when it is not as it was when it was held.
 * 3. The save dialog (`choose`) on `<name>.pdf` in the Word file's folder.
 *    Cancelled: 'cancelled'. A path that does not end in `.pdf`, or is
 *    refused as a target (a document the program opened, or another name
 *    for one): 'not-allowed'.
 * 4. A job folder gets `input.<ext>`, a copy of the bytes read, with the
 *    file's Mark-of-the-Web. Word runs first (the script, hidden, macros
 *    off, read-only); when it fails in any other way than a cancel or a
 *    timeout, LibreOffice runs, when it is there, in the time Word left. A
 *    cancel or a timeout ends LibreOffice's tree; the Word script is asked
 *    to stop and lets Word go itself (see attempt). Word is never ended here.
 * 5. A whole PDF of at most MAX_FILE_BYTES is written to the target, safely
 *    and only when the target is still not refused and still as it was
 *    when the user chose it ('changed-on-disk' otherwise), and noted as this
 *    run's (`noteWritten`), so the page can open it.
 * 6. The job folder is removed however it ends.
 *
 * Never rejects; no answer carries a path other than the target, or
 * anything of a program's output.
 */
export async function wordToPdf(deps: WordToPdfDeps): Promise<WordToPdfResult> {
  const held = deps.hold?.take() ?? null
  const running = claimConversion()
  if (!running) return { ok: false, reason: 'busy' }
  try {
    deps.onClaimed?.(() => cancelRun(running))
    if (!deps.office.word && deps.office.soffice === null) return { ok: false, reason: 'no-converter' }
    if (running.cancelled) return { ok: false, reason: 'cancelled' }
    return await convert(deps, running, held)
  } catch {
    // Nothing of the error: it may carry a path.
    return { ok: false, reason: 'failed' }
  } finally {
    releaseConversion(running)
  }
}

type Failure = Extract<WordToPdfResult, { ok: false }>

/** A Word file to convert, as read: its Mark-of-the-Web too (null for none). */
interface Source {
  path: string
  ext: WordExt
  bytes: Uint8Array
  mark: Uint8Array | null
}

/** Reads the Word file at `path`, checked by its extension, size and signature. */
async function readSource(path: string): Promise<Source | Failure> {
  const ext = extname(path).slice(1).toLowerCase() as WordExt
  if (!WORD_EXTS.includes(ext)) return { ok: false, reason: 'unsupported' }
  const bytes = await readBounded(path, MAX_WORD_BYTES)
  if (bytes === 'too-large') return { ok: false, reason: 'too-large' }
  if (bytes === null) return { ok: false, reason: 'unreadable' }
  if (!sniffWordFile(bytes, ext)) return { ok: false, reason: 'unsupported' }
  return { path, ext, bytes, mark: await readMark(path) }
}

/** The held file, read, when it is still as it was when it was held. */
async function heldSource(held: HeldWordFile | null, fs: SafeSaveFs): Promise<Source | Failure> {
  if (held === null) return { ok: false, reason: 'cancelled' }
  const unchanged = async (): Promise<boolean> => {
    const now = await stampOf(held.path, fs)
    if (now === null || now === 'failed') return false
    return now.size === held.stamp.size && now.mtimeMs === held.stamp.mtimeMs && now.ino === held.stamp.ino
  }
  if (!(await unchanged())) return { ok: false, reason: 'changed-on-disk' }
  const source = await readSource(held.path)
  // Nor while it was read.
  return (await unchanged()) ? source : { ok: false, reason: 'changed-on-disk' }
}

/**
 * The file the open dialog picks, read; one to be asked about first is held
 * for the window instead. What was read is looked at, and is what the copy
 * for the converter is made of. One question is enough for a file that is
 * both marked and refers outside.
 */
async function pickedSource(deps: WordToPdfDeps, running: Running, fs: SafeSaveFs): Promise<Source | Failure> {
  const path = await deps.pick()
  if (path === null || running.cancelled) return { ok: false, reason: 'cancelled' }
  // Before it is read: one changed meanwhile is not the one held.
  const stamp = await stampOf(path, fs)
  const source = await readSource(path)
  if (!('bytes' in source)) return source
  const marked = source.mark !== null && fromInternet(source.mark)
  if (!marked && !(await hasRemoteContent(source.bytes, { stopped: () => running.cancelled }))) return source
  if (running.cancelled) return { ok: false, reason: 'cancelled' }
  if (stamp === null || stamp === 'failed') return { ok: false, reason: 'unreadable' }
  deps.hold?.keep({ path, stamp })
  return { ok: false, reason: marked ? 'from-internet' : 'remote-content' }
}

async function convert(deps: WordToPdfDeps, running: Running, held: HeldWordFile | null): Promise<WordToPdfResult> {
  const fs = deps.fs ?? nodeSafeSaveFs
  const read = deps.confirmHeld === true ? await heldSource(held, fs) : await pickedSource(deps, running, fs)
  if (!('bytes' in read)) return read
  const { path: source, ext, bytes, mark } = read
  if (running.cancelled) return { ok: false, reason: 'cancelled' }

  const name = exportDefaultName('pdf', basename(source, extname(source)))
  const target = await deps.choose(join(dirname(source), name))
  if (target === null || running.cancelled) return { ok: false, reason: 'cancelled' }
  if (!target.toLowerCase().endsWith('.pdf') || (await exportTargetRefused(target, fs))) {
    return { ok: false, reason: 'not-allowed' }
  }
  // What the user accepted: the target as it is now (null when there is none).
  const accepted = await stampOf(target, fs)
  if (accepted === 'failed') return { ok: false, reason: 'failed' }
  if (running.cancelled) return { ok: false, reason: 'cancelled' }

  const job = await newJob()
  let offWake = (): void => {}
  try {
    const input = job.file(`input.${ext}`)
    await writeFile(input, bytes, { flag: 'wx' })
    // What Word blocks in the user's file, it blocks in the copy.
    if (mark !== null) await writeFile(markPath(input), mark, { flag: 'wx' })
    if (running.cancelled) return { ok: false, reason: 'cancelled' }

    // Sleep does not count: when the computer wakes, the time starts over
    // (the runner's limits too, see index.ts and keepAwake.ts).
    const total = deps.totalMs ?? TOTAL_MS
    const deadline: Deadline = { at: Date.now() + total }
    offWake = onWake(() => {
      deadline.at = Date.now() + total
    })

    let pdf: Uint8Array | null = null
    let via: 'word' | 'libreoffice' = 'word'
    if (deps.office.word) {
      const output = job.file('out.pdf')
      const stop = job.file('stop')
      const command = deps.wordRunner
        ? { ...deps.wordRunner, env: { ...deps.wordRunner.env, PDFAPP_IN: input, PDFAPP_OUT: output, PDFAPP_STOP: stop } }
        : wordCommand(deps.script, input, output, deps.systemRoot, stop)
      const result = await attempt(command, output, true, job, deps, running, deadline, stop)
      if ('stop' in result) return { ok: false, reason: result.stop }
      if ('pdf' in result) pdf = result.pdf
    }
    if (pdf === null && deps.office.soffice !== null) {
      via = 'libreoffice'
      const outDir = job.file('lo')
      await mkdir(outDir)
      await pinLibreOfficeSettings(deps.profileDir)
      const command = { ...libreOfficeCommand(deps.office.soffice, input, outDir, deps.profileDir), env: {} }
      const result = await attempt(command, join(outDir, `input.pdf`), false, job, deps, running, deadline)
      if ('stop' in result) return { ok: false, reason: result.stop }
      if ('pdf' in result) pdf = result.pdf
    }
    if (pdf === null) return { ok: false, reason: 'failed' }

    // The dialog was a while ago: the target is looked at again, and a cancel heard.
    if (running.cancelled) return { ok: false, reason: 'cancelled' }
    if (await exportTargetRefused(target, fs)) return { ok: false, reason: 'not-allowed' }
    // A file that came to be at the target meanwhile is another program's.
    if (accepted === null && (await stampOf(target, fs)) !== null) return { ok: false, reason: 'changed-on-disk' }
    // One the user accepted is replaced only as it was then ('changed-on-disk' otherwise).
    const written = await writeFileSafely(target, pdf, { expected: accepted, overwriteChanged: false, fs })
    if (!written.ok) return { ok: false, reason: written.code }
    noteWritten(target, written.stamp.ino)
    return { ok: true, path: target, via }
  } finally {
    offWake()
    await job.remove()
  }
}
