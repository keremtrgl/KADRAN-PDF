// The question about unsaved changes before the app's window closes or the
// app quits. Free of Electron so it can be unit tested; index.ts wires it to
// the window's 'close', 'query-session-end' and the app's 'before-quit'.
//
// The main process does not know the documents; the page does. So a close
// that would lose unsaved changes is held, and the page is asked (it shows
// its own dialog, saves if the user wants, and answers). Once the page says
// go on, the close is made again, and this time it is let through.
//
// The session and the recent list are saved (`saveForQuit`) only for a close
// that really goes through: a close that is held must leave them recording
// the tabs, which stay open (Plan 1, M10).
//
// A question nobody answers must not keep the window for ever, nor let it
// go without a word. Every request has an id, and only the answer to the
// latest one counts. A close asked for again after REASK_AFTER_MS sends the
// question again (it may have been lost); the page holds it (`hold`) while
// the user has a question in front of them. When the page let a repeated
// question go unheld for HOLD_GRACE_MS, a close after GIVE_UP_AFTER_MS asks
// the user directly (`confirmUnanswered`, a native dialog) whether to close
// anyway.
//
// A page that is not there to answer (it failed to draw, say) is answered
// for by its preload with CLOSE_UNATTENDED: the close goes on, but the
// recovery logs of its unsaved edits stay (`saveForQuit(false)`).
import { CLOSE_UNATTENDED, type CloseAnswer } from '../shared/ipc'

/** A close asked for again this long after the question sends it again. */
export const REASK_AFTER_MS = 10_000
/** After this long without an answer, a close may ask the user directly. */
export const GIVE_UP_AFTER_MS = 30_000
/** How long the page has to hold a question sent again. */
export const HOLD_GRACE_MS = 2_000

export interface CloseGuardDeps {
  /** True when a document of the page has unsaved changes. */
  hasDirty(): boolean
  /** The page is loaded and answering (index.ts `pageReady`). */
  pageAnswers(): boolean
  /** The print dialog is just opening (print.ts). */
  refusesToClose(): boolean
  /** Asks the page to resolve its unsaved documents; the answer carries `id`. */
  ask(id: number): void
  /**
   * Saves the session and recent list; only when the close really goes
   * through. `byPage`: the page said go on (its documents were saved, or the
   * user let them go), rather than nothing being asked or the user closing
   * past a page that did not answer.
   */
  saveForQuit(byPage: boolean): void
  closeWindow(): void
  quit(): void
  now(): number
  /**
   * Asks the user, without the page, whether to close although the page
   * does not answer and unsaved changes may be lost. Resolves true to close.
   */
  confirmUnanswered(): Promise<boolean>
  /**
   * A close that was asked for will not happen: the user cancelled, nothing
   * may close just now, or the page went away with the question open.
   * Whatever was to follow the close is off (main/uninstall.ts).
   */
  onStay?(): void
}

export interface CloseGuard {
  /** From the window's 'close' event. */
  onWindowClose(prevent: () => void): void
  /** From app 'before-quit'. */
  onBeforeQuit(prevent: () => void): void
  /**
   * From the window's 'query-session-end' (Windows is shutting down,
   * restarting or logging off): held and asked about like a quit. Nothing is
   * saved yet when it is let through: another program may still keep the
   * session going. The session's real end ('session-end') cannot be held.
   */
  onSessionEnding(prevent: () => void): void
  /**
   * The answer to request `id`: the page's true to go on (its documents are
   * saved, or the user lets them go) or false to stay; or `CLOSE_UNATTENDED`
   * from its preload, with no page there to answer: the close goes on, but
   * not as the page's answer (`saveForQuit(false)`).
   */
  answer(id: number, answer: CloseAnswer): void
  /** The page has request `id` in hand: the user is being asked. */
  hold(id: number): void
  /** The page went away (reload, crash): a question in flight is void. */
  reset(): void
}

interface Question {
  /** The id of the latest request sent for it. */
  id: number
  askedAt: number
  /** When the request was last sent again, and whether the page held it since. */
  resentAt: number | null
  held: boolean
  /** One of the requests held for it was a quit. */
  quitting: boolean
  /** The native dialog is open. */
  confirming: boolean
}

export function createCloseGuard(deps: CloseGuardDeps): CloseGuard {
  /** The page (or the user) said go on: the closes that follow are let through. */
  let approved = false
  /** That go-ahead was the page's answer. */
  let approvedByPage = false
  /** The page was asked and has not answered yet. */
  let question: Question | null = null
  let lastId = 0

  function send(q: Question): void {
    q.id = ++lastId
    deps.ask(q.id)
  }

  function go(quit: boolean, byPage: boolean): void {
    approved = true
    approvedByPage = byPage
    if (quit) deps.quit()
    else deps.closeWindow()
  }

  /** A close asked for again while the question is open. */
  function again(q: Question): void {
    const now = deps.now()
    if (q.confirming || now - q.askedAt < REASK_AFTER_MS) return
    const ignored = q.resentAt !== null && !q.held && now - q.resentAt >= HOLD_GRACE_MS
    if (ignored && now - q.askedAt >= GIVE_UP_AFTER_MS) {
      q.confirming = true
      deps.confirmUnanswered().then(
        (close) => {
          q.confirming = false
          // Answered by the page meanwhile, or the page went away: nothing to do.
          if (!close) deps.onStay?.()
          if (!close || question !== q) return
          question = null
          go(q.quitting, false)
        },
        () => {
          // The question could not be shown: the window stays.
          q.confirming = false
          deps.onStay?.()
        }
      )
      return
    }
    // One re-send at a time: while one waits for a hold, repeated closes
    // must not restart its clock, or the give-up above is never reached.
    if (q.resentAt !== null && !q.held) return
    q.resentAt = now
    q.held = false
    send(q)
  }

  /** Returns true when the request is let through. */
  function request(prevent: () => void, quit: boolean): boolean {
    // The print dialog is just opening on a window of the app: nothing may
    // close now, and nothing is asked. A discard that was given before is
    // void: whatever happens next is asked about again.
    if (deps.refusesToClose()) {
      approved = false
      approvedByPage = false
      prevent()
      deps.onStay?.()
      return false
    }
    if (approved) return true
    // A page that does not answer cannot be asked; its window goes.
    if (deps.hasDirty() && deps.pageAnswers()) {
      prevent()
      if (question) {
        question.quitting ||= quit
        again(question)
      } else {
        question = { id: 0, askedAt: deps.now(), resentAt: null, held: false, quitting: quit, confirming: false }
        send(question)
      }
      return false
    }
    return true
  }

  return {
    onWindowClose(prevent) {
      if (request(prevent, false)) deps.saveForQuit(approved && approvedByPage)
    },
    onBeforeQuit(prevent) {
      if (request(prevent, true)) deps.saveForQuit(approved && approvedByPage)
    },
    onSessionEnding(prevent) {
      request(prevent, true)
    },
    answer(id, answer) {
      // Only the answer to the latest request of the question in flight counts.
      const q = question
      if (!q || id !== q.id) return
      question = null
      if (answer === true) go(q.quitting, true)
      else if (answer === CLOSE_UNATTENDED) go(q.quitting, false)
      else deps.onStay?.()
    },
    hold(id) {
      if (question && id === question.id) question.held = true
    },
    reset() {
      // Not without a question: a window that closes for good loses its page too.
      if (question) deps.onStay?.()
      question = null
      approved = false
      approvedByPage = false
    }
  }
}
