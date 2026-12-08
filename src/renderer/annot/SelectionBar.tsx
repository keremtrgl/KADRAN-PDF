// The small bar over the selected annotation: colour swatches, "Comment"
// and "Delete" when the annotation may be changed, or a line saying it is
// locked when it may not (with "Comment" still there, to read the comment).
import { Lock, MessageSquare, Trash2 } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { paletteFor, rgbToCss, sameColor } from '../../shared/palette'
import { IconButton } from '../../shared/ui/IconButton'
import type { AnnotInfo, Rgb } from '../engine/types'
import type { AnnotCaps } from './caps'

/** Kinds drawn see-through over the text, which take the light markup colours. */
const MARKUP_KINDS = new Set(['highlight', 'note'])

/** Room the bar needs above the frame; with less it goes below it. */
const ROOM_ABOVE_PX = 44
const GAP_PX = 6

export interface SelectionBarProps {
  annot: AnnotInfo
  caps: AnnotCaps
  /** The selection frame, in CSS pixels inside the page's box. */
  frame: { left: number; top: number; width: number; height: number }
  /** True while the document is being saved: nothing can be changed meanwhile. */
  busy: boolean
  /**
   * Why nothing can be changed (the annotation is locked, or the document
   * does not permit annotating), shown instead of the buttons; '' otherwise.
   */
  lockText: string
  onRecolor(color: Rgb): void
  onDelete(): void
  /** Opens the annotation's comment (NotePopover), or the text of free text in place. */
  onComment?(): void
  /** The comment box is open. */
  commentOpen?: boolean
}

export function SelectionBar({
  annot,
  caps,
  frame,
  busy,
  lockText,
  onRecolor,
  onDelete,
  onComment,
  commentOpen = false
}: SelectionBarProps): React.JSX.Element {
  const { t } = useTranslation()
  const above = frame.top >= ROOM_ABOVE_PX
  const style: React.CSSProperties = above
    ? { left: frame.left, top: frame.top - GAP_PX, transform: 'translateY(-100%)' }
    : { left: frame.left, top: frame.top + frame.height + GAP_PX }
  const ref = useRef<HTMLDivElement>(null)
  // A comment that may not be changed may still be read; free text shows its text itself.
  const readComment = !caps.editText && annot.kind !== 'freetext'
  const comment = (
    <IconButton
      icon={MessageSquare}
      label={t('annot.comment')}
      disabled={!onComment || (busy && !readComment)}
      aria-expanded={annot.kind === 'freetext' ? undefined : commentOpen}
      onClick={onComment}
    />
  )
  // The bar goes (Esc, Delete) while one of its buttons has the focus: the
  // document area takes it, so the keys keep working.
  useLayoutEffect(() => {
    const bar = ref.current
    return () => {
      if (!bar?.contains(document.activeElement)) return
      queueMicrotask(() => {
        const now = document.activeElement
        if (!now || now === document.body || !now.isConnected) document.querySelector<HTMLElement>('.app-content')?.focus()
      })
    }
  }, [])
  return (
    <div
      ref={ref}
      data-annot-ui=""
      className="annot-bar"
      role="toolbar"
      aria-label={t('annot.selected', { kind: t(`annot.kind.${annot.kind}`) })}
      style={style}
    >
      {lockText ? (
        <span className="annot-bar-locked">
          <Lock size={14} aria-hidden="true" />
          {lockText}
          {readComment && comment}
        </span>
      ) : (
        <>
          {caps.recolor && (
            <span className="annot-swatches" role="group" aria-label={t('annot.color')}>
              {paletteFor(MARKUP_KINDS.has(annot.kind)).map(([name, color]) => (
                <button
                  key={name}
                  type="button"
                  className="annot-swatch"
                  aria-label={t(`palette.${name}`)}
                  aria-pressed={sameColor(annot.color, color)}
                  disabled={busy}
                  style={{ background: rgbToCss(color) }}
                  onClick={() => onRecolor(color)}
                />
              ))}
            </span>
          )}
          {(caps.editText || readComment) && comment}
          {caps.remove && <IconButton icon={Trash2} label={t('annot.delete')} disabled={busy} onClick={onDelete} />}
        </>
      )}
    </div>
  )
}
