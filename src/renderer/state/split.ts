// Two documents side by side: which tab is shown in which pane. One of the
// two is always the active tab. Pure reducers plus the app's one store; the
// pair is never saved (a restart shows one document again).
import { create, type StoreApi, type UseBoundStore } from 'zustand'

export interface SplitPair {
  left: string
  right: string
}

export const useSplit: UseBoundStore<StoreApi<{ pair: SplitPair | null }>> = create<{ pair: SplitPair | null }>()(
  () => ({ pair: null })
)

/** Shows `otherId` beside the active tab, which goes on the left. A tab cannot sit beside itself. */
export function openSplit(activeId: string, otherId: string): void {
  if (activeId === otherId) return
  useSplit.setState({ pair: { left: activeId, right: otherId } })
}

export function closeSplit(): void {
  useSplit.setState({ pair: null })
}

/** The two documents change sides. */
export function swapSplit(): void {
  const { pair } = useSplit.getState()
  if (pair) useSplit.setState({ pair: { left: pair.right, right: pair.left } })
}

/** The tab `newId` is about to take the place of `id` (TabsState.replace): it takes its pane too. */
export function replaceInSplit(id: string, newId: string): void {
  const { pair } = useSplit.getState()
  if (pair?.left === id) useSplit.setState({ pair: { ...pair, left: newId } })
  else if (pair?.right === id) useSplit.setState({ pair: { ...pair, right: newId } })
}

/** The active tab changed: a tab that is in neither pane takes the pane of the tab that was active. */
export function splitAfterActivate(
  pair: SplitPair | null,
  prevActive: string | null,
  nextActive: string | null
): SplitPair | null {
  if (!pair || nextActive === null || pair.left === pair.right) return null
  if (nextActive === pair.left || nextActive === pair.right) return pair
  if (prevActive === pair.left) return { left: nextActive, right: pair.right }
  if (prevActive === pair.right) return { left: pair.left, right: nextActive }
  // The active tab was in neither pane: there is no active pane to replace.
  return null
}

/** Null when the tab of either pane was closed or cannot be shown there any more (not in `readyIds`). */
export function splitAfterTabs(pair: SplitPair | null, readyIds: ReadonlySet<string>): SplitPair | null {
  if (!pair || pair.left === pair.right) return null
  return readyIds.has(pair.left) && readyIds.has(pair.right) ? pair : null
}

/**
 * The pane's tab that is still open when the other pane's tab was closed:
 * it stays on screen once the split ends. Null when both are open, or both gone.
 */
export function splitSurvivor(pair: SplitPair, openIds: ReadonlySet<string>): string | null {
  const left = openIds.has(pair.left)
  const right = openIds.has(pair.right)
  if (left === right) return null
  return left ? pair.left : pair.right
}
