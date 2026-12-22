// Which editing tool is active and what is selected, shared by the tools
// panel, the annotation layer and the keyboard commands. Also what the tools
// start with (colours, width, font size), remembered in the settings.
import { useEffect } from 'react'
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { INK_COLORS, MARKUP_COLORS } from '../../shared/palette'
import type { ToolDefaults } from '../../shared/settings-schema'
import type { AnnotId, Rgb } from '../engine/types'
import { setSettings, useSettings } from '../state/settings'

export type ToolId =
  | 'select'
  | 'highlight'
  | 'underline'
  | 'strikeout'
  | 'note'
  | 'freetext'
  | 'pen'
  | 'eraser'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'signature'
  | 'image'

/** One selected annotation; its id is only good for the document's current epoch. */
export interface Selection {
  docId: string
  page: number
  id: AnnotId
}

/** An image waiting to be placed (signature, stamp). Size in pixels. */
export interface PendingImage {
  bytes: Uint8Array
  width: number
  height: number
}

export interface ToolState {
  panelOpen: boolean
  tool: ToolId
  selection: Selection | null
  pendingImage: PendingImage | null
  /**
   * What the tools start with: the stored ones, followed whenever they
   * change in the settings store. A pick that could not be saved stays for
   * this session.
   */
  defaults: ToolDefaults
  /** The tool put aside while the active document may not be annotated (see `setAnnotatable`). */
  heldTool: ToolId | null
  /** Closing the panel goes back to the select tool (and drops a pending image). */
  setPanelOpen(open: boolean): void
  /** Picking a tool drops the selection, a pending image and any tool put aside. */
  setTool(tool: ToolId): void
  select(sel: Selection | null): void
  setPendingImage(img: PendingImage | null): void
  /**
   * Whether the active document may be annotated. When it may not, the
   * tool goes back to select and the one in use is put aside; it comes back
   * when a document that may be annotated is active again.
   */
  setAnnotatable(ok: boolean): void
  /** Changes what a tool starts with and saves it in the settings at once. */
  setDefault<K extends keyof ToolDefaults>(k: K, v: ToolDefaults[K]): void
  /** The colour a new annotation of `tool` gets: highlight and note have their own, the rest share the ink colour. */
  colorFor(tool: ToolId): Rgb
}

/** The tools' writes of their defaults that main has not answered yet, oldest first. */
const pending: ToolDefaults[] = []

export const useTools: UseBoundStore<StoreApi<ToolState>> = create<ToolState>()((set, get) => ({
  panelOpen: false,
  tool: 'select',
  selection: null,
  pendingImage: null,
  defaults: { ...useSettings.getState().settings.toolDefaults },
  heldTool: null,
  setPanelOpen: (panelOpen) => {
    if (panelOpen) set({ panelOpen })
    else if (get().tool === 'select') set({ panelOpen, heldTool: null })
    else set({ panelOpen, tool: 'select', selection: null, heldTool: null, pendingImage: null })
  },
  setTool: (tool) => set({ tool, selection: null, heldTool: null, pendingImage: null }),
  select: (selection) => set({ selection }),
  setPendingImage: (pendingImage) => set({ pendingImage }),
  setAnnotatable: (ok) => {
    const { tool, heldTool } = get()
    if (!ok && tool !== 'select') set({ tool: 'select', selection: null, heldTool: tool })
    else if (ok && heldTool !== null) set({ tool: heldTool, selection: null, heldTool: null })
  },
  setDefault: (k, v) => {
    const toolDefaults = { ...get().defaults, [k]: v }
    set({ defaults: toolDefaults })
    // settings.json is tiny: every change is written straight away, so none waits to be lost.
    pending.push(toolDefaults)
    void setSettings({ toolDefaults }).finally(() => pending.splice(pending.indexOf(toolDefaults), 1))
  },
  colorFor: (tool) => {
    const { defaults } = get()
    const c =
      tool === 'highlight'
        ? MARKUP_COLORS[defaults.highlight]
        : tool === 'note'
          ? MARKUP_COLORS[defaults.note]
          : INK_COLORS[defaults.ink]
    return [c[0], c[1], c[2]]
  }
}))

function sameDefaults(a: ToolDefaults, b: ToolDefaults): boolean {
  return (Object.keys(a) as (keyof ToolDefaults)[]).every((key) => a[key] === b[key])
}

/**
 * The tools follow the stored defaults when they change (a reset, a change
 * in the settings), also while their own writes are on their way. Only the
 * answer to one of their own writes that a later pick overtook is not
 * taken: a quick second pick must not be undone by the first one's answer.
 * A write main could not save answers the stored defaults unchanged, so the
 * pick stays for this session.
 */
useSettings.subscribe(({ settings }, { settings: before }) => {
  const stored = settings.toolDefaults
  if (sameDefaults(stored, before.toolDefaults)) return
  const latest = pending[pending.length - 1]
  const overtaken = pending.some((sent) => sent !== latest && sameDefaults(sent, stored)) && !sameDefaults(latest, stored)
  if (!overtaken) useTools.setState({ defaults: { ...stored } })
})

/** The selected annotation whose text is open for typing, if any (see `keepThroughSave`). */
let typing: Selection | null = null

/**
 * While the text of the selected annotation is open for typing (its comment
 * box, a text box), a save does not drop the selection: the annotation's
 * layer finds it again in the saved document. Returns the end of it.
 */
export function keepThroughSave(selection: Selection): () => void {
  typing = selection
  return () => {
    if (typing === selection) typing = null
  }
}

/**
 * Drops the selected annotation of `docId` when its page and id may no
 * longer hold: after a rebase (`epoch`: ids may have changed; but see
 * `keepThroughSave`), after the pages moved, went or came (`allRev`: its
 * page may be another page now), and when the caller (the viewer) goes.
 */
export function useSelectionReset(docId: string, epoch: number, allRev: number): void {
  useEffect(
    () => () => {
      const { selection, select } = useTools.getState()
      if (selection?.docId === docId) select(null)
    },
    [docId, allRev]
  )
  useEffect(
    () => () => {
      const { selection, select } = useTools.getState()
      if (selection?.docId !== docId) return
      if (typing?.docId === docId && typing.page === selection.page && typing.id === selection.id) return
      select(null)
    },
    [docId, epoch]
  )
}