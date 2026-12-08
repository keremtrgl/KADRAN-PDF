import { spawn as nodeSpawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { extname, isAbsolute, join } from 'node:path'
import { app, ipcMain, shell } from 'electron'
import { IPC, MAX_SPEECH_TEXT, type SpeechVoiceInfo } from '../shared/ipc'
import { childEnv, killTree, type ProtocolLine } from './convert/runner'
import { bridgeCommand, frame, openBridge, whenPageGone, type Bridge, type BridgeCommand } from './psBridge'

/**
 * The bridge to the Windows voices: Windows PowerShell running
 * resources/speech/speech.ps1 (WinRT Windows.Media.SpeechSynthesis, the
 * OneCore voices), hidden and without a shell. One process serves request
 * after request; it starts at the first one and ends after a minute of
 * rest. The text goes to it over its stdin only, never on its command line
 * and never to disk; the WAV comes back on its stdout and is kept in memory.
 * Every request is checked here before the process is asked. The protocol
 * is described at the top of speech.ps1.
 */

export type { SpeechVoiceInfo }

export interface SpeechBridge {
  /** The OneCore voices; null when the bridge is not working. */
  voices(): Promise<SpeechVoiceInfo[] | null>
  /** A WAV of `text` read by a voice the last `voices` listed; null when refused, cancelled or failed. */
  synthesize(text: string, voiceId: string, rate: number): Promise<Uint8Array | null>
  /** Answers every synthesis not answered yet with null; the process keeps running. */
  cancel(): void
  /** Ends the process; every request, then and later, answers null. */
  dispose(): void
}

/** How long the bridge may take, in ms. */
export interface SpeechLimits {
  /** The voice list, the start of the process included. */
  startMs: number
  /** One synthesis (the start of the process included, when it was not running). */
  speakMs: number
  /** How long a process with nothing to do keeps running. */
  idleMs: number
}

export interface SpeechDeps {
  /** How the bridge is started; null for a computer without one (E2E_SPEECH=none). */
  bridge: BridgeCommand | null
  spawn: typeof nodeSpawn
  killTree: (pid: number) => Promise<void>
  limits: SpeechLimits
}

const LIMITS: SpeechLimits = { startMs: 15_000, speakMs: 30_000, idleMs: 60_000 }
/** The largest WAV taken; as in speech.ps1. */
const MAX_WAV_BYTES = 16 * 1024 * 1024
/** The longest stdout line: a 16 MB WAV in base64 is about 22 MB. */
const MAX_LINE = 32 * 1024 * 1024
/** Requests that may wait behind the one being made. */
const MAX_WAITING = 2
const MIN_RATE = 0.5
const MAX_RATE = 2
const MAX_VOICES = 500
const MAX_FIELD = 1024
const LANG = /^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$/
/** The one page openSpeechSettings opens. */
const SPEECH_SETTINGS_URL = 'ms-settings:speech'

let script = join(__dirname, '..', '..', 'resources', 'speech', 'speech.ps1')

function depsOf(given: Partial<SpeechDeps>): SpeechDeps {
  return {
    bridge: given.bridge !== undefined ? given.bridge : bridgeCommand(script, process.env['SystemRoot'], process.env),
    spawn: given.spawn ?? nodeSpawn,
    killTree: given.killTree ?? killTree,
    limits: given.limits ?? LIMITS
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function field(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value.length <= MAX_FIELD
}

/** The voices of a `voices` line that are voices (each id once); null when it is no list. */
function voicesOf(value: unknown): SpeechVoiceInfo[] | null {
  if (!Array.isArray(value)) return null
  const found: SpeechVoiceInfo[] = []
  for (const voice of value.slice(0, MAX_VOICES)) {
    if (!isRecord(voice)) continue
    const { id, name, lang } = voice
    if (!field(id) || !field(name) || typeof lang !== 'string' || !LANG.test(lang)) continue
    if (found.some((other) => other.id === id)) continue
    found.push({ id, name, lang })
  }
  return found
}

/** The WAV of an `audio` line; null for one that is not a WAV or is larger than MAX_WAV_BYTES. */
function wavOf(value: unknown): Uint8Array | null {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_WAV_BYTES / 3) * 4) return null
  const bytes = Buffer.from(value, 'base64')
  if (bytes.length < 44 || bytes.length > MAX_WAV_BYTES) return null
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WAVE') return null
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length)
}

type Answer = SpeechVoiceInfo[] | Uint8Array | null

interface Job {
  kind: 'voices' | 'speak'
  id: number
  message: object
  settled: boolean
  resolve: (answer: Answer) => void
}

interface Session {
  bridge: Bridge
}

/** Answers a job once; later answers are dropped. */
function settle(job: Job, answer: Answer): void {
  if (job.settled) return
  job.settled = true
  job.resolve(answer)
}

/**
 * The speech bridge. One request is with the process at a time; at most
 * MAX_WAITING syntheses wait behind it. A process that does not answer in
 * time is killed, and the next request starts a new one. A restricted
 * PowerShell is not started again.
 */
export function createSpeechBridge(given: Partial<SpeechDeps> = {}): SpeechBridge {
  const deps = depsOf(given)
  const { limits } = deps
  let restricted = false
  let disposed = false
  /** The ids the last voice list gave: the only voices a synthesis may use. */
  let known: Set<string> | null = null
  let session: Session | null = null
  /** The request the process has; it stays here, even once cancelled, until the process answers it. */
  let active: Job | null = null
  let activeTimer: ReturnType<typeof setTimeout> | undefined
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  const waiting: Job[] = []
  let listing: Promise<SpeechVoiceInfo[] | null> | null = null
  let lastId = 0

  const usable = (): boolean => deps.bridge !== null && !restricted && !disposed

  function start(): Session | null {
    const command = deps.bridge
    if (!command) return null
    const own = {} as Session
    const bridge = openBridge(
      { bridge: command, spawn: deps.spawn, killTree: deps.killTree },
      (line) => {
        if (session === own) onLine(line)
      },
      MAX_LINE
    )
    if (!bridge) return null
    own.bridge = bridge
    void bridge.exited.then(() => {
      if (session !== own) return
      // It ended on its own (or was never there): what it had fails.
      session = null
      clearTimeout(activeTimer)
      clearTimeout(idleTimer)
      const job = active
      active = null
      if (job) settle(job, null)
      pump()
    })
    return own
  }

  /** Ends the process: asked to end, then killed if it has not ended in time. */
  function end(gone: Session, now: boolean): void {
    gone.bridge.write([frame({ type: 'end' })])
    gone.bridge.closeInput()
    if (now) {
      gone.bridge.kill()
      return
    }
    const killer = setTimeout(() => gone.bridge.kill(), limits.startMs)
    void gone.bridge.exited.then(() => clearTimeout(killer))
  }

  function failAll(): void {
    clearTimeout(activeTimer)
    clearTimeout(idleTimer)
    if (active) settle(active, null)
    active = null
    for (const job of waiting.splice(0)) settle(job, null)
  }

  function onLine(line: ProtocolLine): void {
    if (line.type === 'error' && line['code'] === 'restricted') {
      restricted = true
      const gone = session
      session = null
      failAll()
      if (gone) end(gone, true)
      return
    }
    const job = active
    if (!job) return
    let answer: Answer | undefined
    if (line.type === 'voices' && job.kind === 'voices') {
      answer = voicesOf(line['voices'])
      if (answer) known = new Set(answer.map((voice) => voice.id))
    } else if (line.type === 'audio' && job.kind === 'speak' && line['id'] === job.id) {
      answer = wavOf(line['wav'])
    } else if (line.type === 'error' && (line['id'] === job.id || line['id'] === null)) {
      answer = null
    }
    if (answer === undefined) return
    clearTimeout(activeTimer)
    active = null
    settle(job, answer)
    pump()
  }

  /** Hands the next request to the process, starting one when none runs; or, with none left, lets it rest. */
  function pump(): void {
    if (active) return
    const job = waiting.shift()
    if (!job) {
      clearTimeout(idleTimer)
      const resting = session
      if (resting) {
        idleTimer = setTimeout(() => {
          if (session !== resting || active || waiting.length > 0) return
          session = null
          end(resting, false)
        }, limits.idleMs)
      }
      return
    }
    if (!usable()) {
      settle(job, null)
      failAll()
      return
    }
    clearTimeout(idleTimer)
    session ??= start()
    const current = session
    if (!current) {
      settle(job, null)
      pump()
      return
    }
    active = job
    current.bridge.write([frame(job.message)])
    activeTimer = setTimeout(
      () => {
        if (active !== job || session !== current) return
        // No answer in time: the process is killed, the next request starts a new one.
        session = null
        active = null
        settle(job, null)
        current.bridge.kill()
        pump()
      },
      job.kind === 'voices' ? limits.startMs : limits.speakMs
    )
  }

  function enqueue(kind: Job['kind'], message: (id: number) => object): Promise<Answer> {
    return new Promise<Answer>((resolve) => {
      const id = ++lastId
      waiting.push({ kind, id, message: message(id), settled: false, resolve })
      pump()
    })
  }

  return {
    voices() {
      if (!usable()) return Promise.resolve(null)
      listing ??= (enqueue('voices', () => ({ type: 'voices' })) as Promise<SpeechVoiceInfo[] | null>).finally(() => {
        listing = null
      })
      return listing
    },
    synthesize(text, voiceId, rate) {
      if (!usable()) return Promise.resolve(null)
      if (typeof text !== 'string' || text.trim() === '' || text.length > MAX_SPEECH_TEXT) return Promise.resolve(null)
      if (typeof rate !== 'number' || !(rate >= MIN_RATE && rate <= MAX_RATE)) return Promise.resolve(null)
      if (typeof voiceId !== 'string' || !known?.has(voiceId)) return Promise.resolve(null)
      if (waiting.filter((job) => job.kind === 'speak').length >= MAX_WAITING) return Promise.resolve(null)
      return enqueue('speak', (id) => ({ type: 'speak', id, text, voice: voiceId, rate })) as Promise<Uint8Array | null>
    },
    cancel() {
      if (active?.kind === 'speak') settle(active, null)
      for (const job of waiting.filter((one) => one.kind === 'speak')) {
        waiting.splice(waiting.indexOf(job), 1)
        settle(job, null)
      }
    },
    dispose() {
      disposed = true
      const gone = session
      session = null
      failAll()
      if (gone) end(gone, true)
    }
  }
}

/** True for an end-to-end test run of an unpackaged build. */
function isTestRun(): boolean {
  return !app.isPackaged && Boolean(process.env['E2E_USER_DATA_DIR'])
}

/**
 * For tests only (a packaged build ignores it): E2E_SPEECH 'none' is a
 * computer without the bridge; an absolute path to a `.mjs` script that is
 * there is a bridge that runs that script, by the app itself as Node. Any
 * other value is no bridge either. Undefined without the variable: the real
 * bridge.
 */
function testBridge(): BridgeCommand | null | undefined {
  const test = app.isPackaged ? undefined : process.env['E2E_SPEECH']
  if (!test) return undefined
  if (!isAbsolute(test) || extname(test).toLowerCase() !== '.mjs' || !existsSync(test)) return null
  return { command: process.execPath, args: [test], env: childEnv(process.env, { ELECTRON_RUN_AS_NODE: '1' }) }
}

let shared: SpeechBridge | null = null

/**
 * Registers read aloud's requests, answered only for senders `isAppSender`
 * lets through (it throws for any other). When the page that asked goes (a
 * reload, a crash), its syntheses are dropped.
 */
export function registerSpeech(isAppSender: (event: Electron.IpcMainInvokeEvent) => boolean): void {
  const refuseStranger = (event: Electron.IpcMainInvokeEvent, channel: string): void => {
    if (!isAppSender(event)) throw new Error(`${channel} is only answered for the app's window.`)
  }
  // The default path fits unpackaged runs (src/main and out/main).
  if (app.isPackaged) script = join(process.resourcesPath, 'speech', 'speech.ps1')
  shared?.dispose()
  const bridge = createSpeechBridge({ bridge: testBridge() })
  shared = bridge

  ipcMain.handle(IPC.speechVoices, (event): Promise<SpeechVoiceInfo[] | null> => {
    refuseStranger(event, IPC.speechVoices)
    return bridge.voices()
  })

  ipcMain.handle(IPC.speechSynthesize, async (event, text: unknown, voiceId: unknown, rate: unknown): Promise<Uint8Array | null> => {
    refuseStranger(event, IPC.speechSynthesize)
    const stop = whenPageGone(event.sender, () => bridge.cancel())
    try {
      return await bridge.synthesize(text as string, voiceId as string, rate as number)
    } finally {
      stop()
    }
  })

  ipcMain.handle(IPC.speechCancel, (event): void => {
    refuseStranger(event, IPC.speechCancel)
    bridge.cancel()
  })

  // Takes no arguments: Windows' speech settings, where voices are added,
  // and nothing else. A test run records it instead: no window may appear.
  ipcMain.handle(IPC.openSpeechSettings, async (event): Promise<boolean> => {
    refuseStranger(event, IPC.openSpeechSettings)
    if (isTestRun()) {
      ;((globalThis as { __e2eExternal?: string[] }).__e2eExternal ??= []).push(SPEECH_SETTINGS_URL)
      return true
    }
    try {
      await shell.openExternal(SPEECH_SETTINGS_URL)
      return true
    } catch {
      return false
    }
  })
}

/** Ends the bridge's process (will-quit). */
export function disposeSpeech(): void {
  shared?.dispose()
  shared = null
}
