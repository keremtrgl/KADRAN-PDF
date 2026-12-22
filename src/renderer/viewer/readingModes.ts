// Reading modes: how the page canvases are tinted. Night is a CSS filter;
// sepia and high contrast map the page's brightness onto two colours (ink
// and paper) with an SVG filter (ReadingFilters.tsx). Only the canvases of
// the pages and thumbnails are filtered, never the layers on top of them.
import type { ContrastColors, ReadingMode } from '../../shared/settings-schema'

export interface Rgb {
  r: number
  g: number
  b: number
}

const rgb = (hex: number): Rgb => ({ r: (hex >> 16) & 255, g: (hex >> 8) & 255, b: hex & 255 })
const css = ({ r, g, b }: Rgb): string => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`

export const SEPIA: { ink: Rgb; paper: Rgb } = { ink: rgb(0x5b4636), paper: rgb(0xf4ecd8) }

export const CONTRAST: Record<ContrastColors, { ink: Rgb; paper: Rgb }> = {
  // Ink first: the text is yellow, the page black.
  'yellow-on-black': { ink: rgb(0xffff00), paper: rgb(0x000000) },
  'white-on-black': { ink: rgb(0xffffff), paper: rgb(0x000000) },
  'black-on-white': { ink: rgb(0x000000), paper: rgb(0xffffff) }
}

/** Inverts the brightness and turns the hues back: white is #1f1f1f, black light grey, pictures keep their colours. */
export const NIGHT_FILTER = 'invert(0.88) hue-rotate(180deg)'

/** `<feColorMatrix type="matrix">` values (20 numbers): brightness 1 becomes `paper`, 0 becomes `ink`. */
export function duotoneMatrix(ink: Rgb, paper: Rgb): string {
  const channels: [number, number][] = [
    [ink.r, paper.r],
    [ink.g, paper.g],
    [ink.b, paper.b]
  ]
  const row = ([from, to]: [number, number]): number[] => {
    const k = (to - from) / 255
    return [0.2126 * k, 0.7152 * k, 0.0722 * k, 0, from / 255]
  }
  const values = [...channels.flatMap(row), 0, 0, 0, 1, 0]
  return values.map((v) => String(Number(v.toFixed(6)))).join(' ')
}

/**
 * The colour of the marks on a page (search matches, the sentence read
 * aloud): their frame and, lighter, their fill. Each is at least 3:1 against
 * the page of its mode (the layers on top are never filtered, so the accent
 * colour alone was faint on a night or high-contrast page).
 */
const MARK = {
  /** On white or sepia paper: a dark blue. */
  light: '#1a5fb4',
  /** On the night page: a light blue. */
  night: '#8ab4f8',
  /** On a black high-contrast page: cyan, unlike the yellow or white text. */
  black: '#00e5ff'
}

/** The canvas's CSS filter, the colour of a page that is not drawn yet and the colour of the marks on it. */
export function readingStyle(
  mode: ReadingMode,
  colors: ContrastColors
): { filter: string; pageBackground: string; mark: string } {
  switch (mode) {
    case 'night':
      return { filter: NIGHT_FILTER, pageBackground: '#1f1f1f', mark: MARK.night }
    case 'sepia':
      return { filter: 'url(#reading-sepia)', pageBackground: css(SEPIA.paper), mark: MARK.light }
    case 'contrast': {
      const { paper } = CONTRAST[colors]
      const black = paper.r + paper.g + paper.b < 384
      return { filter: 'url(#reading-contrast)', pageBackground: css(paper), mark: black ? MARK.black : MARK.light }
    }
    default:
      return { filter: 'none', pageBackground: 'var(--page-bg)', mark: MARK.light }
  }
}
