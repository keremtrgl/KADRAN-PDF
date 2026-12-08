// What the views need to show and change a document: the document model
// (which pages changed, unsaved changes, undo and redo) and the render queue.
// App.tsx provides it.
import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import { EMPTY_EDIT_STATE, type DocEditState, type DocModel } from '../state/docModel'
import { useSettings } from '../state/settings'
import type { RenderQueue } from '../viewer/renderQueue'

export interface EditContextValue {
  model: DocModel
  renders: RenderQueue
  /** Written into the annotations the user makes: the settings' author name, '' when not set. */
  author: string
  /** Shows a short message for the user, by its i18n key. */
  notify(key: string): void
}

export const EditContext = createContext<EditContextValue | null>(null)

/**
 * The context value App.tsx provides, null until the model is there. The
 * author follows the settings store, so a changed name is used by the next
 * annotation.
 *
 * The author is the settings' `authorName` only, '' while it is not set.
 * User decision (2026-11-15): the system's user name is never used in its
 * place, so no account name ends up in a shared PDF unasked.
 */
export function useEditContextValue(
  backend: { model: DocModel; renders: RenderQueue } | null,
  notify: (key: string) => void
): EditContextValue | null {
  const author = useSettings((state) => state.settings.authorName)
  const model = backend?.model
  const renders = backend?.renders
  return useMemo(
    () => (model && renders ? { model, renders, author, notify } : null),
    [model, renders, author, notify]
  )
}

const noSubscription = (): (() => void) => () => {}
const NO_DOCS: Record<string, DocEditState> = {}

/** Every document's edit state, kept up to date; empty while there is no model. */
export function useEditDocs(model: DocModel | undefined): Readonly<Record<string, DocEditState>> {
  return useSyncExternalStore(model ? model.store.subscribe : noSubscription, () =>
    model ? model.store.getState().docs : NO_DOCS
  )
}

/** The edit state of one document of the context's model (all clean without one). */
export function useDocEditState(docId: string): DocEditState {
  const model = useContext(EditContext)?.model
  return useEditDocs(model)[docId] ?? EMPTY_EDIT_STATE
}
