// Read aloud in the app: starts, pauses and stops the reader, and keeps in a
// small store what the viewer and the toolbar need to know of it (which
// sentence of which page is spoken). The reader itself, with its engines and
// voices, is loaded the first time something is read: App imports this file
// at its start, so it may import nothing of ./reader, ./engines or ./voices
// but types.
import { useCallback, useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import type { ReportSpeech } from '../../shared/ipc'
import type { Tab } from '../state/tabs'
import { useSettings } from '../state/settings'
import { VIEWER_DOC_ATTR, wholeDocumentSelected } from '../viewer/copyAll'
import type { RenderQueue } from '../viewer/renderQueue'
import { selectionRanges } from '../viewer/TextLayer'
import type { Reader, ReaderState } from './reader'
import type { SpeechVoice } from './voices'

/** The speeds the read aloud bar and the settings offer. */
export const SPEECH_RATES: readonly number[] = [0.75, 1, 1.25, 1.5, 2]

/** A speed as the user reads it: "1,25×" in Turkish. */
export function rateLabel(rate: number, lang: string): string {
  return `${new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(rate)}×`
}

export interface ReadingState {
  status: ReaderState['status']
  /** The document being read; null when nothing is. */
  docId: string | null
  /** The page of the sentence spoken (0-based), null while none is. */
  page: number | null
  /** The sentence's boxes on its page, in page space. */
  rects: [number, number, number, number][]
  /** A new number for every sentence: the viewer follows each one once. */
  key: number
  /** The voice reading; null until it is picked. */
  voice: SpeechVoice | null
  /**
   * The engine the last reading used, for a bug report: 'none' when it found
   * no voice, 'unknown' before anything was read.
   */
  engine: ReportSpeech
}

const IDLE: ReadingState = { status: 'idle', docId: null, page: null, rects: [], key: 0, voice: null, engine: 'unknown' }

/** What is being read, for the viewers, the toolbar and the bar. */
export const useReading = create<ReadingState>()(() => IDLE)

/** The notice (its i18n key) that tells why a reading did not start or ended early. */
export const PROBLEM_NOTICE: Record<NonNullable<ReaderState['problem']>, string> = {
  'no-voice': 'speech.noVoice',
  'not-permitted': 'speech.notPermitted',
  failed: 'speech.failed'
}

export interface ReadAloud {
  /** The reader, once it is loaded (the bar drives it). */
  reader: Reader | null
  /** Reads `doc` aloud: what is selected in its viewer, or from its current page to the end. */
  start(doc: Tab): void
  /** Pauses the reading, or resumes a paused one. */
  togglePause(): void
  stop(): void
}

/** The scrolling element of the viewer that shows `docId`, if one does. */
function viewerOf(docId: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[${VIEWER_DOC_ATTR}]`)) {
    if (el.getAttribute(VIEWER_DOC_ATTR) === docId) return el
  }
  return null
}

/**
 * Read aloud for App. `renders` gives the pages' text (undefined until the
 * engine is there); `uiLang` is the interface's language (a voice of it
 * reads a document of no known language); `onProblem` hears why a reading
 * did not start or ended early.
 */
export function useReadAloud(deps: {
  renders: RenderQueue | undefined
  uiLang(): string
  onProblem(problem: NonNullable<ReaderState['problem']>): void
}): ReadAloud {
  const live = useRef(deps)
  live.current = deps
  const [reader, setReader] = useState<Reader | null>(null)
  const loading = useRef<Promise<Reader> | null>(null)
  // Bumped by every start and stop: a start that waits for the reader to load
  // does nothing once another start or a stop came after it.
  const turn = useRef(0)

  const load = useCallback((): Promise<Reader> => {
    loading.current ??= Promise.all([import('./reader'), import('./engines'), import('./voices')]).then(
      ([{ createReader }, engines, { mergeVoices }]) => {
        const bridge = engines.bridgeEngine(window.api, engines.webAudioOut())
        let web: ReturnType<typeof engines.webSpeechEngine> | null = null
        let voice: SpeechVoice | null = null
        const made = createReader({
          chars: (docId, page, signal) => {
            const renders = live.current.renders
            if (!renders) return Promise.reject(new Error('The engine is not there yet'))
            // Not urgent: the pages in view are drawn first.
            return renders.chars(docId, page, signal, () => false)
          },
          voices: async () => {
            const [onecore, local] = await Promise.all([
              window.api.speechVoices().catch(() => null),
              engines.webVoices()
            ])
            return mergeVoices(onecore, local)
          },
          engineFor: (picked) => {
            voice = picked
            useReading.setState({ voice, engine: picked.engine })
            if (picked.engine === 'onecore') return bridge
            web ??= engines.webSpeechEngine(window.speechSynthesis)
            return web
          },
          settings: () => useSettings.getState().settings.speech,
          uiLang: () => live.current.uiLang()
        })
        made.state.subscribe((now, before) => {
          if (now.status === 'idle') voice = null
          const sentence = now.sentence
          useReading.setState({
            status: now.status,
            docId: now.docId,
            page: sentence?.page ?? null,
            rects: now.rects,
            key: sentence && sentence !== before.sentence ? useReading.getState().key + 1 : useReading.getState().key,
            voice
          })
          if (now.problem === 'no-voice' && before.problem !== 'no-voice') useReading.setState({ engine: 'none' })
          if (now.problem && now.problem !== before.problem) live.current.onProblem(now.problem)
        })
        setReader(made)
        return made
      }
    )
    return loading.current
  }, [])

  const start = useCallback(
    (doc: Tab): void => {
      const info = doc.info
      if (doc.status !== 'ready' || !info) return
      // What to read is taken now, as the user sees it: after Ctrl+A the
      // whole document from its first page; else what is selected in its
      // viewer; else from its current page.
      const whole = wholeDocumentSelected() === doc.id
      const root = whole ? null : viewerOf(doc.id)
      const sel = document.getSelection()
      const selection = root && sel ? selectionRanges(sel, root) : []
      const from = { docId: doc.id, info, page: whole ? 0 : doc.currentPage, selection }
      const mine = ++turn.current
      load().then(
        (r) => {
          if (turn.current === mine) r.start(from)
        },
        (error: unknown) => {
          console.error('Read aloud could not be loaded:', error)
          // A later try loads it again.
          loading.current = null
          if (turn.current === mine) live.current.onProblem('failed')
        }
      )
    },
    [load]
  )

  const stop = useCallback((): void => {
    turn.current++
    reader?.stop()
  }, [reader])

  const togglePause = useCallback((): void => {
    if (!reader) return
    const { status } = reader.state.getState()
    if (status === 'paused') reader.resume()
    else if (status !== 'idle') reader.pause()
  }, [reader])

  // The app goes (a reload): nothing goes on speaking.
  useEffect(() => () => reader?.stop(), [reader])

  return { reader, start, togglePause, stop }
}
