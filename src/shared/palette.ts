// The colours annotations are written into the PDF with. Document data, not
// UI colours: the one exception to tokens.css, used only for colour swatches
// and annotation previews. Each channel is 0..1, as the engine takes them.

/** See-through markings: highlights and notes. */
export const MARKUP_COLORS = {
  yellow: [1, 0.89, 0.4],
  green: [0.62, 0.85, 0.55],
  blue: [0.56, 0.78, 0.95],
  pink: [0.96, 0.66, 0.78],
  orange: [0.98, 0.75, 0.47],
  purple: [0.78, 0.68, 0.93]
} as const

/** Lines and text: underline, strike-out, pen, shapes and free text. */
export const INK_COLORS = {
  black: [0.12, 0.12, 0.12],
  gray: [0.45, 0.45, 0.45],
  blue: [0.18, 0.37, 0.62],
  red: [0.75, 0.22, 0.17],
  green: [0.18, 0.49, 0.31],
  orange: [0.8, 0.45, 0.1]
} as const

export type MarkupColorId = keyof typeof MARKUP_COLORS
export type InkColorId = keyof typeof INK_COLORS

/** The pen and shape line widths offered, in PDF points. */
export const PEN_WIDTHS = [1, 2, 4, 8] as const
/** The text box font sizes offered, in PDF points. */
export const FONT_SIZES = [10, 12, 14, 18, 24] as const

export type PenWidth = (typeof PEN_WIDTHS)[number]
export type FontSize = (typeof FONT_SIZES)[number]

/** A colour as CSS: [1, 0.89, 0.4] is 'rgb(255, 227, 102)'. */
export function rgbToCss(c: readonly [number, number, number]): string {
  const channel = (v: number): number => Math.round(Math.max(0, Math.min(1, v)) * 255)
  return `rgb(${channel(c[0])}, ${channel(c[1])}, ${channel(c[2])})`
}

/** Roughly the same colour (what a PDF stores is rounded). */
export function sameColor(a: readonly number[] | null, b: readonly number[]): boolean {
  return a !== null && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.01)
}

/** The palette of an existing annotation's kind, as the swatches offer it: [name, colour] pairs. */
export function paletteFor(markup: boolean): [string, [number, number, number]][] {
  const colors = markup ? MARKUP_COLORS : INK_COLORS
  return Object.entries(colors).map(([name, c]) => [name, [c[0], c[1], c[2]]])
}
