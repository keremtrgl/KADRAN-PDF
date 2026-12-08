// An installed copy that was moved to another folder registers itself again
// from where it is now, so double-clicking a PDF opens it once more. Only a
// copy the installer made (install.json beside the exe) and only when the
// exe the registration names is gone: a second copy beside a live install,
// a test run or an unpacked build never takes the registration over. The
// registry is read with Windows' own reg.exe (export) and written as the
// "Make default" button does (registerWithWindows: HKCU only, never HKLM).
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { win32 } from 'node:path'
import { PROG_ID } from './defaultApp'
import { childEnv, windowsFolder } from './convert/runner'

const OPEN_COMMAND = `Software\\Classes\\${PROG_ID}\\shell\\open\\command`

/** The ProgID's open command: for this user, then for the whole machine. */
export const OPEN_COMMAND_KEYS: readonly [user: string, machine: string] = [
  `HKCU\\${OPEN_COMMAND}`,
  `HKLM\\${OPEN_COMMAND}`
]

/** The longest one reg.exe export may take. */
const EXPORT_TIMEOUT_MS = 10_000

/** The default value of the key a .reg text holds, as a string: `@="…"`, escapes undone. */
function defaultValue(text: string): string | null {
  for (const line of text.split(/\r?\n/)) {
    const match = /^@="(.*)"$/.exec(line)
    if (match) return match[1].replace(/\\(.)/g, '$1')
  }
  return null
}

/**
 * The exe of the open command in a .reg text (read from reg.exe's UTF-16):
 * `@="\"C:\\…\\pdf-viewer.exe\" \"%1\""` gives `C:\…\pdf-viewer.exe`. Null
 * when the key has no string default value or it names no absolute path.
 */
export function exeFromRegExport(text: string): string | null {
  const command = defaultValue(text)?.trim()
  if (!command) return null
  const exe = command.startsWith('"') ? command.slice(1, command.indexOf('"', 1)) : command.split(' ')[0]
  return /^(?:[A-Za-z]:\\|\\\\)/.test(exe) && win32.isAbsolute(exe) ? exe : null
}

/** Two spellings of one Windows path: normalized, compared without case (no locale rules). */
export function samePath(a: string, b: string): boolean {
  return win32.normalize(a).toUpperCase() === win32.normalize(b).toUpperCase()
}

/**
 * - `not-installed`: no install.json beside the exe; nothing was read.
 * - `not-registered`: the ProgID's open command is in neither hive.
 * - `unchanged`: it names this exe, or another one that is still there.
 * - `re-registered` / `failed`: it named an exe that is gone; this one was registered, or could not be.
 */
export type ReRegisterResult = 'not-installed' | 'not-registered' | 'unchanged' | 're-registered' | 'failed'

export interface ReRegisterDeps {
  /** This process' exe. */
  exePath: string
  /** The installer made this copy: install.json of this product lies beside the exe (readInstallInfo). */
  installed: boolean
  /** The key as .reg text; null when it is not there. */
  exportKey(key: string): Promise<string | null>
  exists(path: string): boolean
  /** registerWithWindows for this exe: writes under HKCU only. */
  register(): Promise<boolean>
}

/**
 * Registers this exe again when the registration names an exe that no
 * longer exists (the folder was moved). HKCU is read first; when it holds
 * no registration HKLM is, and a stale one there is fixed for this user
 * (HKLM is never written). Never rejects.
 */
export async function reRegisterIfMoved(deps: ReRegisterDeps): Promise<ReRegisterResult> {
  if (!deps.installed) return 'not-installed'
  try {
    let text: string | null = null
    for (const key of OPEN_COMMAND_KEYS) {
      text = await deps.exportKey(key)
      if (text !== null) break
    }
    if (text === null) return 'not-registered'
    const registered = exeFromRegExport(text)
    if (registered !== null && (samePath(registered, deps.exePath) || deps.exists(registered))) return 'unchanged'
    return (await deps.register()) ? 're-registered' : 'failed'
  } catch {
    return 'failed'
  }
}

/**
 * `reg.exe export <key> <file> /y`, through `<systemRoot>\System32\reg.exe`
 * (never found through PATH), hidden and without a shell, into a file of its
 * own in `tempDir`; returns the file's text (reg.exe writes UTF-16) and
 * removes the file. Null when the key is not there, reg.exe failed or took
 * longer than `timeoutMs`. Never rejects. Reads only.
 */
export function exportKeyWithReg(
  key: string,
  deps: { spawn?: typeof spawn; systemRoot?: string; tempDir?: string; timeoutMs?: number } = {}
): Promise<string | null> {
  const reg = win32.join(windowsFolder(deps.systemRoot ?? process.env['SystemRoot']), 'System32', 'reg.exe')
  const file = win32.join(deps.tempDir ?? tmpdir(), `kadran-reg-${process.pid}-${randomBytes(6).toString('hex')}.reg`)
  return new Promise((resolve) => {
    let settled = false
    const finish = (text: string | null): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        unlinkSync(file)
      } catch {
        // Never written (no key, reg.exe failed), or left for the system's temp cleanup.
      }
      resolve(text)
    }
    let child: ReturnType<typeof spawn> | undefined
    const timer = setTimeout(() => {
      child?.kill()
      finish(null)
    }, deps.timeoutMs ?? EXPORT_TIMEOUT_MS)
    try {
      child = (deps.spawn ?? spawn)(reg, ['export', key, file, '/y'], {
        shell: false,
        windowsHide: true,
        stdio: 'ignore',
        env: childEnv(process.env, {})
      })
    } catch {
      finish(null)
      return
    }
    child.on('error', () => finish(null))
    child.on('close', (code: number | null) => {
      if (code !== 0) {
        finish(null)
        return
      }
      let text: string | null
      try {
        text = readFileSync(file).toString('utf16le').replace(/^\uFEFF/, '')
      } catch {
        text = null
      }
      finish(text)
    })
  })
}
