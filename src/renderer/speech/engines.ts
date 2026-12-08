// The two ways read aloud speaks: the Windows OneCore voices through the
// speech bridge in main (a WAV in memory, played with Web Audio, because the
// page's CSP allows no blob: media), and Chromium's speechSynthesis with
// its local voices when the bridge has no voice to give.
import type { Api } from '../../shared/ipc'
import type { DocInfo } from '../engine/types'
import type { SpeechVoice, WebVoiceInfo } from './voices'

/** Plays a WAV; `play` settles when the sound has ended, or rejects with an AbortError on `signal`. */
export interface AudioOut {
  play(wav: Uint8Array, signal: AbortSignal): Promise<void>
  pause(): void
  resume(): void
}

export interface SpeechEngine {
  /** Speaks `text`; settles when it has been spoken, rejects with an AbortError on `signal`. */
  speak(text: string, voice: SpeechVoice, rate: number, signal: AbortSignal): Promise<void>
  /** Gets the next sentence ready while one is spoken (the bridge synthesizes it ahead). */
  prepare?(text: string, voice: SpeechVoice, rate: number): void
  pause(): void
  resume(): void
}

const abortError = (): DOMException => new DOMException('Speech was stopped', 'AbortError')

/** Read aloud needs the owner to allow copying or accessibility (screen readers). */
export function canReadAloud(info: DocInfo): boolean {
  return info.permissions.copy || info.permissions.accessibility
}

/** Rejects with an AbortError when `signal` aborts before `promise` settles. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(abortError())
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(abortError())
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    )
  })
}

/** Web Audio output: one AudioContext, suspended to pause. */
export function webAudioOut(): AudioOut {
  let context: AudioContext | null = null
  let paused = false
  return {
    async play(wav, signal) {
      if (signal.aborted) throw abortError()
      if (!context) {
        context = new AudioContext()
        if (paused) void context.suspend()
      }
      if (!paused && context.state === 'suspended') await context.resume()
      // decodeAudioData takes the buffer over, so it gets a copy of its own.
      const audio = await untilAborted(context.decodeAudioData(wav.slice().buffer), signal)
      const ctx = context
      return new Promise<void>((resolve, reject) => {
        if (signal.aborted) {
          reject(abortError())
          return
        }
        const source = ctx.createBufferSource()
        source.buffer = audio
        source.connect(ctx.destination)
        const onAbort = (): void => {
          source.onended = null
          try {
            source.stop()
          } catch {
            // It had not started or has ended already.
          }
          source.disconnect()
          reject(abortError())
        }
        source.onended = () => {
          signal.removeEventListener('abort', onAbort)
          source.disconnect()
          resolve()
        }
        signal.addEventListener('abort', onAbort, { once: true })
        source.start()
      })
    },
    pause() {
      paused = true
      void context?.suspend()
    },
    resume() {
      paused = false
      void context?.resume()
    }
  }
}

/** The id the bridge knows a OneCore voice by: `SpeechVoice.id` without 'onecore:'. */
const bridgeId = (voice: SpeechVoice): string => voice.id.replace(/^onecore:/, '')

/**
 * Speaks with a OneCore voice: the bridge in main turns the text into a WAV,
 * `out` plays it. `prepare` asks for the next sentence's WAV while one is
 * played. When the signal of a reading aborts, what was prepared is dropped
 * and the bridge's queue is cancelled.
 */
export function bridgeEngine(api: Pick<Api, 'speechSynthesize' | 'speechCancel'>, out: AudioOut): SpeechEngine {
  let prepared: { key: string; wav: Promise<Uint8Array | null> } | null = null
  let watched: AbortSignal | null = null
  const keyOf = (text: string, voice: SpeechVoice, rate: number): string => JSON.stringify([voice.id, rate, text])
  const synthesize = (text: string, voice: SpeechVoice, rate: number): Promise<Uint8Array | null> => api.speechSynthesize(text, bridgeId(voice), rate)
  return {
    async speak(text, voice, rate, signal) {
      if (signal.aborted) throw abortError()
      if (signal !== watched) {
        // Once per reading: its stop drops what is prepared and empties the bridge's queue.
        watched = signal
        signal.addEventListener(
          'abort',
          () => {
            prepared = null
            api.speechCancel()
          },
          { once: true }
        )
      }
      const key = keyOf(text, voice, rate)
      const ready = prepared?.key === key ? prepared.wav : null
      if (ready) prepared = null
      let wav = await untilAborted(ready ?? synthesize(text, voice, rate), signal)
      // A prepared WAV that did not come (the bridge's queue was full, say) is asked for once more.
      if (wav === null && ready) wav = await untilAborted(synthesize(text, voice, rate), signal)
      if (wav === null) throw new Error('The speech bridge gave no sound')
      await out.play(wav, signal)
    },
    prepare(text, voice, rate) {
      const key = keyOf(text, voice, rate)
      if (prepared?.key === key) return
      const wav = synthesize(text, voice, rate)
      // Nobody may ever wait for it; a failure here is seen again by `speak`.
      wav.catch(() => {})
      prepared = { key, wav }
    },
    pause: () => out.pause(),
    resume: () => out.resume()
  }
}

/** How long an empty list of Chromium's voices is waited for: it can come a moment late (voiceschanged). */
export const WEB_VOICES_WAIT_MS = 1000

/** Set once the list was waited for: still empty then, it is taken as it is from then on. */
let webVoicesWaited = false

/**
 * Chromium's voices, as `mergeVoices` reads them; none where the page has no
 * speechSynthesis. An empty list is waited for once, at most `ms`.
 */
export async function webVoices(
  synth: Pick<SpeechSynthesis, 'getVoices' | 'addEventListener' | 'removeEventListener'> | undefined = globalThis.speechSynthesis,
  ms = WEB_VOICES_WAIT_MS
): Promise<WebVoiceInfo[]> {
  if (!synth) return []
  const list = (): WebVoiceInfo[] =>
    synth.getVoices().map(({ voiceURI, name, lang, localService }) => ({ voiceURI, name, lang, localService }))
  if (list().length > 0 || webVoicesWaited) return list()
  await new Promise<void>((resolve) => {
    const done = (): void => {
      clearTimeout(timer)
      synth.removeEventListener('voiceschanged', done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    synth.addEventListener('voiceschanged', done)
  })
  webVoicesWaited = true
  return list()
}

/**
 * Speaks with one of Chromium's local voices. A voice that is no longer
 * there is refused rather than left to Chromium's own choice, which could be
 * a voice that is not local.
 */
export function webSpeechEngine(
  synth: Pick<SpeechSynthesis, 'speak' | 'cancel' | 'pause' | 'resume' | 'getVoices'>,
  utter: (text: string) => SpeechSynthesisUtterance = (text) => new SpeechSynthesisUtterance(text)
): SpeechEngine {
  return {
    speak(text, voice, rate, signal) {
      if (signal.aborted) return Promise.reject(abortError())
      const found = synth.getVoices().find((v) => `web:${v.voiceURI}` === voice.id)
      if (!found) return Promise.reject(new Error('The voice is no longer there'))
      return new Promise<void>((resolve, reject) => {
        const u = utter(text)
        u.voice = found
        u.lang = voice.lang
        u.rate = rate
        const onAbort = (): void => {
          u.onend = null
          u.onerror = null
          synth.cancel()
          reject(abortError())
        }
        u.onend = () => {
          signal.removeEventListener('abort', onAbort)
          resolve()
        }
        u.onerror = (e) => {
          signal.removeEventListener('abort', onAbort)
          reject(new Error(`Speech failed: ${e.error}`))
        }
        signal.addEventListener('abort', onAbort, { once: true })
        synth.speak(u)
      })
    },
    pause: () => synth.pause(),
    resume: () => synth.resume()
  }
}
