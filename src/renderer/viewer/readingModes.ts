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

/** The canvas's CSS filter and the colour of a page that is not drawn yet. */
export function readingStyle(mode: ReadingMode, colors: ContrastColors): { filter: string; pageBackground: string } {
  switch (mode) {
    case 'night':
      return { filter: NIGHT_FILTER, pageBackground: '#1f1f1f' }
    case 'sepia':
      return { filter: 'url(#reading-sepia)', pageBackground: css(SEPIA.paper) }
    case 'contrast':
      return { filter: 'url(#reading-contrast)', pageBackground: css(CONTRAST[colors].paper) }
    default:
      return { filter: 'none', pageBackground: 'var(--page-bg)' }
  }
}
