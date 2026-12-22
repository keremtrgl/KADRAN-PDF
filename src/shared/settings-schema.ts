import { bool, oneOf, THEMES, validateLanguage, type Theme } from '@kadran/settings/core/schema'
import type { PrintParts } from '@kadran/pdf-engine/core/limits'
import type { ViewMode, ZoomSetting } from '@kadran/viewer/ui/layout'
import type { Lang } from './lang'
import {
  FONT_SIZES,
  INK_COLORS,
  MARKUP_COLORS,
  PEN_WIDTHS,
  type FontSize,
  type InkColorId,
  type MarkupColorId,
  type PenWidth
} from './palette'
import { isRecord } from './util'
import {
  DEFAULT_PRINT_SETTINGS,
  MAX_PRINT_PERCENT,
  MAX_PRINTER_NAME,
  MIN_PRINT_PERCENT,
  validatePrint,
  type PrintSettings
} from '@kadran/print/core/settings'

export type { ViewMode, ZoomSetting }
export type { Theme }

/** What the annotation tools start with; the tools panel changes and remembers them. */
export interface ToolDefaults {
  highlight: MarkupColorId
  note: MarkupColorId
  /** Underline, strike-out, pen, shapes and text boxes. */
  ink: InkColorId
  penWidth: PenWidth
  fontSize: FontSize
}

// What is printed (`all`, `document`, `forms`) moved to the shared pdf-engine package.
export type { PrintParts }

// The print choices (`print`), their limits and their validator moved to the shared print package.
export type { PrintSettings }
export { MAX_PRINTER_NAME, MIN_PRINT_PERCENT, MAX_PRINT_PERCENT }

/** The longest author name kept, in characters. */
export const MAX_AUTHOR_NAME = 100

export type ReadingMode = 'normal' | 'night' | 'sepia' | 'contrast'
export type ContrastColors = 'yellow-on-black' | 'white-on-black' | 'black-on-white'

export interface SpeechSettings {
  /** 'onecore:<Id>' or 'web:<voiceURI>'; null: chosen by the document's language. At most MAX_VOICE_ID characters, no control characters. */
  voice: string | null
  /** MIN_SPEECH_RATE..MAX_SPEECH_RATE */
  rate: number
}

export const MIN_SPEECH_RATE = 0.5
export const MAX_SPEECH_RATE = 2
export const MAX_VOICE_ID = 512

export interface Settings {
  language: Lang | null
  theme: Theme
  restoreTabs: boolean
  defaultZoom: ZoomSetting
  defaultViewMode: ViewMode
  showSidebar: boolean
  checkUpdates: boolean
  /** Written into the annotations the user makes; '' means the system's user name. */
  authorName: string
  toolDefaults: ToolDefaults
  /** Unsaved edits are logged in the profile and offered back after a crash (never for encrypted files). */
  autoRecovery: boolean
  print: PrintSettings
  /** `in-place`: Ctrl+S writes over the file; `save-as`: Ctrl+S always asks where. */
  saveMode: 'in-place' | 'save-as'
  /** Always `instant` while Windows asks for fewer animations. */
  scrollBehavior: 'instant' | 'smooth'
  readingMode: ReadingMode
  /** The palette of the `contrast` reading mode. */
  contrastColors: ContrastColors
  /**
   * The settings merge is shallow: a change to `rate` or `voice` must send the
   * whole object, `{ speech: { ...current, rate } }`, or the other field is lost.
   */
  speech: SpeechSettings
  /** The first-run tour has been shown (or skipped). */
  tourSeen: boolean
}

export const MIN_ZOOM_PERCENT = 10
export const MAX_ZOOM_PERCENT = 800

const VIEW_MODES: readonly ViewMode[] = ['single', 'continuous', 'two-page']
const SAVE_MODES: readonly Settings['saveMode'][] = ['in-place', 'save-as']
const SCROLL_BEHAVIORS: readonly Settings['scrollBehavior'][] = ['instant', 'smooth']
const READING_MODES: readonly ReadingMode[] = ['normal', 'night', 'sepia', 'contrast']
const CONTRAST_COLORS: readonly ContrastColors[] = ['yellow-on-black', 'white-on-black', 'black-on-white']

export const DEFAULT_SETTINGS: Settings = {
  language: null,
  theme: 'system',
  restoreTabs: true,
  defaultZoom: { mode: 'fit-width' },
  defaultViewMode: 'continuous',
  showSidebar: true,
  checkUpdates: true,
  authorName: '',
  toolDefaults: { highlight: 'yellow', note: 'yellow', ink: 'blue', penWidth: 2, fontSize: 12 },
  autoRecovery: true,
  print: DEFAULT_PRINT_SETTINGS,
  saveMode: 'in-place',
  scrollBehavior: 'instant',
  readingMode: 'normal',
  contrastColors: 'yellow-on-black',
  speech: { voice: null, rate: 1 },
  tourSeen: false
}

const MARKUP_IDS = Object.keys(MARKUP_COLORS) as MarkupColorId[]
const INK_IDS = Object.keys(INK_COLORS) as InkColorId[]

/** At most MAX_AUTHOR_NAME characters, never cutting one in half. */
export function capAuthorName(name: string): string {
  const chars = Array.from(name)
  return chars.length > MAX_AUTHOR_NAME ? chars.slice(0, MAX_AUTHOR_NAME).join('') : name
}

/** A capped author name; '' for anything but text. */
function validateAuthor(x: unknown): string {
  return typeof x === 'string' ? capAuthorName(x) : ''
}

function validateToolDefaults(x: unknown): ToolDefaults {
  const input = isRecord(x) ? x : {}
  const d = DEFAULT_SETTINGS.toolDefaults
  return {
    highlight: oneOf(MARKUP_IDS, input.highlight, d.highlight),
    note: oneOf(MARKUP_IDS, input.note, d.note),
    ink: oneOf(INK_IDS, input.ink, d.ink),
    penWidth: oneOf(PEN_WIDTHS, input.penWidth, d.penWidth),
    fontSize: oneOf(FONT_SIZES, input.fontSize, d.fontSize)
  }
}

function validateZoom(x: unknown): ZoomSetting {
  if (isRecord(x)) {
    if (x.mode === 'fit-page' || x.mode === 'fit-width') return { mode: x.mode }
    if (x.mode === 'percent' && typeof x.value === 'number' && Number.isFinite(x.value)) {
      return {
        mode: 'percent',
        value: Math.min(MAX_ZOOM_PERCENT, Math.max(MIN_ZOOM_PERCENT, x.value))
      }
    }
  }
  return { ...DEFAULT_SETTINGS.defaultZoom }
}

/** C0 and C1 control characters. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/

/** A voice id of 1..MAX_VOICE_ID characters without control characters; null otherwise. */
function validateVoice(x: unknown): string | null {
  return typeof x === 'string' && x.length >= 1 && x.length <= MAX_VOICE_ID && !CONTROL.test(x) ? x : null
}

function validateSpeech(x: unknown): SpeechSettings {
  const input = isRecord(x) ? x : {}
  const rate = input.rate
  return {
    voice: validateVoice(input.voice),
    rate:
      typeof rate === 'number' && Number.isFinite(rate)
        ? Math.min(MAX_SPEECH_RATE, Math.max(MIN_SPEECH_RATE, rate))
        : DEFAULT_SETTINGS.speech.rate
  }
}

/**
 * Builds a complete, fresh Settings object from untrusted input: unknown
 * fields are dropped and invalid fields fall back to their defaults.
 */
export function validateSettings(x: unknown): Settings {
  const input = isRecord(x) ? x : {}
  return {
    language: validateLanguage(input.language),
    theme: oneOf(THEMES, input.theme, DEFAULT_SETTINGS.theme),
    restoreTabs: bool(input.restoreTabs, DEFAULT_SETTINGS.restoreTabs),
    defaultZoom: validateZoom(input.defaultZoom),
    defaultViewMode: oneOf(VIEW_MODES, input.defaultViewMode, DEFAULT_SETTINGS.defaultViewMode),
    showSidebar: bool(input.showSidebar, DEFAULT_SETTINGS.showSidebar),
    checkUpdates: bool(input.checkUpdates, DEFAULT_SETTINGS.checkUpdates),
    authorName: validateAuthor(input.authorName),
    toolDefaults: validateToolDefaults(input.toolDefaults),
    autoRecovery: bool(input.autoRecovery, DEFAULT_SETTINGS.autoRecovery),
    print: validatePrint(input.print),
    saveMode: oneOf(SAVE_MODES, input.saveMode, DEFAULT_SETTINGS.saveMode),
    scrollBehavior: oneOf(SCROLL_BEHAVIORS, input.scrollBehavior, DEFAULT_SETTINGS.scrollBehavior),
    readingMode: oneOf(READING_MODES, input.readingMode, DEFAULT_SETTINGS.readingMode),
    contrastColors: oneOf(CONTRAST_COLORS, input.contrastColors, DEFAULT_SETTINGS.contrastColors),
    speech: validateSpeech(input.speech),
    tourSeen: input.tourSeen === true
  }
}
