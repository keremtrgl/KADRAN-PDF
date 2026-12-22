// Caps how often the app's window is brought back after a crash, so a page
// that crashes as soon as it loads its tabs cannot loop for ever. Free of
// Electron so it can be unit tested.

export interface CrashLimiter {
  /** True when one more recovery is allowed now; an allowed one is counted. */
  allow(): boolean
}

/** At most `max` recoveries in any `windowMs`; a refused one is not counted. */
export function createCrashLimiter({
  max,
  windowMs,
  now
}: {
  max: number
  windowMs: number
  now(): number
}): CrashLimiter {
  let times: number[] = []
  return {
    allow() {
      const t = now()
      times = times.filter((at) => t - at < windowMs)
      if (times.length >= max) return false
      times.push(t)
      return true
    }
  }
}
