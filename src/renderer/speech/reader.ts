// Read aloud: speaks a document sentence by sentence from a page to its end,
// or only a selection, and says in its state which sentence is spoken (and
// where it is on its page), so the viewer can mark it and follow it.
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import type { SpeechSettings } from '../../shared/settings-schema'
import type { PageRange } from '../annot/markup'
import type { DocInfo, PageChar } from '../engine/types'
import { canReadAloud, type SpeechEngine } from './engines'
import { pageSentences, sentenceRects, type Sentence } from './text'
import { pickVoice, type SpeechVoice } from './voices'

export type ReaderStatus = 'idle' | 'loading' | 'speaking' | 'paused'

export interface ReaderState {
  status: ReaderStatus
  /** The document being read; null when idle. */
  docId: string | null
  /** The sentence being spoken (or paused in); null while loading and when idle. */
  sentence: Sentence | null
  /** The sentence's boxes on its page, one per line, [x0, y0, x1, y1] in page space. */
  rects: [number, number, number, number][]
  /** Why the last reading did not start or ended early; null while reading and after a reading that ended well. */
  problem: 'no-voice' | 'not-permitted' | 'failed' | null
}

export interface Reader {
  state: UseBoundStore<StoreApi<ReaderState>>
  /**
   * Reads from page `page` to the end of the document, or only `selection`
   * when it is given and not empty. Stops a reading that is going on first.
   */
  start(from: { docId: string; info: DocInfo; page: number; selection?: PageRange[] }): void
  pause(): void
  resume(): void
  stop(): void
}

const IDLE: ReaderState = { status: 'idle', docId: null, sentence: null, rects: [], problem: null }

const abortError = (): DOMException => new DOMException('Reading was stopped', 'AbortError')

/** One reading, from `start` until it ends or is stopped. */
interface Run {
  controller: AbortController
  engine: SpeechEngine | null
  paused: boolean
  /** Lets a reading that waits while paused go on (resume) or end (stop). */
  wake: (() => void) | null
}

/** What is read of a page: `[start, end)` of its characters, the whole page when `end` is Infinity. */
type Part = PageRange

function partsOf(from: { info: DocInfo; page: number; selection?: PageRange[] }): Part[] {
  const { pageCount } = from.info
  const chosen = (from.selection ?? []).filter((r) => r.page >= 0 && r.page < pageCount && r.start < r.end)
  if (chosen.length > 0) return [...chosen].sort((a, b) => a.page - b.page || a.start - b.start)
  const parts: Part[] = []
  for (let page = Math.max(0, Math.min(pageCount - 1, from.page)); page < pageCount; page++) parts.push({ page, start: 0, end: Infinity })
  return parts
}

export function createReader(deps: {
  chars(docId: string, page: number, signal: AbortSignal): Promise<PageChar[]>
  voices(): Promise<SpeechVoice[]>
  engineFor(voice: SpeechVoice): SpeechEngine
  settings(): SpeechSettings
  uiLang(): string
}): Reader {
  const state = create<ReaderState>()(() => IDLE)
  let current: Run | null = null

  async function whilePaused(run: Run): Promise<void> {
    while (run.paused && !run.controller.signal.aborted) {
      await new Promise<void>((resolve) => {
        run.wake = resolve
      })
    }
    if (run.controller.signal.aborted) throw abortError()
  }

  /** Reads `from` in `run`; resolves with the reason it could not, or null when all was read. */
  async function read(run: Run, from: { docId: string; info: DocInfo; page: number; selection?: PageRange[] }): Promise<ReaderState['problem']> {
    const { signal } = run.controller
    const voice = pickVoice(await deps.voices(), { chosen: deps.settings().voice, docLang: from.info.lang, uiLang: deps.uiLang() })
    if (signal.aborted) throw abortError()
    if (!voice) return 'no-voice'
    const engine = deps.engineFor(voice)
    run.engine = engine
    const lang = from.info.lang ?? voice.lang
    const parts = partsOf(from)

    const load = async (part: Part): Promise<{ chars: PageChar[]; list: Sentence[] }> => {
      const chars = await deps.chars(from.docId, part.page, signal)
      if (part.start <= 0 && part.end >= chars.length) return { chars, list: pageSentences(chars, part.page, lang) }
      const start = Math.max(0, part.start)
      const list = pageSentences(chars.slice(start, Math.min(chars.length, part.end)), part.page, lang)
      return { chars, list: list.map((s) => ({ ...s, start: s.start + start, end: s.end + start })) }
    }
    const prefetch = (k: number): Promise<{ chars: PageChar[]; list: Sentence[] }> | null => {
      if (k >= parts.length) return null
      const loading = load(parts[k])
      // Waited for later, or never when the reading stops first.
      loading.catch(() => {})
      return loading
    }

    // Bumped for every sentence, so a page that loads late prepares nothing stale.
    let turn = 0
    let next = prefetch(0)
    for (let k = 0; next !== null; k++) {
      const { chars, list } = await next
      if (signal.aborted) throw abortError()
      // The next page loads while this one is read.
      next = prefetch(k + 1)
      for (let i = 0; i < list.length; i++) {
        await whilePaused(run)
        const sentence = list[i]
        const { rate } = deps.settings()
        state.setState({ status: 'speaking', docId: from.docId, sentence, rects: sentenceRects(chars, sentence), problem: null })
        const speaking = engine.speak(sentence.text, voice, rate, signal)
        const after = list[i + 1]
        if (after) engine.prepare?.(after.text, voice, rate)
        else if (next) {
          const mine = ++turn
          next.then(
            (page) => {
              if (turn === mine && !signal.aborted && page.list[0]) engine.prepare?.(page.list[0].text, voice, rate)
            },
            () => {}
          )
        }
        await speaking
        turn++
        if (signal.aborted) throw abortError()
      }
    }
    return null
  }

  function stop(): void {
    const run = current
    current = null
    if (run) {
      run.controller.abort()
      // A paused engine would stay silent for the next reading.
      if (run.paused) run.engine?.resume()
      run.wake?.()
    }
    state.setState(IDLE)
  }

  return {
    state,
    start(from) {
      stop()
      if (!canReadAloud(from.info)) {
        state.setState({ ...IDLE, problem: 'not-permitted' })
        return
      }
      const run: Run = { controller: new AbortController(), engine: null, paused: false, wake: null }
      current = run
      state.setState({ ...IDLE, status: 'loading', docId: from.docId })
      read(run, from).then(
        (problem) => {
          if (current !== run) return
          current = null
          state.setState({ ...IDLE, problem })
        },
        () => {
          // A stopped reading has nothing to say; any other end is a failure.
          if (current !== run) return
          current = null
          state.setState({ ...IDLE, problem: 'failed' })
        }
      )
    },
    pause() {
      const run = current
      if (!run || run.paused) return
      run.paused = true
      run.engine?.pause()
      state.setState({ status: 'paused' })
    },
    resume() {
      const run = current
      if (!run || !run.paused) return
      run.paused = false
      run.engine?.resume()
      state.setState({ status: state.getState().sentence ? 'speaking' : 'loading' })
      run.wake?.()
      run.wake = null
    },
    stop
  }
}
