// The pages of a conversion dialog: a choice among some kinds, and a box for
// page ranges.
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PagesChoice } from './pagesChoice'

export interface PagesFieldProps {
  /** The kinds offered, each with its label, in order. */
  kinds: readonly (readonly [PagesChoice['kind'], string])[]
  choice: PagesChoice
  /** The ranges typed do not read. */
  wrong: boolean
  /** The element that says what is wrong. */
  problemId: string
  onChange(choice: PagesChoice): void
}

export function PagesField({ kinds, choice, wrong, problemId, onChange }: PagesFieldProps): React.JSX.Element {
  const { t } = useTranslation()
  const id = useId()
  // Kept while another kind is chosen.
  const [text, setText] = useState('')
  return (
    <>
      <fieldset className="page-dialog-fieldset">
        <legend>{t('pages.section')}</legend>
        {kinds.map(([kind, label]) => (
          <label key={kind} className="page-dialog-check">
            <input
              type="radio"
              name={`${id}-pages`}
              checked={choice.kind === kind}
              onChange={() => onChange(kind === 'ranges' ? { kind, text } : { kind })}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {choice.kind === 'ranges' && (
        <div className="page-dialog-field">
          <label htmlFor={`${id}-ranges`}>{t('pages.split.ranges')}</label>
          <input
            id={`${id}-ranges`}
            type="text"
            className="page-dialog-input"
            value={choice.text}
            placeholder={t('pages.split.rangesHint')}
            spellCheck={false}
            aria-invalid={wrong}
            aria-describedby={problemId}
            onChange={(e) => {
              setText(e.target.value)
              onChange({ kind: 'ranges', text: e.target.value })
            }}
          />
        </div>
      )}
    </>
  )
}

/** The ranges of `choice` do not read (`pages`, see `choosePages`, is null); true only once something was typed. */
export function rangesWrong(choice: PagesChoice, pages: number[] | null): boolean {
  return choice.kind === 'ranges' && choice.text.trim() !== '' && pages === null
}
