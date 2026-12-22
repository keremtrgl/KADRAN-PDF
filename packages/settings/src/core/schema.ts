// The parts of a settings schema every Kadran app shares: the theme, the
// language and the small checks an app's validateSettings is built from.
import { LANGS, type Lang } from '@kadran/i18n/core/lang'

export type Theme = 'light' | 'dark' | 'system'

export const THEMES: readonly Theme[] = ['light', 'dark', 'system']

/** `x` when it is one of `allowed`, otherwise `fallback`. */
export function oneOf<T extends string | number>(allowed: readonly T[], x: unknown, fallback: T): T {
  return allowed.includes(x as T) ? (x as T) : fallback
}

/** `x` when it is a boolean, otherwise `fallback`. */
export function bool(x: unknown, fallback: boolean): boolean {
  return typeof x === 'boolean' ? x : fallback
}

/** One of `supported` (every language by default); null (follow Windows) for anything else. */
export function validateLanguage(x: unknown, supported: readonly Lang[] = LANGS): Lang | null {
  return (supported as readonly unknown[]).includes(x) ? (x as Lang) : null
}
