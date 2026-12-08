// The tools panel: a narrow vertical strip to the right of the document,
// shown only when asked for (the Tools button of the toolbar). Undo and redo
// on top, then the tools in groups; the active tool's options (colour, width,
// font size) open in a small box to the left of the strip, next to its tool
// in the tab order. The signature tool opens the signature dialog, the
// image tool the open dialog for a picture; either then places its image.
import {
  Circle,
  Combine,
  Droplet,
  Eraser,
  FileDown,
  FileImage,
  FileInput,
  FileOutput,
  FilePlus,
  FileText,
  FileType,
  Hash,
  Highlighter,
  ImagePlus,
  Images,
  KeyRound,
  Lock,
  Minus,
  MousePointer2,
  MoveUpRight,
  PanelTop,
  Pen,
  Redo2,
  RotateCw,
  Shrink,
  Signature,
  Split,
  Square,
  StickyNote,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Undo2,
  type LucideIcon
} from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FONT_SIZES, INK_COLORS, MARKUP_COLORS, PEN_WIDTHS, rgbToCss } from '../../shared/palette'
import type { ToolDefaults } from '../../shared/settings-schema'
import { IconButton } from '../../shared/ui/IconButton'
import type { NotesExportKind } from '../annot/exportNotes'
import { IMAGE_ERRORS, SignatureDialog, preparePicture } from '../annot/SignatureDialog'
import { useTools, type PendingImage, type ToolId } from '../annot/toolState'
import type { ConvertKind } from '../convert/ConvertDialogs'
import type { DocInfo } from '../engine/types'
import type { PageActions } from '../pages/pageActions'
import type { PageDialogKind } from '../pages/PageDialogs'
import { blankPlace, pageTargets } from '../pages/selection'
import { formatShortcut } from '../shortcuts'

/** What the Pages group of the panel works on and with. */
export interface PagesSection {
  docId: string
  info: DocInfo
  /** The organizer's selected pages: the page tools act on them, or else on the current page. */
  selected: number[]
  currentPage: number
  actions: PageActions
  /** Opens a new file tool's or an overlay's dialog for the document. */
  openDialog(kind: PageDialogKind): void
}

export interface ToolsPanelProps {
  /** The document's owner permits annotating; without it only Select and the export work. */
  canAnnotate: boolean
  /** True while the document is being saved: nothing may change it meanwhile. */
  busy: boolean
  canUndo: boolean
  canRedo: boolean
  onUndo(): void
  onRedo(): void
  /** Exports the document's notes as a text file or a PDF; the button stays off until it is given. */
  onExportNotes?(kind: NotesExportKind): void
  /** True while an export runs: the button is off and busy. */
  exporting?: boolean
  /** Shows a short message for the user, by its i18n key (an image that cannot be used, say). */
  notify(key: string): void
  /** The page tools; without it the panel has no Pages and no Convert group. */
  pages?: PagesSection
  /** Asks for a conversion (its dialog). */
  onConvert(kind: ConvertKind): void
}

const GROUPS: readonly (readonly [ToolId, LucideIcon][])[] = [
  [['select', MousePointer2]],
  [
    ['highlight', Highlighter],
    ['underline', Underline],
    ['strikeout', Strikethrough]
  ],
  [
    ['note', StickyNote],
    ['freetext', Type]
  ],
  [
    ['pen', Pen],
    ['eraser', Eraser]
  ],
  [
    ['rect', Square],
    ['ellipse', Circle],
    ['line', Minus],
    ['arrow', MoveUpRight]
  ],
  [
    ['signature', Signature],
    ['image', ImagePlus]
  ]
]

/** What a tool's options box offers; null for a tool without options. */
interface ToolOptions {
  color: 'highlight' | 'note' | 'ink'
  width: boolean
  fontSize: boolean
}

function optionsOf(tool: ToolId): ToolOptions | null {
  switch (tool) {
    case 'highlight':
    case 'note':
      return { color: tool, width: false, fontSize: false }
    case 'underline':
    case 'strikeout':
      return { color: 'ink', width: false, fontSize: false }
    case 'freetext':
      return { color: 'ink', width: false, fontSize: true }
    case 'pen':
    case 'rect':
    case 'ellipse':
    case 'line':
    case 'arrow':
      return { color: 'ink', width: true, fontSize: false }
    default:
      return null
  }
}

export function ToolsPanel({
  canAnnotate,
  busy,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onExportNotes,
  exporting = false,
  notify,
  pages,
  onConvert
}: ToolsPanelProps): React.JSX.Element {
  const { t } = useTranslation()
  const tool = useTools((s) => s.tool)
  const setTool = useTools((s) => s.setTool)
  const rootRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  // The options box opens when a tool is picked; picking it again, Esc, or a
  // press anywhere outside the panel (on the page, say), closes it.
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [place, setPlace] = useState<{ top: number; right: number } | null>(null)
  const [signatureOpen, setSignatureOpen] = useState(false)
  // An image file being read and prepared: the image tool is not picked again meanwhile.
  const importing = useRef(false)
  const editable = canAnnotate && !busy
  const options = editable && optionsOpen ? optionsOf(tool) : null
  const shown = options !== null

  const toolButton = (id: ToolId): HTMLButtonElement | null =>
    rootRef.current?.querySelector<HTMLButtonElement>(`[data-tool="${id}"]`) ?? null
  /** Gives the focus to the tool's button, or to Select when that one is off. */
  const focusTool = (id: ToolId): void => {
    const button = toolButton(id)
    ;(button && !button.disabled ? button : toolButton('select'))?.focus()
  }

  /** Asks for a picture and makes it the image waiting to be placed with the image tool. */
  const importPicture = async (): Promise<void> => {
    if (importing.current) return
    importing.current = true
    try {
      const result = await window.api.openImageFile()
      if (!result.ok) {
        if (result.reason !== 'cancelled') notify(IMAGE_ERRORS[result.reason])
        return
      }
      const image = await preparePicture(result.bytes)
      if (!image) {
        notify('image.unsupported')
        return
      }
      const tools = useTools.getState()
      tools.setTool('image')
      tools.setPendingImage(image)
    } catch (error) {
      console.error('The image could not be read:', error)
      notify('image.readFailed')
    } finally {
      importing.current = false
    }
  }

  const takeSignature = (image: PendingImage): void => {
    setSignatureOpen(false)
    const tools = useTools.getState()
    if (tools.tool !== 'signature') tools.setTool('signature')
    useTools.getState().setPendingImage(image)
  }
  const cancelSignature = (): void => {
    setSignatureOpen(false)
    // Nothing to place: back to the select tool.
    const tools = useTools.getState()
    if (tools.tool === 'signature' && !tools.pendingImage) tools.setTool('select')
  }

  const pick = (id: ToolId): void => {
    if (id === 'signature') {
      setOptionsOpen(false)
      if (tool !== 'signature') setTool('signature')
      setSignatureOpen(true)
    } else if (id === 'image') {
      setOptionsOpen(false)
      void importPicture()
    } else if (id === tool) setOptionsOpen((open) => !open)
    else {
      setTool(id)
      setOptionsOpen(true)
    }
  }

  // A focused button that has just been turned off (a save began, the last
  // step was undone) hands the focus to Select, not to <body>.
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (focused instanceof HTMLButtonElement && focused.disabled && rootRef.current?.contains(focused)) {
      toolButton('select')?.focus()
    }
  })

  // The box sits to the left of the strip, level with its tool's button. It
  // is fixed to the window (so the strip's scrolling never clips it) and
  // placed again when the strip scrolls or anything changes size.
  useLayoutEffect(() => {
    if (!shown) return
    const strip = stripRef.current
    const measure = (): void => {
      const button = toolButton(tool)
      const root = rootRef.current
      if (!button || !root) return
      const top = button.getBoundingClientRect().top
      const right = window.innerWidth - root.getBoundingClientRect().left
      setPlace((was) => (was?.top === top && was.right === right ? was : { top, right }))
    }
    measure()
    strip?.addEventListener('scroll', measure)
    window.addEventListener('resize', measure)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    if (strip) observer?.observe(strip)
    return () => {
      strip?.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
      observer?.disconnect()
    }
  }, [shown, tool])

  useEffect(() => {
    if (!shown) return
    const onPointerDown = (e: PointerEvent): void => {
      if (!rootRef.current?.contains(e.target as Node)) setOptionsOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [shown])

  const label = (id: ToolId): string => t(`tools.${id}`)

  return (
    <div ref={rootRef} className="tools">
      {!canAnnotate && (
        <p className="tools-note" role="note">
          <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
          {t('tools.notPermitted')}
        </p>
      )}
      <div
        ref={stripRef}
        className="tools-strip"
        role="toolbar"
        aria-orientation="vertical"
        aria-label={t('toolbar.tools')}
      >
        <IconButton
          icon={Undo2}
          label={t('tools.undo')}
          shortcut={formatShortcut('undo', t)}
          disabled={busy || !canUndo}
          onClick={onUndo}
        />
        <IconButton
          icon={Redo2}
          label={t('tools.redo')}
          shortcut={formatShortcut('redo', t)}
          disabled={busy || !canRedo}
          onClick={onRedo}
        />
        {GROUPS.map((group, i) => (
          <div key={i} className="tools-group">
            {group.map(([id, icon]) => (
              <Fragment key={id}>
                <IconButton
                  data-tool={id}
                  icon={icon}
                  label={label(id)}
                  className="tools-button"
                  aria-pressed={tool === id}
                  disabled={id !== 'select' && !editable}
                  onClick={() => pick(id)}
                />
                {/* Right after its tool's button, so Tab goes from the one into the other. */}
                {options && tool === id && (
                  <ToolOptionsBox
                    label={label(id)}
                    options={options}
                    place={place}
                    onClose={() => {
                      setOptionsOpen(false)
                      focusTool(id)
                    }}
                    onGone={() => focusTool(id)}
                  />
                )}
              </Fragment>
            ))}
          </div>
        ))}
        <div className="tools-group">
          <ExportMenu onExport={onExportNotes} exporting={exporting} />
        </div>
        {pages && <PagesGroup section={pages} busy={busy} />}
        {pages && <ConvertGroup owner={pages.info.permissions.owner} onConvert={onConvert} />}
      </div>
      {signatureOpen && <SignatureDialog onUse={takeSignature} onCancel={cancelSignature} notify={notify} />}
    </div>
  )
}

/**
 * The Pages group: the organizer's page tools (on the selected pages, or
 * the current page), the new file tools and the overlays. A tool that is
 * off says why in its tooltip: the page tools and overlays need the pages
 * permission, the new file tools the owner rights [KS-4]. While a save holds
 * the document, what would change it is off (without a reason).
 */
function PagesGroup({ section, busy }: { section: PagesSection; busy: boolean }): React.JSX.Element {
  const { t } = useTranslation()
  const { docId, info, actions, openDialog } = section
  const count = info.pageCount
  const targets = pageTargets(section.selected, section.currentPage, count)
  const sized = section.selected.some((p) => p < count)

  // Why a tool is off: a reason, false for none to tell, null when it is on.
  const restricted = info.permissions.pages ? null : t('pages.disabled.restricted')
  const notOwner = info.permissions.owner ? null : t('pages.disabled.owner')
  const change = restricted ?? (busy ? false : null)
  const onPages = change ?? (targets.length === 0 ? false : null)
  const remove = onPages ?? (targets.length >= count ? t('pages.keepOne') : null)
  const extract = notOwner ?? (targets.length === 0 ? false : null)

  const tool = (label: string, icon: LucideIcon, off: string | false | null, onClick: () => void) => (
    <IconButton
      key={label}
      icon={icon}
      label={label}
      className="tools-button"
      tip={off ? `${label} — ${off}` : undefined}
      disabled={off !== null}
      onClick={onClick}
    />
  )
  const dialog = (kind: PageDialogKind, label: string, icon: LucideIcon, off: string | false | null) =>
    tool(t(label), icon, off, () => openDialog(kind))

  return (
    <div className="tools-group" role="group" aria-label={t('pages.section')}>
      {tool(t('pages.rotateRight'), RotateCw, onPages, () => void actions.rotate(docId, targets, 90))}
      {tool(t('pages.deletePages'), Trash2, remove, () => void actions.remove(docId, targets))}
      {tool(t('pages.insertBlank'), FilePlus, onPages, () => {
        const { at, like } = blankPlace(targets, sized, count)
        void actions.insertBlank(docId, at, like)
      })}
      {tool(t('pages.insertFile'), FileInput, onPages, () => void actions.insertFromFile(docId, Math.max(...targets) + 1))}
      {tool(t('pages.extract.label'), FileOutput, extract, () => void actions.extract(docId, targets))}
      {dialog('merge', 'pages.merge.label', Combine, notOwner)}
      {dialog('split', 'pages.split.label', Split, notOwner)}
      {dialog('compress', 'pages.compress.label', Shrink, notOwner)}
      {dialog('protect', 'pages.protect.label', KeyRound, notOwner)}
      {dialog('watermark', 'pages.overlay.watermark', Droplet, change)}
      {dialog('page-numbers', 'pages.overlay.pageNumbers', Hash, change)}
      {dialog('header-footer', 'pages.overlay.headerFooter', PanelTop, change)}
    </div>
  )
}

/** Each conversion's button; `content`: it takes content out of the document, which needs the owner rights. */
const CONVERSIONS: readonly { kind: ConvertKind; label: string; icon: LucideIcon; content: boolean }[] = [
  { kind: 'image', label: 'convert.image.label', icon: FileImage, content: true },
  { kind: 'text', label: 'convert.text.label', icon: FileText, content: true },
  { kind: 'word', label: 'convert.word.label', icon: FileType, content: true },
  { kind: 'images-to-pdf', label: 'convert.images.label', icon: Images, content: false },
  { kind: 'word-to-pdf', label: 'convert.wordToPdf.label', icon: FileInput, content: false }
]

/** The Convert group. Nothing in it changes the document, so it stays on while a save holds it. */
function ConvertGroup({ owner, onConvert }: { owner: boolean; onConvert(kind: ConvertKind): void }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="tools-group" role="group" aria-label={t('convert.section')}>
      {CONVERSIONS.map(({ kind, label, icon, content }) => {
        const off = content && !owner
        return (
          <IconButton
            key={kind}
            icon={icon}
            label={t(label)}
            className="tools-button"
            tip={off ? `${t(label)} — ${t('pages.disabled.owner')}` : undefined}
            disabled={off}
            onClick={() => onConvert(kind)}
          />
        )
      })}
    </div>
  )
}

interface ExportMenuProps {
  onExport?(kind: NotesExportKind): void
  exporting: boolean
}

/**
 * The "Export notes" button and its menu (text file or PDF), which opens to
 * the left of the strip, fixed to the window so the strip's scrolling never
 * clips it. Off while an export runs.
 */
function ExportMenu({ onExport, exporting }: ExportMenuProps): React.JSX.Element {
  const { t } = useTranslation()
  const [place, setPlace] = useState<{ top: number; right: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const label = t('tools.exportNotes')
  const open = place !== null && !exporting

  const button = (): HTMLButtonElement | null => rootRef.current?.querySelector('button[aria-haspopup]') ?? null
  const close = (refocus: boolean): void => {
    setPlace(null)
    if (refocus) button()?.focus()
  }
  const toggle = (): void => {
    if (place) return close(false)
    const at = button()?.getBoundingClientRect()
    const strip = rootRef.current?.closest('.tools')?.getBoundingClientRect()
    setPlace({ top: at?.top ?? 0, right: window.innerWidth - (strip?.left ?? window.innerWidth) })
  }
  const items = (): HTMLElement[] => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]

  useEffect(() => {
    if (!open) return
    items()[0]?.focus()
    const onPointerDown = (e: PointerEvent): void => {
      if (!rootRef.current?.contains(e.target as Node)) setPlace(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const all = items()
    const index = all.indexOf(document.activeElement as HTMLElement)
    const move = (to: number): void => {
      e.preventDefault()
      all[(to + all.length) % all.length]?.focus()
    }
    if (e.key === 'ArrowDown') move(index + 1)
    else if (e.key === 'ArrowUp') move(index - 1)
    else if (e.key === 'Home') move(0)
    else if (e.key === 'End') move(all.length - 1)
    else if (e.key === 'Escape') {
      // Handled here: the window's Esc (back to the select tool) does not run.
      e.preventDefault()
      e.stopPropagation()
      close(true)
    } else if (e.key === 'Tab') setPlace(null)
  }

  const choose = (kind: NotesExportKind): void => {
    close(true)
    onExport?.(kind)
  }

  return (
    <div ref={rootRef}>
      <IconButton
        icon={FileDown}
        label={label}
        disabled={!onExport || exporting}
        aria-busy={exporting || undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
      />
      {open && place && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          className="menu-list tools-export-menu"
          style={{ top: place.top, right: place.right }}
          onKeyDown={onKeyDown}
        >
          {(['txt', 'pdf'] as const).map((kind) => (
            <button key={kind} type="button" role="menuitem" tabIndex={-1} className="menu-item" onClick={() => choose(kind)}>
              {t(kind === 'txt' ? 'export.asText' : 'export.asPdf')}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

interface ToolOptionsBoxProps {
  label: string
  options: ToolOptions
  /** Where it goes, in window coordinates; hidden until measured. */
  place: { top: number; right: number } | null
  /** Esc: closes the box and gives the focus back to its tool. */
  onClose(): void
  /** The box goes while it has the focus (the tools were turned off, say). */
  onGone(): void
}

function ToolOptionsBox({ label, options, place, onClose, onGone }: ToolOptionsBoxProps): React.JSX.Element {
  const { t } = useTranslation()
  const defaults = useTools((s) => s.defaults)
  const setDefault = useTools((s) => s.setDefault)
  const boxRef = useRef<HTMLDivElement>(null)
  const colorKey = options.color
  const palette: Record<string, readonly [number, number, number]> = colorKey === 'ink' ? INK_COLORS : MARKUP_COLORS
  const current: string = defaults[colorKey]

  // Runs before the box leaves the page: the focus inside it is handed on, not dropped on <body>.
  const goneRef = useRef(onGone)
  goneRef.current = onGone
  useLayoutEffect(() => {
    const box = boxRef.current
    return () => {
      if (box?.contains(document.activeElement)) goneRef.current()
    }
  }, [])

  return (
    <div
      ref={boxRef}
      className="tools-options"
      role="group"
      aria-label={t('tools.options', { tool: label })}
      style={place ? { top: place.top, right: place.right } : { visibility: 'hidden' }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        // Handled here: the window's Esc (back to the select tool) does not run.
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
    >
      <div className="annot-swatches tools-swatches" role="group" aria-label={t('annot.color')}>
        {Object.entries(palette).map(([name, color]) => (
          <button
            key={name}
            type="button"
            className="annot-swatch"
            aria-label={t(`palette.${name}`)}
            aria-pressed={current === name}
            style={{ background: rgbToCss(color) }}
            onClick={() => setDefault(colorKey, name as ToolDefaults[typeof colorKey])}
          />
        ))}
      </div>
      {options.width && (
        <div className="tools-choices" role="group" aria-label={t('tools.width')}>
          {PEN_WIDTHS.map((width) => (
            <button
              key={width}
              type="button"
              className="tools-choice"
              aria-label={t('tools.points', { value: width })}
              aria-pressed={defaults.penWidth === width}
              onClick={() => setDefault('penWidth', width)}
            >
              <span className="tools-width-sample" style={{ height: width }} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      {options.fontSize && (
        <div className="tools-choices" role="group" aria-label={t('tools.fontSize')}>
          {FONT_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className="tools-choice"
              aria-label={t('tools.points', { value: size })}
              aria-pressed={defaults.fontSize === size}
              onClick={() => setDefault('fontSize', size)}
            >
              {size}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
