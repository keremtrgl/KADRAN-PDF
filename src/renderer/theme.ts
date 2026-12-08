// Puts the theme setting on <html> as data-theme="light" | "dark", which the
// colour tokens in shared/ui/tokens.css hang on; and follows Windows' wish
// for fewer animations.
import { useEffect, useState } from 'react'
import type { Theme } from '../shared/settings-schema'

/**
 * Applies `theme` to `root`. For 'system' the Windows colour scheme is
 * followed live. Returns a function that stops following it.
 */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): () => void {
  if (theme !== 'system') {
    root.dataset.theme = theme
    return () => {}
  }
  if (typeof window.matchMedia !== 'function') {
    root.dataset.theme = 'light'
    return () => {}
  }
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const update = (): void => {
    root.dataset.theme = query.matches ? 'dark' : 'light'
  }
  update()
  query.addEventListener('change', update)
  return () => query.removeEventListener('change', update)
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/** True while Windows asks for fewer animations ("Animation effects" off), followed live. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(REDUCED_MOTION)
    const onChange = (): void => setReduced(query.matches)
    onChange()
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return reduced
}
