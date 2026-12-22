// What the annotation tools share about edits: edits on their way to the
// engine, gestures that have begun but are not sent yet (a drag, a stroke,
// a text selection with a markup tool, arrow-key moves being collected),
// and how a failed edit is told to the user. No React components here, so
// the layer, the drawing tools and the markup hook all import it without a
// cycle.
import { create } from 'zustand'
import type { AnnotInfo, EditOp } from '../engine/types'
import { pageRev, type EditOutcome } from '../state/docModel'
import type { EditContextValue } from './EditContext'

/** Edits of each document the tools sent that the engine has not answered yet. */
const inFlight = new Map<string, number>()

/** Counts `edit` as on its way for the document until it is answered. */
export function track(docId: string, edit: Promise<EditOutcome>): Promise<EditOutcome> {
  inFlight.set(docId, (inFlight.get(docId) ?? 0) + 1)
  return edit.finally(() => {
    const left = (inFlight.get(docId) ?? 1) - 1
    if (left > 0) inFlight.set(docId, left)
    else inFlight.delete(docId)
  })
}

/** How many edits of the document are on their way. */
export const editsInFlight = (docId: string): number => inFlight.get(docId) ?? 0

let lastToken = 0
/** A number not given out before, to tell one sent edit from another. */
export const nextToken = (): number => ++lastToken

/** Tells the user about an edit that failed; one a save made stale, or of a closed document, is quietly dropped. */
export function report(ctx: EditContextValue, outcome: EditOutcome): void {
  if (!outcome.ok && outcome.reason !== 'stale' && outcome.reason !== 'gone') ctx.notify('annot.failed')
}

/** True when the edit was applied and changed something. */
export const changed = (outcome: EditOutcome): boolean =>
  outcome.ok && (outcome.result.pages.length > 0 || outcome.result.created.length > 0)

/**
 * Sends an edit of the document as the layers do: it counts as on its way
 * until the engine answers, and a failure is told to the user (one a save
 * made stale is quietly dropped).
 */
export function sendEdit(ctx: EditContextValue, docId: string, op: EditOp): Promise<EditOutcome> {
  const outcome = track(docId, ctx.model.edit(docId, op))
  void outcome.then((o) => report(ctx, o))
  return outcome
}

/** What `sendEditLater` tracks for an op that came to nothing; never shown. */
const EMPTY_STATE = { dirty: false, canUndo: false, canRedo: false, revision: 0, rewrite: false }

/** `sendEdit` for an op that is still being worked out (`DocModel.editLater`). */
export function sendEditLater(
  ctx: EditContextValue,
  docId: string,
  build: () => Promise<EditOp | null>
): Promise<EditOutcome | null> {
  const nothing: EditOutcome = { ok: true, result: { pages: [], created: [], state: EMPTY_STATE } }
  const outcome = ctx.model.editLater(docId, build)
  void track(docId, outcome.then((o) => o ?? nothing)).then((o) => report(ctx, o))
  return outcome
}

/** A save that ends before an edit's turn makes it stale; so many are waited for. */
const SAVES_WAITED_FOR = 5

/**
 * `sendEdit` for text the user typed: it is not lost when a save moves the
 * document on before its turn comes. `op` is sent as it is; made stale,
 * `again` gives it for the document as it is then (its ids may have
 * changed). Null when `again` has nothing to send.
 */
export async function sendAcrossSaves(
  ctx: EditContextValue,
  docId: string,
  op: EditOp | null,
  again: () => Promise<EditOp | null>
): Promise<EditOutcome | null> {
  let outcome: EditOutcome | null = op ? await sendEdit(ctx, docId, op) : { ok: false, reason: 'stale' }
  for (let i = 0; i < SAVES_WAITED_FOR && outcome && !outcome.ok && outcome.reason === 'stale'; i++) {
    outcome = await sendEditLater(ctx, docId, again)
  }
  return outcome
}

/** True when both are, by all a save keeps, the same annotation. */
const alike = (a: AnnotLikeness, b: AnnotLikeness): boolean =>
  a.kind === b.kind && a.author === b.author && a.bounds.every((v, i) => Math.abs(v - b.bounds[i]) < 1)

/** What an annotation is known by when a save gave it another id. */
export type AnnotLikeness = Pick<AnnotInfo, 'kind' | 'author' | 'bounds'>

/**
 * The annotation of `annots` that `was` is after a save (which may give the
 * annotations other ids, but keeps them and their order). `before`: the
 * page's annotations as they were with `was`, to tell those apart that lie
 * on each other; without it the last one is taken (the newest).
 */
export function afterSave(annots: AnnotInfo[], was: AnnotLikeness & { id?: string }, before?: AnnotInfo[]): AnnotInfo | undefined {
  const found = annots.filter((a) => alike(a, was))
  const at = before?.filter((a) => alike(a, was)).findIndex((a) => a.id === was.id) ?? -1
  return found[at] ?? found[found.length - 1]
}

/** Loads the page's annotations as they are now and finds `was` among them (see `afterSave`). */
export async function findAfterSave(
  ctx: EditContextValue,
  docId: string,
  page: number,
  was: AnnotLikeness & { id?: string },
  before?: AnnotInfo[]
): Promise<AnnotInfo | undefined> {
  const state = ctx.model.store.getState().docs[docId]
  if (!state) return undefined
  const version = `${state.epoch}:${pageRev(state, page)}`
  return afterSave(await ctx.renders.annots(docId, page, version, new AbortController().signal, () => true), was, before)
}

/** Commits of the gestures that are going on, with their document. */
const openGestures = new Map<() => void, string>()
/** Changes whenever a gesture begins or ends (see `subscribeOpenEdits`). */
const useOpenGestures = create<{ changes: number }>()(() => ({ changes: 0 }))

/**
 * Registers the commit of a gesture of `docId` that has begun (a drag, a
 * stroke, a text selection with a markup tool, arrow-key moves), or drops
 * it again with null. While it is registered the gesture counts as an open
 * edit (`hasOpenEdit`), and `commitGestures` ends it by calling `commit`
 * (text being typed is sent as far as it is; its box stays open).
 */
export function setOpenGesture(commit: () => void, docId: string | null): void {
  if (docId === null) {
    if (!openGestures.delete(commit)) return
  } else {
    if (openGestures.get(commit) === docId) return
    openGestures.set(commit, docId)
  }
  useOpenGestures.setState((s) => ({ changes: s.changes + 1 }))
}

/**
 * True while the user has begun an edit of the document that is not sent
 * yet. Such an edit counts as an unsaved change (closing asks), and
 * `commitGestures` sends it.
 */
export function hasOpenEdit(docId: string): boolean {
  for (const id of openGestures.values()) if (id === docId) return true
  return false
}

/** Calls `fn` whenever `hasOpenEdit` may have changed; returns an unsubscribe function. */
export function subscribeOpenEdits(fn: () => void): () => void {
  return useOpenGestures.subscribe(fn)
}

/**
 * Ends every gesture that is going on, sending its edit as it stands.
 * Called before a save starts, so these edits are queued before the save
 * and are not made against a document the save has moved on (whose ids
 * may differ).
 */
export function commitGestures(): void {
  for (const commit of [...openGestures.keys()]) commit()
}
