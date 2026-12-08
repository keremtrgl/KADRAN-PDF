// A few short choices of a conversion dialog.
import { useId } from 'react'

export interface RadiosProps<T> {
  legend: string
  options: readonly T[]
  label(option: T): string
  value: T
  onChange(value: NoInfer<T>): void
}

/** A few short choices in one row. */
export function Radios<T extends string | number>({ legend, options, label, value, onChange }: RadiosProps<T>): React.JSX.Element {
  const name = useId()
  return (
    <fieldset className="page-dialog-fieldset">
      <legend>{legend}</legend>
      <div className="page-dialog-row">
        {options.map((option) => (
          <label key={option} className="page-dialog-check">
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
            {label(option)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
