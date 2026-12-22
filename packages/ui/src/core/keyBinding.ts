// Key bindings such as 'Ctrl+Shift+F', 'Alt+ArrowRight', 'F11' or 'Ctrl++',
// and whether a key press is one. A press is matched by the character it
// types first, so a shortcut follows the keyboard layout (Turkish Q and F
// included); only a key whose character is of no use (another script, a
// dead key, a French unshifted digit) goes by its position (`code`), and the
// keypad always does. The rules are Kadran PDF's (src/renderer/shortcuts.ts),
// with Alt bindings and Shift on a letter matched by position added.
// Pure: no DOM beyond the shape of a key event.

/** The parts of a KeyboardEvent the matching reads; tests pass plain objects. */
export type KeyEventLike = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>

export interface KeyBinding {
  /** The key as written: a character ('=', 'F'), a key name ('Escape', 'Space') or a keypad position ('NumpadAdd'). */
  key: string
  ctrl: boolean
  shift: boolean
  /** Alt without Ctrl: AltGr (Ctrl+Alt on Windows) is never an Alt binding. */
  alt: boolean
}

const MODIFIERS = ['Ctrl', 'Shift', 'Alt'] as const
type Modifier = (typeof MODIFIERS)[number]

/** Key names of a binding that are not what `KeyboardEvent.key` says. */
const KEY_NAMES: Record<string, string> = { Space: ' ' }

/** The named keys a binding may use, as `KeyboardEvent.key` spells them (F1 to F24 besides). */
const NAMED_KEYS = new Set([
  'Escape',
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'ContextMenu'
])

/** A key of a binding: one character, a named key, a function key, Space or a keypad position. */
function knownKey(key: string): boolean {
  return (
    [...key].length === 1 ||
    NAMED_KEYS.has(key) ||
    key in KEY_NAMES ||
    /^F([1-9]|1[0-9]|2[0-4])$/.test(key) ||
    /^Numpad[A-Z0-9][A-Za-z0-9]*$/.test(key)
  )
}

/** Positions used when the layout's character is of no use, and the key they stand for. */
const CODE_FALLBACK: Record<string, string> = {
  Digit0: '0',
  Digit1: '1',
  Digit2: '2',
  Equal: '=',
  Minus: '-'
}

/**
 * A binding's modifiers and key: "Ctrl++" is Ctrl and "+", "+" is the plus
 * key. Throws on a binding that is malformed or could never match: no key,
 * an unknown or repeated modifier, a modifier as the key, a key name that
 * `KeyboardEvent.key` never gives ('Esc', 'Del', 'Plus'), or Ctrl with Alt
 * (that is AltGr, which types characters).
 */
export function parseBinding(spec: string): KeyBinding {
  const parts = spec === '+' ? ['+'] : spec.endsWith('++') ? [...spec.slice(0, -2).split('+'), '+'] : spec.split('+')
  const key = parts[parts.length - 1] ?? ''
  const mods = parts.slice(0, -1)
  const bad = (why: string): never => {
    throw new Error(`Malformed key binding "${spec}": ${why}`)
  }
  if (key === '') bad('no key')
  if ((MODIFIERS as readonly string[]).includes(key)) bad('a modifier is not a key')
  if (!knownKey(key)) bad(`unknown key name "${key}"`)
  for (const mod of mods) {
    if (!(MODIFIERS as readonly string[]).includes(mod)) bad(`unknown modifier "${mod}"`)
  }
  if (new Set(mods).size !== mods.length) bad('a repeated modifier')
  const has = (mod: Modifier) => mods.includes(mod)
  if (has('Ctrl') && has('Alt')) bad('Ctrl+Alt is AltGr')
  return { key, ctrl: has('Ctrl'), shift: has('Shift'), alt: has('Alt') }
}

/** The modifiers: Meta never; Alt alone for an Alt binding (so not AltGr), no Alt otherwise; Ctrl exactly. */
function modifiersMatch(e: KeyEventLike, b: KeyBinding): boolean {
  if (e.metaKey) return false
  if (b.alt ? !e.altKey || e.ctrlKey : e.altKey) return false
  return e.ctrlKey === b.ctrl
}

/** A character for a case-blind comparison; Turkish "İ" (Shift+i, Caps Lock) is "i". */
function fold(key: string): string {
  return key === 'İ' ? 'i' : key.toLowerCase()
}

/** Matched by the character typed (or the key's name), Shift exactly; the keypad by position. */
function exactMatch(e: KeyEventLike, b: KeyBinding): boolean {
  if (e.shiftKey !== b.shift) return false
  if (b.key.startsWith('Numpad')) return e.code === b.key
  const wanted = KEY_NAMES[b.key] ?? b.key
  return wanted.length === 1 ? fold(e.key) === fold(wanted) : e.key === wanted
}

/** A single Latin letter, a digit or one of the zoom characters: a key that is usable as typed. */
function usable(key: string): boolean {
  return /^[a-z0-9]$/i.test(key) || key === 'İ' || key === '+' || key === '-' || key === '='
}

/** The key to match by position when the typed character is of no use, or null. */
function fallbackKey(e: Pick<KeyEventLike, 'key' | 'code'>): string | null {
  if (usable(e.key)) return null
  const letter = /^Key([A-Z])$/.exec(e.code)
  // A letter of a Latin layout is that letter (Turkish F has "ı" where Q
  // keyboards have R); only other scripts go by position.
  if (letter) return /^\p{Script=Latin}$/u.test(e.key) ? null : letter[1]!
  const fallback = CODE_FALLBACK[e.code]
  if (!fallback) return null
  // A character the layout does type (French "à" on Digit0) still counts as
  // that digit; on Equal/Minus only a key that types nothing usable does, so
  // the Turkish Q "*" key (on Minus) does not zoom.
  if ((e.code === 'Equal' || e.code === 'Minus') && e.key.length === 1) return null
  return fallback
}

/** Matched by position because the character is of no use. */
function fallbackMatch(e: KeyEventLike, b: KeyBinding): boolean {
  const fallback = fallbackKey(e)
  if (fallback === null || fallback.toLowerCase() !== b.key.toLowerCase()) return false
  // A letter by position keeps its Shift (Ctrl+Shift+S on a Cyrillic
  // layout); a digit or a zoom key only counts unshifted.
  return /^[A-Z]$/.test(fallback) ? e.shiftKey === b.shift : !e.shiftKey && !b.shift
}

/**
 * True when the press is `binding`: its modifiers, then its character or,
 * failing that, its position. One binding alone cannot apply the rule that
 * the character typed wins over another binding's position: on French
 * AZERTY "," sits on KeyM, so this says yes to Ctrl+M for Ctrl+, even where
 * the app binds Ctrl+, too. A caller with more than one binding uses
 * compileTable and matchTable, which apply that rule.
 */
export function matchesBinding(e: KeyEventLike, binding: KeyBinding): boolean {
  return modifiersMatch(e, binding) && (exactMatch(e, binding) || fallbackMatch(e, binding))
}

/** A table of bindings parsed once: [name, binding] in table order. */
export type KeyTable<T extends string> = ReadonlyArray<readonly [T, KeyBinding]>

/**
 * Parses every binding of `table` once, so a malformed one throws where the
 * table is built (at startup), never on a key press.
 */
export function compileTable<T extends string>(table: Readonly<Record<T, readonly string[]>>): KeyTable<T> {
  return (Object.keys(table) as T[]).flatMap((name) => table[name].map((spec) => [name, parseBinding(spec)] as const))
}

/**
 * The name in `table` whose bindings the press matches, or null. The
 * character typed decides first across the whole table; only when no
 * binding matches by character does the position decide (in table order),
 * so a key typed exactly is never taken by another binding's position.
 */
export function matchTable<T extends string>(e: KeyEventLike, table: KeyTable<T>): T | null {
  const entries = table.filter(([, b]) => modifiersMatch(e, b))
  for (const [name, b] of entries) if (exactMatch(e, b)) return name
  for (const [name, b] of entries) if (fallbackMatch(e, b)) return name
  return null
}
