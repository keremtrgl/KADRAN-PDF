import { lstat, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, isAbsolute, join } from 'node:path'
import { MAX_EXPORT_BYTES, type ConvertProgress, type FileStamp, type PdfToWordResult } from '../../shared/ipc'
import { exportDefaultName, isAllowed, isLocalDrivePath, MAX_FILE_BYTES, noteExported, toStamp } from '../files'
import { exportTargetRefused, looksLikePdf, nodeSafeSaveFs, writeFileSafely, type SafeSaveFs } from '../safeSave'
import { newJob } from './jobs'
import { childEnv, runProcess, type ProtocolLine, type RunHandle } from './runner'
import { holdAwake } from '../keepAwake'

/**
 * PDF to Word with the helper that comes with the app (scripts/converter,
 * packaged with PyInstaller). The helper runs in a process of its own, in a
 * job folder of its own (jobs.ts), hidden and without a shell (runner.ts).
 * The save dialog opens before anything runs; the helper's output is used
 * only when it exited with 0 after a `done` line and is a Word file, and is
 * then written to the user's target as an export is (safeSave.ts). Whatever
 * else happens, nothing is written there, and the job folder goes.
 *
 * One conversion runs at a time (with Word to PDF too: `conversionBusy`).
 * Loading the module does nothing (§5.2).
 */

/** How the helper is started: `args` come before `--in <pdf> --out <docx>`; `env` is added to the child's. */
export interface ConverterCommand {
  command: string
  args: string[]
  env: Record<string, string>
}

/**
 * Where the helper is. A packaged build has it in its resources
 * (`converter/converter.exe`) and nowhere else. Unpackaged, in order:
 * E2E_CONVERTER (an absolute path: a `.mjs`/`.js` script run by the app
 * itself as Node, a `.py` run by the build venv's Python, an `.exe` as it
 * is), the built helper (`build/converter-dist/converter/converter.exe`),
 * the build venv's Python with `scripts/converter/main.py`. Null when none is
 * there.
 */
export function resolveConverter(o: {
  packaged: boolean
  resourcesPath: string
  appPath: string
  execPath: string
  env: NodeJS.ProcessEnv
  exists(path: string): boolean
}): ConverterCommand | null {
  if (o.packaged) {
    const exe = join(o.resourcesPath, 'converter', 'converter.exe')
    return o.exists(exe) ? { command: exe, args: [], env: {} } : null
  }
  const venvPython = join(o.appPath, 'build', 'converter-venv', 'Scripts', 'python.exe')
  const testHelper = o.env['E2E_CONVERTER']
  if (testHelper) {
    if (!isAbsolute(testHelper) || !o.exists(testHelper)) return null
    const ext = extname(testHelper).toLowerCase()
    if (ext === '.mjs' || ext === '.js') {
      return { command: o.execPath, args: [testHelper], env: { ELECTRON_RUN_AS_NODE: '1' } }
    }
    if (ext === '.py') return o.exists(venvPython) ? { command: venvPython, args: ['-I', testHelper], env: {} } : null
    if (ext === '.exe') return { command: testHelper, args: [], env: {} }
    return null
  }
  const built = join(o.appPath, 'build', 'converter-dist', 'converter', 'converter.exe')
  if (o.exists(built)) return { command: built, args: [], env: {} }
  const main = join(o.appPath, 'scripts', 'converter', 'main.py')
  if (o.exists(venvPython) && o.exists(main)) return { command: venvPython, args: ['-I', main], env: {} }
  return null
}

export interface PdfToWordDeps {
  /** The helper (see resolveConverter); null when there is none. */
  converter: ConverterCommand | null
  /** The save dialog: starts on `defaultPath`, answers the chosen path or null. */
  choose(defaultPath: string): Promise<string | null>
  progress(p: ConvertProgress): void
  /**
   * Called once this request holds the conversion slot (never for a request
   * answered before that, 'busy' among them), with a cancel for this run
   * alone: called later, when the run is over, it does nothing.
   */
  onClaimed?(cancel: () => void): void
  fs?: SafeSaveFs
  run?: typeof runProcess
  /** The longest time a run may take, in ms (30 min). */
  totalMs?: number
  /**
   * Gets the end of the helper's stderr when a run fails, for the developer
   * (unpackaged runs log it to the console). Never for the user.
   */
  stderr?(tail: string): void
}

/**
 * The only limit of a run, besides the user's Stop. How long the helper is
 * silent is no sign of a hang: pdf2docx reports nothing until it has analysed
 * every page, which takes many minutes for pages with many ruled lines.
 */
const TOTAL_MS = 30 * 60_000

/** The running conversion: whether it was cancelled, and its process once it runs. */
export interface Running {
  cancelled: boolean
  handle: RunHandle | null
  /** Lets the computer sleep again (keepAwake.ts); called as the slot is given back. */
  letSleep?: () => void
}

let current: Running | null = null

/** True while a conversion runs, from its dialog to its last file. */
export function conversionBusy(): boolean {
  return current !== null
}

/**
 * Takes the one conversion slot (PDF to Word and Word to PDF share it):
 * the new run, or null while another one has it. Taken before any dialog,
 * so a second request never opens a second one.
 */
export function claimConversion(): Running | null {
  if (current) return null
  // The computer stays awake while the slot is held (keepAwake.ts).
  current = { cancelled: false, handle: null, letSleep: holdAwake() }
  return current
}

/** Gives the slot back once `running` is over. */
export function releaseConversion(running: Running): void {
  if (current !== running) return
  current = null
  running.letSleep?.()
}

/** Cancels the running conversion, if any: its process tree is killed and nothing is written. */
export function cancelConversion(): void {
  if (current) cancelRun(current)
}

/** Cancels `running` only while it is the running conversion: a run that is over is never mistaken for the next. */
export function cancelRun(running: Running): void {
  if (current !== running) return
  running.cancelled = true
  running.handle?.cancel()
}

/** PDF white-space (ISO 32000 7.2.3). */
const isWhite = (byte: number | undefined): boolean =>
  byte === 0x20 || byte === 0x0a || byte === 0x0d || byte === 0x09 || byte === 0x0c || byte === 0x00
/** PDF delimiters: ( ) < > [ ] { } / %. */
const isDelimiter = (byte: number | undefined): boolean =>
  byte !== undefined && '()<>[]{}/%'.includes(String.fromCharCode(byte))
const isDigit = (byte: number | undefined): boolean => byte !== undefined && byte >= 0x30 && byte <= 0x39

/** The end of the digits from `at` on, or -1 when there are none. */
function digitsEnd(bytes: Uint8Array, at: number): number {
  let i = at
  while (isDigit(bytes[i])) i++
  return i > at ? i : -1
}

const ENCRYPT = Buffer.from('/Encrypt', 'latin1')

/**
 * Defence in depth (the window refuses an encrypted document first, the
 * helper refuses one too): a byte scan, not a parse. True when the bytes
 * hold the name `/Encrypt`, ended by white-space or a delimiter, followed
 * (after white-space) by `<<` or by an indirect reference `n g R`, as the
 * trailer (or a cross-reference stream's dictionary, never compressed) of an
 * encrypted file has it. `/EncryptMetadata` and a bare `(/Encrypt)` do not
 * match; the same text inside a string or an uncompressed stream
 * (`(/Encrypt 1 0 R)`) does, and is refused, the safe side. Known holes: the
 * name written with `#` escapes (`/Encr#79pt`) and a `%` comment between the
 * key and its value are not matched.
 */
function hasEncryptEntry(bytes: Uint8Array): boolean {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let at = buffer.indexOf(ENCRYPT); at !== -1; at = buffer.indexOf(ENCRYPT, at + 1)) {
    let i = at + ENCRYPT.length
    if (!isWhite(buffer[i]) && !isDelimiter(buffer[i])) continue
    while (isWhite(buffer[i])) i++
    if (buffer[i] === 0x3c && buffer[i + 1] === 0x3c) return true
    // An indirect reference: object number, generation, R.
    const number = digitsEnd(buffer, i)
    if (number === -1 || !isWhite(buffer[number])) continue
    i = number
    while (isWhite(buffer[i])) i++
    const generation = digitsEnd(buffer, i)
    if (generation === -1) continue
    i = generation
    while (isWhite(buffer[i])) i++
    if (buffer[i] === 0x52 /* R */) return true
  }
  return false
}

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

/** A done line's skipped pages: the positive whole numbers in it, once each, in order; [] for anything else. */
function skippedPages(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  const pages = value.filter((n): n is number => isCount(n) && n > 0)
  return [...new Set(pages)].sort((a, b) => a - b)
}

/** The stamp of the file at `path`; null when there is none, 'failed' when it cannot be looked at. */
export async function stampOf(path: string, fs: SafeSaveFs): Promise<FileStamp | null | 'failed'> {
  try {
    return toStamp(await fs.stat(path))
  } catch (error) {
    return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT' ? null : 'failed'
  }
}

/** The signature of a ZIP file, which a .docx is. */
const ZIP = [0x50, 0x4b, 0x03, 0x04]

/** The helper's output when it is a Word file of at most MAX_EXPORT_BYTES; null for anything else. */
async function readOutput(path: string): Promise<Uint8Array | null> {
  try {
    const info = await lstat(path)
    if (!info.isFile() || info.size > MAX_EXPORT_BYTES) return null
    const bytes = new Uint8Array(await readFile(path))
    return ZIP.every((byte, i) => bytes[i] === byte) ? bytes : null
  } catch {
    return null
  }
}

/**
 * The `pdfToWord` request from the renderer, which is untrusted. In order:
 *
 * 1. The request is checked: bytes of a PDF of at most MAX_FILE_BYTES, a
 *    string name ('failed'). An encrypted PDF is refused ('encrypted'): its
 *    bytes never reach another process.
 * 2. 'busy' while another conversion runs; 'no-helper' without a helper.
 * 3. The save dialog opens (`choose`) on the suggested name, in the folder
 *    of `docPath` when that is a document the page may read. Cancelled:
 *    'cancelled'. A path that does not end in `.docx` or is refused as a
 *    target (a document the program opened, or another name for one):
 *    'not-allowed'.
 * 4. A job folder gets `in.pdf`, and the helper runs there with
 *    `--in <in.pdf> --out <out.docx>`; its progress goes to `progress`.
 *    Cancelled, or longer than `totalMs` in all: its process tree is killed
 *    ('cancelled', 'timeout'). It may be silent as long as it likes.
 * 5. Only after exit 0 and a `done` line, and when `out.docx` is a Word
 *    file (a ZIP) of at most MAX_EXPORT_BYTES, is it written to the target,
 *    safely (temp file, rename) and only when the target is still not
 *    refused and still as it was when the user chose it: a file that came
 *    to be there, or the accepted one changed, is never written over
 *    ('changed-on-disk'). It is noted as this run's export. Exit 2 is 'encrypted'; any
 *    other end is 'failed'. The pages the helper skipped come with the result.
 * 6. The job folder is removed however it ends.
 *
 * Never rejects; no answer carries a path other than the target, or
 * anything of the helper's output.
 */
export async function pdfToWord(
  bytes: unknown,
  suggestedName: unknown,
  docPath: unknown,
  deps: PdfToWordDeps
): Promise<PdfToWordResult> {
  if (!(bytes instanceof Uint8Array) || bytes.length > MAX_FILE_BYTES || !looksLikePdf(bytes)) {
    return { ok: false, reason: 'failed' }
  }
  if (typeof suggestedName !== 'string' || (docPath !== undefined && typeof docPath !== 'string')) {
    return { ok: false, reason: 'failed' }
  }
  if (hasEncryptEntry(bytes)) return { ok: false, reason: 'encrypted' }
  if (conversionBusy()) return { ok: false, reason: 'busy' }
  const converter = deps.converter
  if (!converter) return { ok: false, reason: 'no-helper' }
  // Taken before the dialog, so a second request never opens a second one.
  const running = claimConversion()
  if (!running) return { ok: false, reason: 'busy' }
  try {
    deps.onClaimed?.(() => cancelRun(running))
    return await convert(bytes, suggestedName, docPath ?? '', converter, deps, running)
  } catch {
    // Nothing of the error: it may carry a path.
    return { ok: false, reason: 'failed' }
  } finally {
    releaseConversion(running)
  }
}

async function convert(
  bytes: Uint8Array,
  suggestedName: string,
  docPath: string,
  converter: ConverterCommand,
  deps: PdfToWordDeps,
  running: Running
): Promise<PdfToWordResult> {
  const fs = deps.fs ?? nodeSafeSaveFs
  const name = exportDefaultName('docx', suggestedName)
  // Checked before any file system call: the folder is only one the page may read from.
  const inFolder = isLocalDrivePath(docPath) && isAllowed(docPath)
  const target = await deps.choose(inFolder ? join(dirname(docPath), name) : name)
  if (target === null || running.cancelled) return { ok: false, reason: 'cancelled' }
  if (!target.toLowerCase().endsWith('.docx') || (await exportTargetRefused(target, fs))) {
    return { ok: false, reason: 'not-allowed' }
  }
  // What the user accepted: the target as it is now (null when there is none).
  // A run takes a while; a file that is not this one by then is never written over.
  const accepted = await stampOf(target, fs)
  if (accepted === 'failed') return { ok: false, reason: 'failed' }
  if (running.cancelled) return { ok: false, reason: 'cancelled' }

  const job = await newJob()
  try {
    const input = job.file('in.pdf')
    const output = job.file('out.docx')
    await writeFile(input, bytes, { flag: 'wx' })
    if (running.cancelled) return { ok: false, reason: 'cancelled' }

    // The pages the helper skipped, once its done line came.
    const seen: { skipped: number[] | null } = { skipped: null }
    const onLine = (line: ProtocolLine): void => {
      if (line.type === 'progress') {
        const { done, total } = line
        if (isCount(done) && isCount(total) && total > 0 && done <= total) deps.progress({ done, total })
      } else if (line.type === 'done') {
        seen.skipped = skippedPages(line['skipped'])
      }
    }
    const handle = (deps.run ?? runProcess)(
      {
        command: converter.command,
        args: [...converter.args, '--in', input, '--out', output],
        env: childEnv(process.env, converter.env),
        cwd: job.dir,
        idleMs: 0,
        totalMs: deps.totalMs ?? TOTAL_MS
      },
      onLine
    )
    running.handle = handle
    const outcome = await handle.done
    running.handle = null

    if (outcome.kind === 'cancelled' || running.cancelled) return { ok: false, reason: 'cancelled' }
    if (outcome.kind === 'timeout') return { ok: false, reason: 'timeout' }
    if (outcome.kind === 'spawn-failed') return { ok: false, reason: 'failed' }
    const pages = seen.skipped
    if (outcome.code !== 0 || pages === null) {
      deps.stderr?.(outcome.stderrTail)
      return { ok: false, reason: outcome.code === 2 ? 'encrypted' : 'failed' }
    }
    const docx = await readOutput(output)
    if (!docx) return { ok: false, reason: 'failed' }
    // The dialog was a while ago: the target is looked at again, and a cancel heard.
    if (running.cancelled) return { ok: false, reason: 'cancelled' }
    if (await exportTargetRefused(target, fs)) return { ok: false, reason: 'not-allowed' }
    // A file that came to be at the target meanwhile is another program's.
    if (accepted === null && (await stampOf(target, fs)) !== null) return { ok: false, reason: 'changed-on-disk' }
    // One the user accepted is replaced only as it was then ('changed-on-disk' otherwise).
    const written = await writeFileSafely(target, docx, {
      expected: accepted,
      overwriteChanged: false,
      requirePdf: false,
      fs
    })
    if (!written.ok) return { ok: false, reason: written.code }
    noteExported(target, written.stamp.ino)
    return { ok: true, path: target, skipped: pages }
  } finally {
    await job.remove()
  }
}
