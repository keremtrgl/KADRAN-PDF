import { spawn as nodeSpawn, type ChildProcess } from 'node:child_process'
import { win32 } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { childEnv, protocolLine, windowsFolder, type ProtocolLine } from './convert/runner'

/**
 * What the app's Windows PowerShell bridges share (the printers,
 * printers.ts; the voices, speech.ts): how the script is started, the stdin
 * block format, and a process whose stdout is read as protocol lines.
 * Everything a bridge needs goes over its stdin; its command line is always
 * the same.
 */

/** How the bridge is started: the command, its arguments and its whole environment. */
export interface BridgeCommand {
  command: string
  args: string[]
  env: Record<string, string>
}

/**
 * Windows PowerShell from System32 running `scriptPath`, with no profile and
 * no prompts. Without PSModulePath: one inherited from PowerShell 7 (the app
 * started from its terminal) would make 5.1 load 7's modules first, and
 * ConvertTo-Json then fails. Without it, 5.1 builds its own default.
 */
export function bridgeCommand(scriptPath: string, systemRoot: string | undefined, base: NodeJS.ProcessEnv): BridgeCommand {
  const env = childEnv(base, {})
  for (const key of Object.keys(env)) if (key.toLowerCase() === 'psmodulepath') delete env[key]
  return {
    command: win32.join(windowsFolder(systemRoot), 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
    env
  }
}

/** A block of the stdin protocol: its length (4 bytes, little-endian), then UTF-8 JSON. */
export function frame(message: object): Buffer {
  const json = Buffer.from(JSON.stringify(message), 'utf8')
  const head = Buffer.alloc(4)
  head.writeUInt32LE(json.length, 0)
  return Buffer.concat([head, json])
}

/** What starting a bridge needs. */
export interface BridgeStart {
  bridge: BridgeCommand
  spawn: typeof nodeSpawn
  killTree: (pid: number) => Promise<void>
}

export interface Bridge {
  write(chunks: Uint8Array[]): void
  closeInput(): void
  /** Kills the process tree (once); never rejects. */
  kill(): void
  /** Settles once the process is gone and all its lines were handed on. */
  readonly exited: Promise<void>
}

/** After the process exits, how long its stdout may stay open. */
const CLOSE_GRACE_MS = 1000

/**
 * Starts the bridge, hidden and without a shell; null when it could not be
 * started at all. Each stdout line (UTF-8; a byte order mark at the start is
 * dropped) that is a protocol line goes to `onLine`. A line longer than
 * `maxLine` characters is dropped whole, so it cannot fill memory.
 */
export function openBridge(deps: BridgeStart, onLine: (line: ProtocolLine) => void, maxLine: number): Bridge | null {
  let child: ChildProcess
  try {
    child = deps.spawn(deps.bridge.command, deps.bridge.args, {
      env: deps.bridge.env,
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore']
    })
  } catch {
    return null
  }
  const proc = child

  let gone = false
  let settle!: () => void
  const exited = new Promise<void>((resolve) => (settle = resolve))
  let graceTimer: ReturnType<typeof setTimeout> | undefined

  const decoder = new StringDecoder('utf8')
  // The line so far, in pieces (a line of some MB comes in many chunks),
  // its length, and whether it grew too long and is being skipped.
  let pieces: string[] = []
  let length = 0
  let skipping = false
  let first = true
  const take = (raw: string): void => {
    const line = protocolLine(raw.endsWith('\r') ? raw.slice(0, -1) : raw, maxLine)
    if (line) onLine(line)
  }
  const add = (piece: string): void => {
    if (skipping || piece === '') return
    length += piece.length
    if (length > maxLine) {
      pieces = []
      skipping = true
    } else {
      pieces.push(piece)
    }
  }
  const endLine = (): void => {
    const whole = skipping ? null : pieces.join('')
    pieces = []
    length = 0
    skipping = false
    if (whole !== null) take(whole)
  }
  const feed = (text: string): void => {
    if (first && text !== '') {
      first = false
      if (text.startsWith('﻿')) text = text.slice(1)
    }
    let start = 0
    let newline: number
    while ((newline = text.indexOf('\n', start)) !== -1) {
      add(text.slice(start, newline))
      endLine()
      start = newline + 1
    }
    add(text.slice(start))
  }

  const finish = (): void => {
    if (gone) return
    gone = true
    clearTimeout(graceTimer)
    feed(decoder.end())
    if (length > 0 || skipping) endLine()
    settle()
  }

  proc.stdout?.on('data', (chunk: Buffer) => feed(decoder.write(chunk)))
  proc.stdout?.on('error', () => {})
  // The process may be gone before all was written: that is no error here.
  proc.stdin?.on('error', () => {})
  proc.on('error', () => {
    // Only a process that never started ends here; a failed kill is not its end.
    if (proc.pid === undefined) finish()
  })
  proc.once('exit', () => {
    graceTimer = setTimeout(() => {
      proc.stdout?.destroy()
      finish()
    }, CLOSE_GRACE_MS)
  })
  proc.once('close', finish)

  let killed = false
  const exitedYet = (): boolean => gone || proc.exitCode !== null || proc.signalCode !== null
  return {
    write(chunks) {
      const input = proc.stdin
      if (!input || input.destroyed || input.writableEnded) return
      for (const chunk of chunks) input.write(chunk)
    },
    closeInput() {
      const input = proc.stdin
      if (input && !input.destroyed && !input.writableEnded) input.end()
    },
    kill() {
      if (killed || exitedYet() || proc.pid === undefined) return
      killed = true
      void deps.killTree(proc.pid).then(() => {
        // taskkill could not end it: Node's own kill as a last resort.
        if (!exitedYet()) proc.kill()
      })
    },
    exited
  }
}

/**
 * Calls `fn` when the page now in `sender` goes: another one is committed in
 * its main frame (a reload too; a move within the page is none), its
 * renderer process is gone, or the window is. The app's window brings its
 * page back in the same webContents after a crash or a hang, so 'destroyed'
 * alone would miss those. Returns a function that ends the watch.
 */
export function whenPageGone(sender: Electron.WebContents, fn: () => void): () => void {
  sender.on('did-navigate', fn)
  sender.on('render-process-gone', fn)
  sender.on('destroyed', fn)
  return () => {
    sender.off('did-navigate', fn)
    sender.off('render-process-gone', fn)
    sender.off('destroyed', fn)
  }
}
