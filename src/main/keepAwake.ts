/**
 * Long work in other processes (a conversion, a print job) keeps Windows
 * from sleeping while it runs, and its time limits start over when the
 * computer wakes (audit A10): sleep must not count as time the work took.
 * Free of Electron so it can be unit tested; index.ts wires it to
 * powerSaveBlocker ('prevent-app-suspension') and powerMonitor's `resume`.
 * Until then holds and wakes do nothing.
 */

/** Starts keeping the computer awake; answers what stops it. */
type Blocker = () => () => void

let blocker: Blocker | null = null
let holders = 0
let stop: (() => void) | null = null
const wakeListeners = new Set<() => void>()

/** Sets how the computer is kept awake (index.ts: powerSaveBlocker). */
export function initKeepAwake(start: Blocker): void {
  blocker = start
}

/**
 * Keeps the computer awake until the answer is called (once; later calls do
 * nothing). Holds are counted: it sleeps again once every one is let go.
 */
export function holdAwake(): () => void {
  holders++
  if (holders === 1 && blocker) {
    try {
      stop = blocker()
    } catch {
      stop = null
    }
  }
  let released = false
  return () => {
    if (released) return
    released = true
    holders--
    if (holders === 0 && stop) {
      const end = stop
      stop = null
      try {
        end()
      } catch {
        // Nothing to undo.
      }
    }
  }
}

/** How many holds there are now (for tests). */
export function awakeHolders(): number {
  return holders
}

/** Calls `listener` each time the computer wakes, until the answer is called. */
export function onWake(listener: () => void): () => void {
  wakeListeners.add(listener)
  return () => wakeListeners.delete(listener)
}

/** The computer woke from sleep (index.ts: powerMonitor `resume`). */
export function computerWoke(): void {
  for (const listener of [...wakeListeners]) {
    try {
      listener()
    } catch {
      console.error('A wake listener failed.')
    }
  }
}
