// What each keyboard shortcut does. Pure: the app passes in its state and
// the actions to take, and learns whether the key was handled.
import type { ZoomSetting } from '../shared/settings-schema'
import type { Rotation } from './engine/types'
import type { CommandId } from './shortcuts'
import type { Tab } from './state/tabs'
import { stepPage, zoomStep } from './viewer/layout'

/** An end of the document: where Home and End go. */
export type Edge = 'start' | 'end'

export interface CommandContext {
  /** The active tab when its document is open. */
  doc: Tab | undefined
  /** The active document's zoom on screen (1 is 100 %), when known. */
  scale: number | null
  activeId: string | null
  presenting: boolean
  searchOpen: boolean
  fullscreen: boolean
  sidebarOpen: boolean
  open(): void
  closeTab(id: string): void
  nextTab(): void
  prevTab(): void
  find(): void
  /** Puts the focus in the toolbar's page number box, its number selected. */
  goToPage(): void
  /** Scrolls the document's view to its very beginning or end. */
  goToEdge(id: string, edge: Edge): void
  print(): void
  /** Changes the active document's view. */
  change(patch: Partial<Pick<Tab, 'currentPage' | 'zoom' | 'rotation'>>): void
  setFullscreen(on: boolean): void
  startPresentation(doc: Tab): void
  stopPresentation(): void
  closeSearch(): void
  setSidebarOpen(open: boolean): void
  /** Saves the tab's document to its file. */
  save(id: string): void
  /** Saves the tab's document to a file the user picks. */
  saveAs(id: string): void
  undo(id: string): void
  redo(id: string): void
  /**
   * Esc for the editing tools: goes back to the select tool, or drops the
   * selection. False when there was nothing to leave.
   */
  annotEscape(): boolean
  /** Deletes the selected annotation of the tab's document; false when nothing of it is selected. */
  deleteSelection(id: string): boolean
  /** Puts a personal bookmark on the document's current page. */
  addBookmark(doc: Tab): void
  /** Opens the settings dialog (with or without a document). */
  openSettings(): void
  /**
   * Selects all of the document's text in its viewer (Ctrl+C then copies
   * every page). False when no viewer shows it: Ctrl+A is the browser's.
   */
  selectAll(id: string): boolean
  /** Shows the help panel (with or without a document), on that page or where it was. */
  openHelp(page?: string): void
  /** Reads the document aloud: what is selected in its viewer, or from its current page to the end. */
  readAloud(doc: Tab): void
  /** Pauses the reading, or resumes a paused one. */
  readAloudPause(): void
  /** Stops the reading. */
  readAloudStop(): void
}

/**
 * Commands that a held key must not repeat: they switch something on and
 * off or open something, and would flicker or pile up.
 */
export const NOT_REPEATED: ReadonlySet<CommandId> = new Set<CommandId>([
  'presentation',
  'fullscreen',
  'exitFullscreen',
  'toggleSidebar',
  'closeTab',
  'open',
  'print',
  'find',
  'goToPage',
  'save',
  'saveAs',
  'deleteSelection',
  'addBookmark',
  'settings',
  'help',
  'readAloud',
  'readAloudPause',
  'readAloudStop'
])

/**
 * Carries out a command. Returns true when the key was handled (the caller
 * then prevents its default), false when it is left to the browser (keys
 * that scroll outside the single page mode, Esc with nothing to leave).
 */
export function runCommand(command: CommandId, ctx: CommandContext, repeat = false): boolean {
  // A held key: swallowed, so it does not do the browser's thing either.
  if (repeat && NOT_REPEATED.has(command)) return true
  const { doc } = ctx
  const pageCount = doc?.info?.pageCount ?? 0
  const goTo = (page: number): boolean => {
    if (!doc) return false
    if (page !== doc.currentPage) ctx.change({ currentPage: page })
    return true
  }
  const step = (dir: 1 | -1): boolean => (doc ? goTo(stepPage(doc.currentPage, dir, pageCount, 'single')) : false)

  if (ctx.presenting) {
    switch (command) {
      case 'nextPage':
        return step(1)
      case 'prevPage':
        return step(-1)
      case 'firstPage':
        return goTo(0)
      case 'lastPage':
        return goTo(pageCount - 1)
      case 'exitFullscreen':
      case 'presentation':
      case 'fullscreen':
        ctx.stopPresentation()
        return true
      // A reading that goes on may be paused or stopped; none is started.
      case 'readAloudPause':
        ctx.readAloudPause()
        return true
      case 'readAloudStop':
        ctx.readAloudStop()
        return true
      default:
        // Nothing else happens behind the presentation.
        return true
    }
  }

  const zoomTo = (zoom: ZoomSetting): boolean => {
    if (doc) ctx.change({ zoom })
    return true
  }
  switch (command) {
    case 'open':
      ctx.open()
      return true
    case 'closeTab':
      if (ctx.activeId) ctx.closeTab(ctx.activeId)
      return true
    case 'nextTab':
      ctx.nextTab()
      return true
    case 'prevTab':
      ctx.prevTab()
      return true
    case 'find':
      ctx.find()
      return true
    case 'print':
      ctx.print()
      return true
    case 'zoomIn':
    case 'zoomOut': {
      if (!doc || ctx.scale === null) return true
      const to = zoomStep(ctx.scale, command === 'zoomIn' ? 1 : -1)
      return to === ctx.scale || zoomTo({ mode: 'percent', value: Math.round(to * 100) })
    }
    case 'zoomReset':
      return zoomTo({ mode: 'percent', value: 100 })
    case 'fitPage':
      return zoomTo({ mode: 'fit-page' })
    case 'fitWidth':
      return zoomTo({ mode: 'fit-width' })
    case 'nextPage':
    case 'prevPage':
      // Outside the single page mode these keys scroll.
      if (!doc || doc.viewMode !== 'single') return false
      return step(command === 'nextPage' ? 1 : -1)
    case 'firstPage':
    case 'lastPage':
      if (doc && doc.viewMode !== 'single') {
        ctx.goToEdge(doc.id, command === 'firstPage' ? 'start' : 'end')
        return true
      }
      return goTo(command === 'firstPage' ? 0 : pageCount - 1)
    case 'goToPage':
      // Swallowed without a document too: Ctrl+G must not do the browser's thing.
      if (doc) ctx.goToPage()
      return true
    case 'fullscreen':
      ctx.setFullscreen(!ctx.fullscreen)
      return true
    case 'presentation':
      if (doc) ctx.startPresentation(doc)
      return true
    case 'exitFullscreen':
      // Open menus and dialogs took their Esc already. Then the search bar,
      // wherever the focus is, then the editing tool or the selection, then
      // full screen.
      if (ctx.searchOpen) {
        ctx.closeSearch()
        return true
      }
      if (ctx.annotEscape()) return true
      if (ctx.fullscreen) {
        ctx.setFullscreen(false)
        return true
      }
      return false
    case 'toggleSidebar':
      if (doc) ctx.setSidebarOpen(!ctx.sidebarOpen)
      return true
    case 'rotateView':
      if (doc) ctx.change({ rotation: ((doc.rotation + 90) % 360) as Rotation })
      return true
    case 'save':
    case 'saveAs':
    case 'undo':
    case 'redo':
      // Swallowed without a document too: Ctrl+S must not do the browser's thing.
      if (doc) ctx[command](doc.id)
      return true
    case 'deleteSelection':
      // Without a selection Delete is left alone.
      return doc ? ctx.deleteSelection(doc.id) : false
    case 'addBookmark':
      if (doc) ctx.addBookmark(doc)
      return true
    case 'settings':
      ctx.openSettings()
      return true
    case 'selectAll':
      return doc ? ctx.selectAll(doc.id) : false
    case 'help':
      ctx.openHelp()
      return true
    case 'readAloud':
      if (doc) ctx.readAloud(doc)
      return true
    case 'readAloudPause':
      ctx.readAloudPause()
      return true
    case 'readAloudStop':
      ctx.readAloudStop()
      return true
  }
}
