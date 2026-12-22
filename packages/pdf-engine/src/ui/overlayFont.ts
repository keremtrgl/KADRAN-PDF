// Which font overlay text is stamped with. Text built-in Helvetica can draw
// keeps it; any other text gets one of a fixed list of Windows fonts, chosen
// by the scripts in it. Free of MuPDF, DOM and Node imports, so the UI can use
// it too.
import { OVERLAY_FONT_IDS, type OverlayFontId } from '../core/limits'
import type { Lang } from '@kadran/i18n/core/lang'
import { isHelveticaText } from './ops'

export type { OverlayFontId }

/**
 * How the engine loads each font: the face of a collection (`subfont`) and
 * the name it gets in the PDF (MuPDF puts a subset tag in front).
 */
export const OVERLAY_FONTS: Readonly<Record<OverlayFontId, { subfont: number; name: string }>> = {
  arial: { subfont: 0, name: 'ArialMT' },
  yahei: { subfont: 0, name: 'MicrosoftYaHei' },
  yugothic: { subfont: 0, name: 'YuGothic-Medium' },
  malgun: { subfont: 0, name: 'MalgunGothic' }
}

/** Hangul: Compatibility Jamo, Syllables, and the halfwidth Jamo. */
const HANGUL = /[\u3130-\u318f\uac00-\ud7a3\uffa0-\uffdc]/
/** Hiragana, Katakana, and the halfwidth Katakana. */
const KANA = /[\u3040-\u30ff\uff65-\uff9f]/
/** CJK Unified Ideographs, CJK Symbols and Punctuation, and the fullwidth forms: what no Latin font has. */
const HAN_OR_CJK_PUNCTUATION = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/

/**
 * The font for one overlay op's `texts` (all of them together, the `{date}`
 * fill-in included), as the UI language `uiLang` would have it:
 * 'helvetica' when Helvetica can draw every character (as before); else the
 * Windows fonts to try, the first one preferred and then the others in table
 * order. Latin, Greek and Cyrillic prefer Arial; any Hangul Malgun Gothic;
 * else any Kana Yu Gothic; else Han Yu Gothic in Japanese, Malgun Gothic in
 * Korean and Microsoft YaHei otherwise. The texts are taken in their NFC form.
 */
export function chooseOverlayFont(texts: string[], uiLang: Lang): 'helvetica' | OverlayFontId[] {
  const all = texts.map((text) => text.normalize('NFC'))
  if (all.every(isHelveticaText)) return 'helvetica'
  const joined = all.join('')
  const first: OverlayFontId = HANGUL.test(joined)
    ? 'malgun'
    : KANA.test(joined)
      ? 'yugothic'
      : HAN_OR_CJK_PUNCTUATION.test(joined)
        ? uiLang === 'ja'
          ? 'yugothic'
          : uiLang === 'ko'
            ? 'malgun'
            : 'yahei'
        : 'arial'
  return [first, ...OVERLAY_FONT_IDS.filter((id) => id !== first)]
}
