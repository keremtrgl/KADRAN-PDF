// The keys that scroll (PageUp/Down, the arrows, Space) scroll the document
// also where the browser would scroll nothing: the focus is on the document
// area around the viewer, on the page body or on a toolbar button, none of
// which sits inside the viewer's scrolling element.
import type { ScrollKey } from '../shortcuts'

/** A line of the arrow keys, in CSS pixels (Chromium's). */
export const LINE_STEP = 40

/** Chromium's screen step: 87.5 % of the view, at least the view less a line. */
function pageStep(size: number): number {
  return Math.max(size * 0.875, size - LINE_STEP)
}

/**
 * True when an element around `target` scrolls that way itself, so the
 * browser moves it with the key: a panel, a list, the viewer when the focus
 * is inside it.
 */
export function scrollsNatively(target: EventTarget | null, axis: ScrollKey['axis']): boolean {
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (el === document.documentElement || el === document.body) continue
    const overflow = getComputedStyle(el)[axis === 'y' ? 'overflowY' : 'overflowX']
    if (overflow !== 'auto' && overflow !== 'scroll' && overflow !== 'overlay') continue
    const room = axis === 'y' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth
    if (room > 0) return true
  }
  return false
}

/** Scrolls the viewer's scrolling element `root` as the key asks. */
export function scrollByKey(root: HTMLElement, key: ScrollKey): void {
  const size = key.axis === 'y' ? root.clientHeight : root.clientWidth
  const step = (key.unit === 'page' ? pageStep(size) : LINE_STEP) * key.dir
  root.scrollBy(key.axis === 'y' ? { top: step, behavior: 'instant' } : { left: step, behavior: 'instant' })
}
