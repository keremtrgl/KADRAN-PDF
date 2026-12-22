import { join } from 'node:path'
import { isRecord } from '../shared/util'
import { readJson, writeJsonAtomic } from './jsonStore'

/**
 * The app window's place, size and maximised state, kept from run to run in
 * `<userData>/window.json` (its own file: settings.json of 1.0.0 is left as
 * it is, and a profile without the file opens at DEFAULT_SIZE as 1.0.0 did).
 * The size and place are the window's normal bounds (those it comes back to
 * from maximised). A place is used only when a piece of the title bar is on
 * a screen that is connected now; otherwise Windows places the window.
 */
export interface WindowState {
  x: number
  y: number
  width: number
  height: number
  maximized: boolean
}

export const DEFAULT_SIZE = { width: 1280, height: 800 } as const
/** The window's smallest size (index.ts gives it as minWidth, minHeight). */
export const MIN_SIZE = { width: 640, height: 480 } as const
/** No screen is larger, nor further from the origin. */
const LIMIT = 100_000
/** How much of the title bar must be on a screen: this wide, this tall from the top. */
const GRIP_WIDTH = 100
const GRIP_HEIGHT = 30

const FILE = 'window.json'

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

const isWhole = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max

/** A window.json as it may be read; throws for anything else. */
export function validateWindowState(x: unknown): WindowState {
  if (!isRecord(x)) throw new Error('window.json must hold an object')
  const { x: left, y: top, width, height, maximized } = x
  if (!isWhole(left, -LIMIT, LIMIT) || !isWhole(top, -LIMIT, LIMIT)) throw new Error('bad place')
  if (!isWhole(width, 1, LIMIT) || !isWhole(height, 1, LIMIT)) throw new Error('bad size')
  return { x: left, y: top, width, height, maximized: maximized === true }
}

/** The saved state in `dir`, or null when there is none or it cannot be read. */
export function loadWindowState(dir: string): WindowState | null {
  try {
    return readJson<WindowState | null>(join(dir, FILE), null, validateWindowState)
  } catch {
    return null
  }
}

/** Saves the state in `dir`. A failure is logged, never thrown: the window is closing. */
export function saveWindowState(dir: string, state: WindowState): void {
  try {
    writeJsonAtomic(join(dir, FILE), validateWindowState(state))
  } catch (error) {
    console.error('Could not save the window size and place:', error)
  }
}

/** True when the rectangles share more than `w` by `h`. */
function overlaps(a: Rect, b: Rect, w: number, h: number): boolean {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return width >= w && height >= h
}

/**
 * The bounds the window opens with: the saved size (no larger than the
 * largest screen's work area), the saved place only when a piece of its
 * title bar is on one of `displays`, and whether to maximise it.
 */
export function placeWindow(
  saved: WindowState | null,
  displays: readonly { workArea: Rect }[]
): { x?: number; y?: number; width: number; height: number; maximized: boolean } {
  if (saved === null) return { ...DEFAULT_SIZE, maximized: false }
  const largest = displays.reduce(
    (best, { workArea }) => ({ width: Math.max(best.width, workArea.width), height: Math.max(best.height, workArea.height) }),
    { width: 0, height: 0 }
  )
  const width = Math.max(MIN_SIZE.width, largest.width > 0 ? Math.min(saved.width, largest.width) : saved.width)
  const height = Math.max(MIN_SIZE.height, largest.height > 0 ? Math.min(saved.height, largest.height) : saved.height)
  const grip: Rect = { x: saved.x, y: saved.y, width, height: GRIP_HEIGHT }
  const onScreen = displays.some(({ workArea }) => overlaps(grip, workArea, GRIP_WIDTH, GRIP_HEIGHT))
  return onScreen
    ? { x: saved.x, y: saved.y, width, height, maximized: saved.maximized }
    : { width, height, maximized: saved.maximized }
}
