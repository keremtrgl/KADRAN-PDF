// Character comparison for text search. Pure: no DOM, no Node.

// Locale-aware lower-casing is slow and a page only uses a small alphabet,
// so results are remembered. The cap keeps odd input from growing it forever.
const folded = new Map<string, string>()
const FOLD_CACHE_LIMIT = 4096

/**
 * Lower-cases one character by Turkish rules: 'I' becomes dotless 'ı' and
 * 'İ' becomes dotted 'i'. The two are spelled out so the result does not
 * depend on the locale data of the runtime.
 */
function fold(c: string): string {
  if (c === 'I') return 'ı'
  if (c === 'İ') return 'i'
  let f = folded.get(c)
  if (f === undefined) {
    f = c.toLocaleLowerCase('tr')
    if (folded.size < FOLD_CACHE_LIMIT) folded.set(c, f)
  }
  return f
}

/**
 * Typographic punctuation and the plain character typed for it: curly and
 * modifier apostrophes, curly and low quotes, en and em dashes.
 */
const PUNCTUATION: Record<string, string> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u02bc': "'",
  '\u201a': "'",
  '\u201c': '"',
  '\u201d': '"',
  '\u201e': '"',
  '\u2013': '-',
  '\u2014': '-'
}

/**
 * Whether query character `q` matches text character `t`.
 *
 * Case-insensitive matching follows Turkish casing (i ~ İ, ı ~ I, ç ~ Ç, ...)
 * and additionally pairs 'i' with 'I' so English text is found as well.
 * Dotted and dotless letters never match each other (ı vs i, İ vs ı, İ vs I)
 * and accents are not folded (c vs ç). Typographic apostrophes, quotes and
 * dashes match the plain ones (’ ~ ', „ ~ ", – ~ -), whatever the case setting.
 */
export function charsMatch(q: string, t: string, caseSensitive: boolean): boolean {
  if (q === t) return true
  if ((PUNCTUATION[q] ?? q) === (PUNCTUATION[t] ?? t)) return true
  if (caseSensitive) return false
  if ((q === 'i' && t === 'I') || (q === 'I' && t === 'i')) return true
  return fold(q) === fold(t)
}
