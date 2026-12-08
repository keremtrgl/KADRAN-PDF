// One line of a settings page: its name (and a note under it) on the left,
// the control that changes it on the right. A native field (select, input,
// textarea) given as the only child is labelled by the name and described
// by the note; any other control (a button) keeps its own name and is
// described by the note.
import { cloneElement, isValidElement, useId, type ReactNode } from 'react'
import './ui.css'

export interface SettingRowProps {
  label: string
  /** A note under the name: what the setting does, or why it is as it is. */
  hint?: string
  children: ReactNode
}

const FIELDS = new Set(['select', 'input', 'textarea'])

export function SettingRow({ label, hint, children }: SettingRowProps): React.JSX.Element {
  const baseId = useId()
  const hintId = hint ? `${baseId}-hint` : undefined
  const field = isValidElement<{ id?: string }>(children) && typeof children.type === 'string' && FIELDS.has(children.type)
  const fieldId = field ? (children.props.id ?? `${baseId}-field`) : undefined
  const control = isValidElement<{ id?: string; 'aria-describedby'?: string }>(children)
    ? cloneElement(children, { ...(fieldId ? { id: fieldId } : {}), ...(hintId ? { 'aria-describedby': hintId } : {}) })
    : children

  return (
    <div className="ui-setting-row">
      <div className="ui-setting-text">
        {fieldId ? (
          <label htmlFor={fieldId} className="ui-setting-label">
            {label}
          </label>
        ) : (
          <span className="ui-setting-label">{label}</span>
        )}
        {hint && (
          <span id={hintId} className="ui-setting-hint">
            {hint}
          </span>
        )}
      </div>
      <div className="ui-setting-control">{control}</div>
    </div>
  )
}
