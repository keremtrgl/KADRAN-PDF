// A button that shows only an icon. Its label is the accessible name and,
// with the shortcut, the tooltip: "Zoom in (Ctrl++)".
import type { LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Tooltip } from './Tooltip'
import './ui.css'

export const ICON_SIZE = 18
export const ICON_STROKE = 1.75

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: LucideIcon
  label: string
  shortcut?: string
  /** The tooltip instead of the label (with the shortcut): why the button is off, say. */
  tip?: string
  /** Drawn after the icon, e.g. the current zoom. */
  children?: ReactNode
}

export function IconButton({
  icon: Icon,
  label,
  shortcut,
  tip,
  className,
  children,
  type = 'button',
  ...rest
}: IconButtonProps): React.JSX.Element {
  return (
    <Tooltip text={tip ?? (shortcut ? `${label} (${shortcut})` : label)}>
      <button
        {...rest}
        type={type}
        aria-label={label}
        className={className ? `ui-icon-button ${className}` : 'ui-icon-button'}
      >
        {children}
        <Icon size={ICON_SIZE} strokeWidth={ICON_STROKE} aria-hidden="true" />
      </button>
    </Tooltip>
  )
}
