// The keyboard shortcuts: one table, read by the window's key handler, by
// the tooltips and by the settings' list of shortcuts.
//
// A binding is written "Ctrl+Shift+Tab": modifiers, then one key. The key is
// compared with `KeyboardEvent.key` (what the layout types), so Ctrl+- is the
// key that types "-" on a Turkish or German keyboard too. Numpad keys go by
// `code`. Where the layout gives no usable character (French digits need
// Shift, a dead key, a non-Latin layout), the key's position (`code`) decides.

export type CommandId =
  | 'open'
  | 'closeTab'
  | 'nextTab'
  | 'prevTab'
  | 'find'
  | 'print'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset'
  | 'fitPage'
  | 'fitWidth'
  | 'nextPage'
  | 'prevPage'
  | 'firstPage'
  | 'lastPage'
  | 'goToPage'
  | 'fullscreen'
  | 'presentation'
  | 'exitFullscreen'
  | 'toggleSidebar'
  | 'rotateView'
  | 'save'
  | 'saveAs'
  | 'undo'
  | 'redo'
  | 'deleteSelection'
  | 'addBookmark'
  | 'settings'
  | 'selectAll'
  | 'help'
  | 'readAloud'
  | 'readAloudPause'
  | 'readAloudStop'

/** The bindings of each command; the first is the one tooltips show. */
export const SHORTCUTS: Record<CommandId, string[]> = {
  open: ['Ctrl+O'],
  closeTab: ['Ctrl+W'],
  nextTab: ['Ctrl+Tab'],
  prevTab: ['Ctrl+Shift+Tab'],
  find: ['Ctrl+F'],
  print: ['Ctrl+P'],
  // "+" is Shift+"=" on a US keyboard and Shift+0 types "=" on Turkish and
  // German ones; either way the key types one of the two.
  zoomIn: ['Ctrl++', 'Ctrl+Shift++', 'Ctrl+=', 'Ctrl+Shift+=', 'Ctrl+NumpadAdd'],
  zoomOut: ['Ctrl+-', 'Ctrl+NumpadSubtract'],
  zoomReset: ['Ctrl+0'],
  fitPage: ['Ctrl+1'],
  fitWidth: ['Ctrl+2'],
  // Outside the single page mode the app leaves these to scrolling.
  nextPage: ['PageDown', 'ArrowRight'],
  prevPage: ['PageUp', 'ArrowLeft'],
  firstPage: ['Home'],
  lastPage: ['End'],
  // The page number box of the toolbar, as in browsers' "go to line" and other PDF readers.
  goToPage: ['Ctrl+G'],
  fullscreen: ['F11'],
  presentation: ['Ctrl+L'],
  exitFullscreen: ['Escape'],
  toggleSidebar: ['F4'],
  rotateView: ['Ctrl+R'],
  save: ['Ctrl+S'],
  saveAs: ['Ctrl+Shift+S'],
  undo: ['Ctrl+Z'],
  redo: ['Ctrl+Y', 'Ctrl+Shift+Z'],
  // Removes the selected annotation.
  deleteSelection: ['Delete'],
  // A personal bookmark on the current page, as in the browsers.
  addBookmark: ['Ctrl+D'],
  // The settings dialog, as in browsers and editors.
  settings: ['Ctrl+,'],
  // Every page's text (the viewer's); a text box keeps its own.
  selectAll: ['Ctrl+A'],
  // The help panel, as in Windows programs; also from a text box.
  help: ['F1'],
  // Read aloud: start, pause or resume, stop; the keys of Adobe Reader.
  readAloud: ['Ctrl+Shift+B'],
  readAloudPause: ['Ctrl+Shift+C'],
  readAloudStop: ['Ctrl+Shift+E']
}

/**
 * Commands that a focused text field does itself: its own undo, redo and
 * select all work there instead of the document's.
 */
const FIELD_NATIVE: ReadonlySet<CommandId> = new Set<CommandId>(['undo', 'redo', 'selectAll'])

/**
 * Where Ctrl+A is the browser's own though no field has the focus: a panel
 * of text to read (the help) marks itself with this attribute.
 */
export const NATIVE_SELECT_ALL_ATTR = 'data-native-select-all'

/**
 * Commands that never fire while the focus is in a field (a text box, a
 * form field of the document, a note being typed): they act on the page,
 * not on what is being typed.
 */
const NOT_IN_FIELDS: ReadonlySet<CommandId> = new Set<CommandId>(['addBookmark'])

/** Bindings added in presentation mode, as in slide show programs. */
export const PRESENTATION_SHORTCUTS: Partial<Record<CommandId, string[]>> = {
  nextPage: ['Space'],
  prevPage: ['Backspace']
}

/** The parts of a KeyboardEvent the matching looks at; tests pass plain objects. */
export interface KeyLike {
  key: string
  code: string
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
  metaKey: boolean
  /** Where the key went: the focused element. Looked at duck-typed (tag name, contenteditable, `closest`). */
  target?: unknown
}

/** The parts of an element the matching looks at. */
interface ElementLike {
  tagName?: unknown
  /** An input's type, as the DOM gives it (lower case, 'text' when missing). */
  type?: unknown
  isContentEditable?: unknown
  closest?: unknown
}

interface Binding {
  command: CommandId
  ctrl: boolean
  shift: boolean
  /** The key as written in the table. */
  key: string
}

/** A binding's modifiers and key: "Ctrl++" is Ctrl and "+". */
function parseKeys(binding: string): Omit<Binding, 'command'> {
  const parts = binding.endsWith('++') ? [...binding.slice(0, -2).split('+'), '+'] : binding.split('+')
  const key = parts[parts.length - 1]
  const mods = parts.slice(0, -1)
  return { ctrl: mods.includes('Ctrl'), shift: mods.includes('Shift'), key }
}

function parse(command: CommandId, binding: string): Binding {
  return { command, ...parseKeys(binding) }
}

function table(shortcuts: Partial<Record<CommandId, string[]>>): Binding[] {
  return (Object.entries(shortcuts) as [CommandId, string[]][]).flatMap(([command, list]) =>
    list.map((binding) => parse(command, binding))
  )
}

const BINDINGS = table(SHORTCUTS)
const PRESENTATION_BINDINGS = [...table(PRESENTATION_SHORTCUTS), ...BINDINGS]

/** Keys without Ctrl that count while a text field has the focus: Esc, and F1 for the help. */
const FIELD_KEYS = new Set(['Escape', 'F1'])

/** Key names of the table that are not what `KeyboardEvent.key` says. */
const KEY_NAMES: Record<string, string> = { Space: ' ' }

/** The position (`code`) of keys that are matched by position. */
const CODE_KEYS = new Set(['NumpadAdd', 'NumpadSubtract'])

/** Positions used when the layout's character is of no use, and the key they stand for. */
const CODE_FALLBACK: Record<string, string> = {
  Digit0: '0',
  Digit1: '1',
  Digit2: '2',
  Equal: '=',
  Minus: '-'
}

/** Keys that move within a menu, a tab list or a tree (and that a focused check box or radio button keeps). */
const WIDGET_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'])
const WIDGET_SELECTOR = ['menu', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'tab', 'tree', 'treeitem', 'checkbox', 'radio']
  .map((role) => `[role="${role}"]`)
  .join(',')
/** Where Delete and the arrow keys are the widget's own: menus, tabs, trees and lists. */
const LIST_SELECTOR = [WIDGET_SELECTOR, ...['listbox', 'option', 'list', 'listitem', 'grid', 'gridcell'].map((r) => `[role="${r}"]`)].join(',')
/** Elements on which Space is their own: it presses a button. */
const PRESSABLE_SELECTOR = 'button,a,[role="button"],[role="link"]'
const TEXT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

function asElement(target: unknown): ElementLike | null {
  return typeof target === 'object' && target !== null ? (target as ElementLike) : null
}

function isTextTarget(target: unknown): boolean {
  const el = asElement(target)
  return !!el && (el.isContentEditable === true || (typeof el.tagName === 'string' && TEXT_TAGS.has(el.tagName)))
}

/** Input types whose field keeps its own undo history. */
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'number', 'password', 'tel', 'url'])

/** A field that is typed into and undoes its own typing: not a checkbox, a button or a list. */
function isTextEditTarget(target: unknown): boolean {
  const el = asElement(target)
  if (!el) return false
  if (el.isContentEditable === true || el.tagName === 'TEXTAREA') return true
  if (el.tagName !== 'INPUT') return false
  return el.type === undefined || (typeof el.type === 'string' && TEXT_INPUT_TYPES.has(el.type.toLowerCase()))
}

function inside(target: unknown, selector: string): boolean {
  const el = asElement(target)
  if (!el || typeof el.closest !== 'function') return false
  return (el.closest as (selector: string) => unknown).call(el, selector) != null
}

/** The key of the table a key event stands for, by character first. */
function keyMatches(binding: Binding, e: KeyLike): boolean {
  if (CODE_KEYS.has(binding.key)) return e.code === binding.key
  const wanted = KEY_NAMES[binding.key] ?? binding.key
  return wanted.length === 1 ? e.key.toLowerCase() === wanted.toLowerCase() : e.key === wanted
}

/** A single Latin letter, digit or one of the zoom characters: a key that is usable as typed. */
function usable(key: string): boolean {
  return /^[a-z0-9]$/i.test(key) || key === '+' || key === '-' || key === '='
}

/** The key to match by position when the typed character is of no use, or null. */
function fallbackKey(e: KeyLike): string | null {
  if (usable(e.key)) return null
  const letter = /^Key([A-Z])$/.exec(e.code)
  // A letter of a Latin layout is that letter (Turkish F has "ı" where Q
  // keyboards have R); only other scripts go by position.
  if (letter) return /^\p{Script=Latin}$/u.test(e.key) ? null : letter[1]
  const fallback = CODE_FALLBACK[e.code]
  if (!fallback) return null
  // A character the layout does type (French "à" on Digit0) still counts as
  // that digit; on Equal/Minus only a key that types nothing usable does, so
  // the Turkish "*" key (on Minus) does not zoom.
  if ((e.code === 'Equal' || e.code === 'Minus') && e.key.length === 1) return null
  return fallback
}

/**
 * The command a key press stands for, or null. While a text field has the
 * focus only Ctrl shortcuts, Esc and F1 count, and not undo and redo while it is
 * one typed into (the field's own; Ctrl+A also in a panel marked with
 * NATIVE_SELECT_ALL_ATTR), and not those of NOT_IN_FIELDS (Ctrl+D);
 * in a menu, a tab list or a tree the arrows, Home/End and
 * PageUp/PageDown are that widget's.
 */
export function matchShortcut(e: KeyLike, options: { presentation?: boolean } = {}): CommandId | null {
  const command = matchKey(e, options)
  if (command === null) return null
  if (FIELD_NATIVE.has(command) && isTextEditTarget(e.target)) return null
  if (command === 'selectAll' && inside(e.target, `[${NATIVE_SELECT_ALL_ATTR}]`)) return null
  return NOT_IN_FIELDS.has(command) && isTextTarget(e.target) ? null : command
}

function matchKey(e: KeyLike, options: { presentation?: boolean }): CommandId | null {
  // AltGr is Ctrl+Alt on Windows; it types characters, it is no shortcut.
  if (e.altKey || e.metaKey) return null
  const target = e.target
  if (!e.ctrlKey && !FIELD_KEYS.has(e.key) && isTextTarget(target)) return null
  if (!e.ctrlKey && WIDGET_KEYS.has(e.key) && inside(target, WIDGET_SELECTOR)) return null
  // Delete removes the selected annotation, never something of a focused tab, tree or list.
  if (e.key === 'Delete' && inside(target, LIST_SELECTOR)) return null
  if (e.key === ' ' && inside(target, PRESSABLE_SELECTOR)) return null

  const bindings = options.presentation ? PRESENTATION_BINDINGS : BINDINGS
  const candidates = bindings.filter((b) => b.ctrl === e.ctrlKey)
  // The character decides first; Shift is part of typing it for "+" and "=".
  const exact = candidates.find((b) => b.shift === e.shiftKey && keyMatches(b, e))
  if (exact) return exact.command
  const fallback = fallbackKey(e)
  if (fallback === null) return null
  // A letter by position keeps its Shift (Ctrl+Shift+S on a Cyrillic or Greek
  // layout); a digit or a zoom key only counts unshifted.
  const letter = /^[A-Z]$/.test(fallback)
  if (!letter && e.shiftKey) return null
  return (
    candidates.find(
      (b) => (letter ? b.shift === e.shiftKey : !b.shift) && b.key.toLowerCase() === fallback.toLowerCase()
    )?.command ?? null
  )
}

/** A scroll the keyboard asks for: a line or a screen, down/right (1) or up/left (-1). */
export interface ScrollKey {
  axis: 'x' | 'y'
  unit: 'line' | 'page'
  dir: 1 | -1
}

const SCROLL_KEYS: Record<string, ScrollKey> = {
  PageDown: { axis: 'y', unit: 'page', dir: 1 },
  PageUp: { axis: 'y', unit: 'page', dir: -1 },
  ArrowDown: { axis: 'y', unit: 'line', dir: 1 },
  ArrowUp: { axis: 'y', unit: 'line', dir: -1 },
  ArrowRight: { axis: 'x', unit: 'line', dir: 1 },
  ArrowLeft: { axis: 'x', unit: 'line', dir: -1 }
}

/**
 * The scroll a key stands for when the browser scrolls with it (PageUp/Down,
 * the arrows, Space and Shift+Space), or null. Not while the focus is in a
 * field (typing scrolls nothing), in a menu, tab list, tree or list (their
 * own keys), or on a button (Space presses it); not with Ctrl or Alt, nor
 * with Shift on an arrow (it extends a selection).
 */
export function matchScrollKey(e: KeyLike): ScrollKey | null {
  if (e.ctrlKey || e.altKey || e.metaKey || isTextTarget(e.target)) return null
  if (e.key === ' ') {
    if (inside(e.target, PRESSABLE_SELECTOR)) return null
    return { axis: 'y', unit: 'page', dir: e.shiftKey ? -1 : 1 }
  }
  const scroll = SCROLL_KEYS[e.key]
  if (!scroll || e.shiftKey || inside(e.target, LIST_SELECTOR)) return null
  return scroll
}

/** The keys of the page organizer (the sidebar's thumbnails). */
export type OrganizerKey =
  | 'deletePages'
  | 'selectAllPages'
  | 'focusPrev'
  | 'focusNext'
  | 'focusFirst'
  | 'focusLast'
  | 'movePagesUp'
  | 'movePagesDown'

/**
 * Up/Down and Home/End go through the list (Shift extends the selection);
 * Ctrl+Up/Down move the selected pages one place. A scattered selection
 * (pages 2 and 5, say) is gathered by that move: the pages end up side by
 * side, before the first one (Up) or after the last one (Down). That is
 * intended, as when they are dragged.
 */
const ORGANIZER_ARROWS: Record<string, [OrganizerKey, OrganizerKey | null]> = {
  ArrowUp: ['focusPrev', 'movePagesUp'],
  ArrowDown: ['focusNext', 'movePagesDown'],
  Home: ['focusFirst', null],
  End: ['focusLast', null]
}

/**
 * Delete (removes the selected pages), Ctrl+A (selects every page), the
 * list's own Up/Down/Home/End (Shift too: the caller reads it) and
 * Ctrl+Up/Down (move the selected pages one place), or null. The organizer
 * asks only for the keys pressed while the focus is in it, so these never
 * reach the document or the viewer; a field being typed into keeps them.
 */
export function matchOrganizerKey(e: KeyLike): OrganizerKey | null {
  if (e.altKey || e.metaKey || isTextTarget(e.target)) return null
  const arrow = ORGANIZER_ARROWS[e.key]
  if (arrow) return e.ctrlKey ? (e.shiftKey ? null : arrow[1]) : arrow[0]
  if (e.key === 'Delete') return e.ctrlKey || e.shiftKey ? null : 'deletePages'
  if (!e.ctrlKey || e.shiftKey) return null
  return e.key.toLowerCase() === 'a' || fallbackKey(e) === 'A' ? 'selectAllPages' : null
}

/** The arrow keys and the screen direction each one moves a selected annotation. */
const NUDGE_KEYS: Record<string, { dx: number; dy: number }> = {
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 }
}

/** How much further Shift moves a selected annotation. */
const NUDGE_SHIFT = 10

/**
 * The screen vector (in steps of 1 pt, 10 with Shift) an arrow key moves a
 * selected annotation by, or null: another key, a modifier other than
 * Shift, or the focus in a text field, a menu, a tab list or a tree, which
 * keep their arrows. The caller decides whether anything is selected; when
 * not, the arrow is left to the shortcuts (paging, scrolling).
 */
export function matchNudge(e: KeyLike): { dx: number; dy: number } | null {
  const dir = NUDGE_KEYS[e.key]
  if (!dir || e.ctrlKey || e.altKey || e.metaKey) return null
  if (isTextTarget(e.target) || inside(e.target, LIST_SELECTOR)) return null
  const k = e.shiftKey ? NUDGE_SHIFT : 1
  return { dx: dir.dx * k, dy: dir.dy * k }
}

/** The commands as the settings list them, group by group; each command is in one group. */
export const SHORTCUT_GROUPS: { id: string; commands: CommandId[] }[] = [
  { id: 'file', commands: ['open', 'save', 'saveAs', 'print'] },
  { id: 'view', commands: ['zoomIn', 'zoomOut', 'zoomReset', 'fitPage', 'fitWidth', 'rotateView', 'toggleSidebar'] },
  { id: 'navigation', commands: ['nextPage', 'prevPage', 'firstPage', 'lastPage', 'goToPage', 'find', 'addBookmark'] },
  { id: 'editing', commands: ['undo', 'redo', 'selectAll', 'deleteSelection'] },
  {
    id: 'window',
    commands: ['nextTab', 'prevTab', 'closeTab', 'fullscreen', 'presentation', 'exitFullscreen', 'settings']
  },
  { id: 'reading', commands: ['readAloud', 'readAloudPause', 'readAloudStop'] },
  { id: 'help', commands: ['help'] }
]

/** Keys of the table whose name the user reads in their language ("Entf", "Pos1"), by their i18n key. */
const KEY_LABELS: Record<string, string> = {
  Escape: 'keys.escape',
  Delete: 'keys.delete',
  Home: 'keys.home',
  End: 'keys.end',
  PageUp: 'keys.pageUp',
  PageDown: 'keys.pageDown',
  ArrowLeft: 'keys.arrowLeft',
  ArrowRight: 'keys.arrowRight',
  NumpadAdd: 'keys.numpadAdd',
  NumpadSubtract: 'keys.numpadSubtract'
}

/**
 * A binding of the table as the keys the user presses, each as they read
 * it: "Ctrl+Shift+Tab" is ["Strg", "Umschalt", "Tab"] in German, "Ctrl++"
 * is ["Ctrl", "+"]. Characters, Tab and the F keys are as they are. `t` is
 * i18next's.
 */
export function shortcutLabel(binding: string, t: (key: string) => string): string[] {
  const { ctrl, shift, key } = parseKeys(binding)
  const name = KEY_LABELS[key]
  return [...(ctrl ? [t('keys.ctrl')] : []), ...(shift ? [t('keys.shift')] : []), name ? t(name) : key]
}

/** The first binding of a command as the user reads it: "Strg+R" in German. */
export function formatShortcut(command: CommandId, t: (key: string) => string): string {
  return shortcutLabel(SHORTCUTS[command][0], t).join('+')
}
