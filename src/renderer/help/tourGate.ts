// When the first-run tour is shown, and what ending it remembers.

export interface TourGate {
  tourSeen: boolean
  /** The unsaved edits found at start were looked for. */
  recoveryChecked: boolean
  /** A question is open: recovery offers, unsaved changes, a save problem or a password. */
  questionOpen: boolean
}

/** True when the tour opens by itself: never seen, and nothing else is asking something. */
export function tourDue({ tourSeen, recoveryChecked, questionOpen }: TourGate): boolean {
  return !tourSeen && recoveryChecked && !questionOpen
}

/**
 * Called when the tour ends (Skip, Esc, Finish). A tour that opened by
 * itself is remembered; one the help menu opened is not, for it never
 * looked at the setting.
 */
export function endTour(fromMenu: boolean, remember: () => void): void {
  if (!fromMenu) remember()
}
