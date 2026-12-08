// The voices read aloud can use: the Windows OneCore voices the speech
// bridge lists, and Chromium's own (SAPI) voices, only those on this PC.
// Pure: no DOM, no React.
import type { SpeechVoiceInfo } from '../../shared/ipc'

export interface SpeechVoice {
  /** 'onecore:<VoiceInformation.Id>' or 'web:<voiceURI>', as `SpeechSettings.voice` keeps it. */
  id: string
  name: string
  /** A BCP 47 tag ('tr-TR'), as the engine gave it. */
  lang: string
  engine: 'onecore' | 'web'
}

/**
 * What `mergeVoices` reads of a `SpeechSynthesisVoice` (the same fields as
 * `Pick<SpeechSynthesisVoice, 'voiceURI' | 'name' | 'lang' | 'localService'>`),
 * written out so this file needs no DOM types.
 */
export interface WebVoiceInfo {
  readonly voiceURI: string
  readonly name: string
  readonly lang: string
  readonly localService: boolean
}

/** 'tr-TR', 'tr_tr' and 'TR-tr' are all 'tr-tr'. */
const tag = (lang: string): string => lang.trim().replace(/_/g, '-').toLowerCase()
/** The language without its region: 'tr' of 'tr-TR'. */
const language = (lang: string): string => tag(lang).split('-')[0]

/**
 * The voices to offer: OneCore's first, then Chromium's local voices. A web
 * voice that is not local (`localService` false) is never taken, so no text
 * leaves the PC. A web voice of a language that also has a OneCore voice
 * goes to the end. `onecore` is null when the bridge does not work.
 */
export function mergeVoices(
  onecore: SpeechVoiceInfo[] | null,
  web: readonly WebVoiceInfo[]
): SpeechVoice[] {
  const seen = new Set<string>()
  const take = (v: SpeechVoice): SpeechVoice[] => {
    if (v.id.endsWith(':') || seen.has(v.id)) return []
    seen.add(v.id)
    return [v]
  }
  const first = (onecore ?? []).flatMap((v) => take({ id: `onecore:${v.id}`, name: v.name, lang: v.lang, engine: 'onecore' }))
  const covered = new Set(first.map((v) => language(v.lang)))
  const local = web.filter((v) => v.localService === true).flatMap((v) => take({ id: `web:${v.voiceURI}`, name: v.name, lang: v.lang, engine: 'web' }))
  return [...first, ...local.filter((v) => !covered.has(language(v.lang))), ...local.filter((v) => covered.has(language(v.lang)))]
}

/**
 * The best voice of `lang`'s language: a OneCore voice before a web one,
 * and within those the same region before another. Undefined when the
 * language has no voice.
 */
function voiceFor(voices: SpeechVoice[], lang: string): SpeechVoice | undefined {
  const want = tag(lang)
  const same = voices.filter((v) => language(v.lang) === language(want))
  const rank = (v: SpeechVoice): number => (v.engine === 'onecore' ? 0 : 2) + (tag(v.lang) === want ? 0 : 1)
  return same.reduce<SpeechVoice | undefined>((best, v) => (best === undefined || rank(v) < rank(best) ? v : best), undefined)
}

/**
 * The voice to read with: the chosen one while it is still there; else one
 * of the document's language, then of the interface language; else the
 * first voice; null when there is none at all.
 */
export function pickVoice(voices: SpeechVoice[], wish: { chosen: string | null; docLang: string | null; uiLang: string }): SpeechVoice | null {
  const chosen = wish.chosen === null ? undefined : voices.find((v) => v.id === wish.chosen)
  return chosen ?? (wish.docLang ? voiceFor(voices, wish.docLang) : undefined) ?? voiceFor(voices, wish.uiLang) ?? voices[0] ?? null
}
