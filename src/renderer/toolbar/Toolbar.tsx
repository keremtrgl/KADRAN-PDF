// The thin bar above the document: open, save, save as and sidebar | pages |
// zoom | view mode, rotation and side by side | tools, read aloud, search,
// print, full screen, settings and help. Below 900 px save as, the view mode,
// rotation, side by side, read aloud and full screen buttons move into a "⋯"
// menu, and below 720 px print too (a long document's page count needs the
// room); the help menu always stays.
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Columns2,
  Ellipsis,
  File,
  FolderOpen,
  Maximize,
  Minimize,
  PanelLeft,
  PenTool,
  Printer,
  RotateCw,
  Save,
  SavePen,
  Search,
  Settings,
  StretchVertical,
  Volume2,
  ZoomIn,
  ZoomOut,
  type LucideIcon
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { ReadingMode, ViewMode, ZoomSetting } from '../../shared/settings-schema'
import { IconButton } from '../../shared/ui/IconButton'
import type { Rotation } from '../engine/types'
import { SHORTCUTS, formatShortcut } from '../shortcuts'
import type { Tab } from '../state/tabs'
import { ZOOM_STEPS, stepPage, zoomStep } from '../viewer/layout'

/** Below this window width some buttons move into the "⋯" menu. */
export const NARROW_WIDTH = 900
/** Below this window width the print button moves into the "⋯" menu as well. */
export const COMPACT_WIDTH = 720
/** The zoom menu's percent entries: 50 % to 400 %. */
const MENU_ZOOMS = ZOOM_STEPS.filter((step) => step >= 0.5 && step <= 4)

export type ToolbarPatch = Partial<Pick<Tab, 'currentPage' | 'zoom' | 'viewMode' | 'rotation'>>

export interface ToolbarProps {
  /** The active tab; its controls work once its document is open. */
  tab: Tab | undefined
  /** The active tab's zoom on screen (1 is 100 %), as the viewer resolved it. */
  scale: number | null
  onChange(patch: ToolbarPatch): void
  /** Whether the sidebar is shown, for the state of its button. */
  sidebarOpen?: boolean
  onOpen(): void
  /** Saves the active document to its file; without it (and `onSaveAs`) there are no save buttons. */
  onSave?(): void
  /** Saves the active document to a file the user picks. */
  onSaveAs?(): void
  /** Whether Save does something now (saveFlow.ts `canSaveNow`): Save is off otherwise. */
  canSave?: boolean
  onToggleSidebar(): void
  onSearch(): void
  onPrint(): void
  onFullscreen(): void
  /** Opens the settings dialog; works with or without a document. */
  onSettings(): void
  /** Shows the help panel, on that page (the contents without one); works with or without a document. */
  onHelp(page?: string): void
  /** Shows the first-run tour again. */
  onTour?(): void
  /** Opens the settings dialog on its About tab. */
  onAbout(): void
  /** Opens "Report a bug" (copies or saves a report; sends nothing); without it the help menu has no such entry. */
  onReport?(): void
  /** The reading mode (normal, night, sepia, high contrast) and its change. */
  readingMode: ReadingMode
  onReadingMode(mode: ReadingMode): void
  /** Whether the tools panel is shown, for the state of its button. */
  toolsOpen?: boolean
  onToggleTools(): void
  /** Whether the window is in full screen, for the full screen button. */
  fullscreen?: boolean
  /** Two documents side by side (state/split.ts); without it there is no such menu. */
  split?: SplitMenu
  /** Reads the active document aloud; without it there is no such button. */
  onReadAloud?(): void
  /** Says that the document has no page of the number typed, and how many (`total`) it has. */
  onNoSuchPage?(total: number): void
  /** Gives the focus back to the document: Enter or Esc in the page number box. */
  onLeavePageBox?(): void
}

/** What the side by side menu offers. */
export interface SplitMenu {
  /** The other open documents, in tab order, that may be shown beside the active one. */
  others: { id: string; name: string }[]
  /** The tab shown beside the active one, or null when there is no split. */
  besideId: string | null
  onBeside(id: string): void
  /** Opens a file, and shows it beside the active document once it is open. */
  onOpenOther(): void
  onSwap(): void
  onClose(): void
}

const VIEW_ICONS: Record<ViewMode, LucideIcon> = {
  single: File,
  continuous: StretchVertical,
  'two-page': BookOpen
}

type Width = 'wide' | 'narrow' | 'compact'

function widthOf(px: number): Width {
  return px < COMPACT_WIDTH ? 'compact' : px < NARROW_WIDTH ? 'narrow' : 'wide'
}

/** The toolbar's form for the window's width: wide, narrow (below 900 px) or compact (below 720 px). */
function useWidth(): Width {
  const [width, setWidth] = useState(() => widthOf(window.innerWidth))
  useEffect(() => {
    const onResize = (): void => setWidth(widthOf(window.innerWidth))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return width
}

export function Toolbar({
  tab,
  scale,
  onChange,
  sidebarOpen,
  onOpen,
  onSave,
  onSaveAs,
  canSave = false,
  onToggleSidebar,
  onSearch,
  onPrint,
  onFullscreen,
  onSettings,
  onHelp,
  onTour,
  onAbout,
  onReport,
  readingMode,
  onReadingMode,
  toolsOpen = false,
  onToggleTools,
  fullscreen = false,
  split,
  onReadAloud,
  onNoSuchPage,
  onLeavePageBox
}: ToolbarProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const width = useWidth()
  const narrow = width !== 'wide'
  const compact = width === 'compact'
  const keys = (command: Parameters<typeof formatShortcut>[0]): string => formatShortcut(command, t)
  const fullscreenLabel = t(fullscreen ? 'toolbar.exitFullscreen' : 'toolbar.fullscreen')
  const doc = tab?.status === 'ready' && tab.info ? tab : undefined
  const pageCount = doc?.info?.pageCount ?? 0
  const page = doc ? Math.max(0, Math.min(doc.currentPage, pageCount - 1)) : 0
  const viewMode = doc?.viewMode ?? 'continuous'
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 0 })

  const prev = stepPage(page, -1, pageCount, viewMode)
  const next = stepPage(page, 1, pageCount, viewMode)
  const zoomTo = (to: number): void => onChange({ zoom: { mode: 'percent', value: Math.round(to * 100) } })
  const zoomOut = scale === null ? null : zoomStep(scale, -1)
  const zoomIn = scale === null ? null : zoomStep(scale, 1)
  const rotate = (): void => onChange({ rotation: (((doc?.rotation ?? 0) + 90) % 360) as Rotation })

  const zoomItems: MenuItem[] = [
    zoomItem(t('toolbar.fitPage'), { mode: 'fit-page' }),
    zoomItem(t('toolbar.fitWidth'), { mode: 'fit-width' }),
    ...MENU_ZOOMS.map((step) => zoomItem(percent.format(step), { mode: 'percent', value: step * 100 }))
  ]
  function zoomItem(label: string, zoom: ZoomSetting): MenuItem {
    const current = doc?.zoom
    const checked =
      current?.mode === zoom.mode && (zoom.mode !== 'percent' || (current.mode === 'percent' && current.value === zoom.value))
    return { label, checked, onSelect: () => onChange({ zoom }) }
  }

  const viewItems: MenuItem[] = (
    [
      ['single', t('toolbar.viewSingle')],
      ['continuous', t('toolbar.viewContinuous')],
      ['two-page', t('toolbar.viewTwoPage')]
    ] as const
  ).map(([mode, label]) => ({ label, checked: viewMode === mode, onSelect: () => onChange({ viewMode: mode }) }))
  const readingItems: MenuItem[] = (
    [
      ['normal', t('toolbar.readingNormal')],
      ['night', t('toolbar.readingNight')],
      ['sepia', t('toolbar.readingSepia')],
      ['contrast', t('toolbar.readingContrast')]
    ] as const
  ).map(([mode, label]) => ({ label, checked: readingMode === mode, onSelect: () => onReadingMode(mode) }))
  const viewMenu: MenuEntry[] = [...viewItems, SEPARATOR, ...readingItems]

  // Side by side: the other documents by name, another file, and once two
  // are shown, swapping them and going back to one. In the narrow "⋯" menu
  // the names say what they do.
  const splitEnd: MenuEntry[] = split?.besideId
    ? [SEPARATOR, { label: t('split.swap'), onSelect: split.onSwap }, { label: t('split.close'), onSelect: split.onClose }]
    : []
  const splitItems = (named: boolean): MenuEntry[] =>
    split
      ? [
          ...split.others.map(({ id, name }) => ({
            label: named ? t('split.with', { name }) : name,
            title: name,
            checked: id === split.besideId,
            onSelect: () => split.onBeside(id)
          })),
          { label: t(named ? 'split.openOtherBeside' : 'split.openOther'), onSelect: split.onOpenOther },
          ...splitEnd
        ]
      : []

  // Save As (narrow) and Print (compact) head the "⋯" menu, keys kept.
  const fileItems: MenuEntry[] = [
    ...(onSaveAs && narrow
      ? [{ label: t('settings.shortcuts.commands.saveAs'), shortcut: keys('saveAs'), keys: 'Control+Shift+S', onSelect: onSaveAs }]
      : []),
    ...(compact ? [{ label: t('toolbar.print'), shortcut: keys('print'), keys: 'Control+P', onSelect: onPrint }] : [])
  ]

  const helpItems: MenuEntry[] = [
    { label: t('help.topics'), shortcut: keys('help'), keys: SHORTCUTS.help[0], onSelect: () => onHelp() },
    { label: t('help.shortcuts'), onSelect: () => onHelp('shortcuts') },
    ...(onTour ? [{ label: t('tour.show'), onSelect: onTour }] : []),
    ...(onReport ? [{ label: t('report.menu'), onSelect: onReport }] : []),
    SEPARATOR,
    { label: t('about.tab'), onSelect: onAbout }
  ]

  return (
    <div className="toolbar" role="toolbar" aria-orientation="horizontal">
      <div className="toolbar-side">
        <IconButton icon={FolderOpen} label={t('toolbar.open')} shortcut={keys('open')} onClick={onOpen} />
        {onSave && (
          <IconButton
            icon={Save}
            label={t('settings.shortcuts.commands.save')}
            shortcut={keys('save')}
            // Off with a document only for assistive technology: a button
            // that went off under the keyboard's focus (saved) keeps it.
            disabled={!doc}
            aria-disabled={doc && !canSave ? true : undefined}
            onClick={() => {
              if (canSave) onSave()
            }}
          />
        )}
        {onSaveAs && !narrow && (
          <IconButton
            icon={SavePen}
            label={t('settings.shortcuts.commands.saveAs')}
            shortcut={keys('saveAs')}
            disabled={!doc}
            onClick={onSaveAs}
          />
        )}
        <IconButton
          icon={PanelLeft}
          label={t('toolbar.toggleSidebar')}
          shortcut={keys('toggleSidebar')}
          disabled={!doc}
          aria-pressed={doc ? Boolean(sidebarOpen) : undefined}
          onClick={onToggleSidebar}
        />
      </div>

      <div className="toolbar-center">
        <IconButton
          icon={ChevronLeft}
          label={t('toolbar.prevPage')}
          shortcut={keys('prevPage')}
          disabled={!doc || prev === page}
          onClick={() => onChange({ currentPage: prev })}
        />
        <IconButton
          icon={ChevronRight}
          label={t('toolbar.nextPage')}
          shortcut={keys('nextPage')}
          disabled={!doc || next === page}
          onClick={() => onChange({ currentPage: next })}
        />
        {doc && (
          <PageBox
            page={page}
            total={pageCount}
            onGo={(target) => onChange({ currentPage: target })}
            onNoSuchPage={() => onNoSuchPage?.(pageCount)}
            onLeave={() => onLeavePageBox?.()}
          />
        )}

        <Divider />
        <IconButton
          icon={ZoomOut}
          label={t('toolbar.zoomOut')}
          shortcut={keys('zoomOut')}
          disabled={!doc || zoomOut === null || zoomOut === scale}
          onClick={() => zoomOut !== null && zoomTo(zoomOut)}
        />
        <MenuButton icon={ChevronDown} label={t('toolbar.zoom')} items={zoomItems} disabled={!doc} className="toolbar-zoom">
          <span className="toolbar-zoom-value">{doc && scale !== null ? percent.format(scale) : ''}</span>
        </MenuButton>
        <IconButton
          icon={ZoomIn}
          label={t('toolbar.zoomIn')}
          shortcut={keys('zoomIn')}
          disabled={!doc || zoomIn === null || zoomIn === scale}
          onClick={() => zoomIn !== null && zoomTo(zoomIn)}
        />

        {!narrow && (
          <>
            <Divider />
            <MenuButton icon={VIEW_ICONS[viewMode]} label={t('toolbar.viewMode')} items={viewMenu} disabled={!doc} />
            <IconButton
              icon={RotateCw}
              label={t('toolbar.rotate')}
              shortcut={keys('rotateView')}
              disabled={!doc}
              onClick={rotate}
            />
            {split && <MenuButton icon={Columns2} label={t('split.menu')} items={splitItems(false)} disabled={!doc} />}
          </>
        )}
      </div>

      <div className="toolbar-side toolbar-end">
        <IconButton
          icon={PenTool}
          label={t('toolbar.tools')}
          disabled={!doc}
          aria-pressed={doc ? toolsOpen : undefined}
          onClick={onToggleTools}
        />
        {onReadAloud && !narrow && (
          <IconButton
            icon={Volume2}
            label={t('speech.readAloud')}
            shortcut={keys('readAloud')}
            disabled={!doc}
            onClick={onReadAloud}
          />
        )}
        <IconButton icon={Search} label={t('toolbar.search')} shortcut={keys('find')} disabled={!doc} onClick={onSearch} />
        {!compact && (
          <IconButton icon={Printer} label={t('toolbar.print')} shortcut={keys('print')} disabled={!doc} onClick={onPrint} />
        )}
        {narrow ? (
          <MenuButton
            icon={Ellipsis}
            label={t('toolbar.more')}
            disabled={!doc}
            items={[
              ...fileItems,
              ...(fileItems.length > 0 ? ([SEPARATOR] satisfies MenuEntry[]) : []),
              ...viewMenu,
              SEPARATOR,
              { label: t('toolbar.rotate'), onSelect: rotate },
              { label: fullscreenLabel, onSelect: onFullscreen },
              ...(onReadAloud
                ? ([
                    SEPARATOR,
                    { label: t('speech.readAloud'), shortcut: keys('readAloud'), keys: 'Control+Shift+B', onSelect: onReadAloud }
                  ] satisfies MenuEntry[])
                : []),
              ...(split ? ([SEPARATOR, ...splitItems(true)] satisfies MenuEntry[]) : [])
            ]}
          />
        ) : (
          <IconButton
            icon={fullscreen ? Minimize : Maximize}
            label={fullscreenLabel}
            shortcut={keys('fullscreen')}
            disabled={!doc && !fullscreen}
            onClick={onFullscreen}
          />
        )}
        <IconButton icon={Settings} label={t('settings.title')} shortcut={keys('settings')} onClick={() => onSettings()} />
        <MenuButton icon={CircleHelp} label={t('help.title')} items={helpItems} />
      </div>
    </div>
  )
}

function Divider(): React.JSX.Element {
  return <span className="toolbar-divider" role="separator" aria-orientation="vertical" />
}

/** What marks the page number box, for `focusPageBox`. */
const PAGE_BOX_CLASS = 'toolbar-page-input'

/**
 * Puts the focus in the page number box with its number selected, so a
 * number typed replaces it (Ctrl+G). False when there is no box: no
 * document is open.
 */
export function focusPageBox(): boolean {
  const box = document.querySelector<HTMLInputElement>(`.${PAGE_BOX_CLASS}`)
  if (!box) return false
  box.focus()
  box.select()
  return true
}

interface PageBoxProps {
  page: number
  total: number
  onGo(page: number): void
  onNoSuchPage(): void
  onLeave(): void
}

/**
 * The page number box: "[ 3 ] / 120". Shows 1-based numbers for the 0-based
 * `page`. Enter goes to the page and gives the focus back to the document,
 * so the keys scroll it again; Esc only the latter. A number that is not a
 * page is said to be none; the box shows the current page again, selected,
 * so another one can be typed.
 */
function PageBox({ page, total, onGo, onNoSuchPage, onLeave }: PageBoxProps): React.JSX.Element {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)

  /** Goes to the page typed, if any; false when there is no such page. The box shows the current page again. */
  const commit = (): boolean => {
    const text = draft?.trim() ?? ''
    setDraft(null)
    if (text !== '') {
      const n = /^\d+$/.test(text) ? Number(text) : NaN
      if (!(n >= 1 && n <= total)) {
        onNoSuchPage()
        return false
      }
      if (n - 1 !== page) onGo(n - 1)
    }
    return true
  }

  return (
    <span className="toolbar-page">
      <input
        type="text"
        inputMode="numeric"
        className={PAGE_BOX_CLASS}
        aria-label={t('toolbar.pageNumber')}
        aria-keyshortcuts="Control+G"
        style={{ width: `${String(total).length + 1.5}ch` }}
        value={draft ?? String(page + 1)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={() => commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            // Now, so that losing the focus finds nothing typed.
            let done = false
            flushSync(() => (done = commit()))
            if (done) onLeave()
            else e.currentTarget.select()
          } else if (e.key === 'Escape') {
            // Esc drops the typed number; only one in the document leaves full screen.
            e.preventDefault()
            flushSync(() => setDraft(null))
            onLeave()
          }
        }}
      />
      <span className="toolbar-page-count">{t('toolbar.pageCount', { total })}</span>
    </span>
  )
}

interface MenuItem {
  label: string
  /** The label in full, for one that may be cut (a file name). */
  title?: string
  /** Set for a choice among several (a radio item); undefined for a command. */
  checked?: boolean
  /** The command's keys, shown after the label as the user reads them ("F1"). */
  shortcut?: string
  /** The same keys for assistive technology, as aria-keyshortcuts writes them. */
  keys?: string
  onSelect(): void
}

/** A line between two groups of menu items. */
const SEPARATOR = 'separator'
type MenuEntry = MenuItem | typeof SEPARATOR

interface MenuButtonProps {
  icon: LucideIcon
  label: string
  items: MenuEntry[]
  disabled?: boolean
  className?: string
  children?: React.ReactNode
}

/** The room kept between a menu and the window's edges, in CSS pixels. */
const MENU_MARGIN = 8

/** A button that opens a list of choices under it. */
function MenuButton({ icon, label, items, disabled, className, children }: MenuButtonProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const close = (refocus: boolean): void => {
    setOpen(false)
    if (refocus) rootRef.current?.querySelector<HTMLButtonElement>('button[aria-haspopup]')?.focus()
  }

  // A list longer than the room under the button scrolls (many tabs side by
  // side); one wider than the room beside it moves over (a long file name).
  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!open || !menu) return
    const { left, right } = menu.getBoundingClientRect()
    if (right > window.innerWidth - MENU_MARGIN) menu.style.marginLeft = `${window.innerWidth - MENU_MARGIN - right}px`
    else if (left < MENU_MARGIN) menu.style.marginRight = `${left - MENU_MARGIN}px`
    menu.style.maxHeight = `${Math.max(120, window.innerHeight - menu.getBoundingClientRect().top - MENU_MARGIN)}px`
  }, [open])

  useEffect(() => {
    if (!open) return
    const menuItems = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    ;(menuItems.find((el) => el.getAttribute('aria-checked') === 'true') ?? menuItems[0])?.focus()
    const onPointerDown = (e: PointerEvent): void => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const menuItems = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    const index = menuItems.indexOf(document.activeElement as HTMLElement)
    const move = (to: number): void => {
      e.preventDefault()
      menuItems[(to + menuItems.length) % menuItems.length]?.focus()
    }
    if (e.key === 'ArrowDown') move(index + 1)
    else if (e.key === 'ArrowUp') move(index - 1)
    else if (e.key === 'Home') move(0)
    else if (e.key === 'End') move(menuItems.length - 1)
    else if (e.key === 'Escape') {
      e.stopPropagation()
      close(true)
    } else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <span ref={rootRef} className="menu">
      <IconButton
        icon={icon}
        label={label}
        className={className}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      >
        {children}
      </IconButton>
      {open && (
        <div ref={menuRef} role="menu" aria-label={label} className="menu-list" onKeyDown={onKeyDown}>
          {items.map((item, i) =>
            item === SEPARATOR ? (
              <div key={i} role="separator" className="menu-separator" />
            ) : (
              <button
                key={i}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={item.checked}
                aria-keyshortcuts={item.keys}
                tabIndex={-1}
                className="menu-item"
                title={item.title}
                onClick={() => {
                  close(true)
                  item.onSelect()
                }}
              >
                <span className="menu-check" aria-hidden="true">
                  {item.checked && <Check size={16} strokeWidth={1.75} />}
                </span>
                <span className="menu-label">{item.label}</span>
                {item.shortcut && (
                  <span className="menu-shortcut" aria-hidden="true">
                    {item.shortcut}
                  </span>
                )}
              </button>
            )
          )}
        </div>
      )}
    </span>
  )
}
