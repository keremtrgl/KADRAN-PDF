// Gets a Windows font to the engine before an overlay op names it: the main
// process reads the file (the page names only its id), and the engine keeps
// the bytes for every later op and replay.
import type { Api, OverlayFontId } from '../../shared/ipc'
import type { EngineClient } from '../engine/client'

export interface OverlayFontDeps {
  engine: Pick<EngineClient, 'addFont'>
  api: Pick<Api, 'fontsRead'>
}

/**
 * Per engine, what became of each font asked for: true once it is
 * registered there, false when Windows has no such file. Kept for the
 * session; a failure along the way is not kept, so it is tried again.
 */
const asked = new WeakMap<object, Map<OverlayFontId, Promise<boolean>>>()

/** Whether font `id` is registered with the engine, registering it first if need be. Never rejects. */
export function readyFont(id: OverlayFontId, deps: OverlayFontDeps): Promise<boolean> {
  let fonts = asked.get(deps.engine)
  if (!fonts) {
    fonts = new Map()
    asked.set(deps.engine, fonts)
  }
  const known = fonts.get(id)
  if (known) return known
  const all = fonts
  // Begins only once it is in the map, so that a failure can take it out.
  const ready = Promise.resolve().then(async (): Promise<boolean> => {
    try {
      const bytes = await deps.api.fontsRead(id)
      if (!bytes) return false
      await deps.engine.addFont(id, bytes)
      return true
    } catch (error) {
      console.error('The font could not be readied:', error)
      all.delete(id)
      return false
    }
  })
  fonts.set(id, ready)
  return ready
}
