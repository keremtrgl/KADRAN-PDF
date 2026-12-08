// Presentation mode: full screen, no bars, one page fitted to the screen.
// Leaving it puts the view mode, the zoom and the full screen back; the
// sidebar is only hidden meanwhile, so it comes back as it was.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ViewMode, ZoomSetting } from '../shared/settings-schema'
import type { Tab } from './state/tabs'

/** What presentation mode changed, to be put back when it ends. */
interface Presenting {
  tabId: string
  viewMode: ViewMode
  zoom: ZoomSetting
  /** Whether the window was in full screen before. */
  fullscreen: boolean
}

export interface PresentationDeps {
  /** The active tab when its document is open. */
  readyId: string | undefined
  /** The window's full screen, as the main process reports it. */
  fullscreen: boolean
  setFullscreen(on: boolean): void
  update(id: string, patch: Partial<Tab>): void
  /** Called as the presentation starts (the search bar closes). */
  onStart(): void
}

export interface Presentation {
  /** The tab being presented, or null. */
  tabId: string | null
  start(doc: Tab): void
  stop(): void
}

export function usePresentation({ readyId, fullscreen, setFullscreen, update, onStart }: PresentationDeps): Presentation {
  const [presenting, setPresenting] = useState<Presenting | null>(null)

  const start = (doc: Tab): void => {
    setPresenting({ tabId: doc.id, viewMode: doc.viewMode, zoom: doc.zoom, fullscreen })
    update(doc.id, { viewMode: 'single', zoom: { mode: 'fit-page' } })
    onStart()
    setFullscreen(true)
  }

  const stop = useCallback((): void => {
    if (!presenting) return
    setPresenting(null)
    update(presenting.tabId, { viewMode: presenting.viewMode, zoom: presenting.zoom })
    if (!presenting.fullscreen) setFullscreen(false)
  }, [presenting, update, setFullscreen])

  // Another tab became active (a file opened from outside), or the presented
  // one closed or failed: the presentation ends.
  useEffect(() => {
    if (presenting && presenting.tabId !== readyId) stop()
  }, [presenting, readyId, stop])

  // The window left full screen by other means: so does the presentation.
  // Only a change counts; entering full screen takes a moment.
  const wasFullscreen = useRef(fullscreen)
  useEffect(() => {
    const left = wasFullscreen.current && !fullscreen
    wasFullscreen.current = fullscreen
    if (left) stop()
  }, [fullscreen, stop])

  return { tabId: presenting?.tabId ?? null, start, stop }
}
