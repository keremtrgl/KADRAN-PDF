// Sizes and shares as the chosen language writes them.
import type { Lang } from '../../src/shared/lang'
import type { SetupMode } from './api'

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const

/** One decimal under ten of a unit ("1,2 GB"), none above ("555 MB"). */
const digitsFor = (unit: number, value: number): number => (unit > 0 && value < 10 ? 1 : 0)

const rounded = (value: number, digits: number): number => Number(value.toFixed(digits))

/** A size counted in 1024s: "555 MB", "1,2 GB" (tr), "1.2 GB" (en), "1,2 Go" (fr). */
export function formatBytes(bytes: number, lang: Lang): string {
  let value = Math.max(0, bytes)
  let unit = 0
  while (unit < UNITS.length - 1 && rounded(value, digitsFor(unit, value)) >= 1024) {
    value /= 1024
    unit++
  }
  return new Intl.NumberFormat(lang, {
    style: 'unit',
    unit: UNITS[unit],
    unitDisplay: 'short',
    maximumFractionDigits: digitsFor(unit, value)
  }).format(value)
}

/** A share in whole percent, never rounded up to 100 before it is done: "25%", "%25" (tr). */
export function formatPercent(fraction: number, lang: Lang): string {
  const whole = Math.floor(Math.min(Math.max(fraction, 0), 1) * 100) / 100
  return new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(whole)
}

/**
 * The free space the engine asks for: a tenth more than the program, and
 * room for two copies when a new one replaces the old.
 */
export function requiredBytes(installedSize: number, mode: SetupMode): number {
  // In tenths, so 1000 bytes need 1100, not 1100.0000000000002 rounded up.
  return Math.ceil((installedSize * (mode === 'install' ? 11 : 21)) / 10)
}
