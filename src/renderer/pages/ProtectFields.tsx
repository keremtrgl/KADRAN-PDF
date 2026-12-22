// The fields of a new password: the password to open the file, the owner
// password, each typed twice, and what the file permits. Shared by the
// password dialog and by the dialogs that make files from an encrypted
// document [KS-4]. The passwords live only in this component's state: they
// are gone once it goes, and they reach nothing but `onChange`.
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { canonicalProtect } from '../engine/ops'
import type { ProtectSpec } from '../engine/types'

type Allow = ProtectSpec['allow']

interface Fields {
  user: string
  userAgain: string
  owner: string
  ownerAgain: string
  allow: Allow
}

const EMPTY: Fields = {
  user: '',
  userAgain: '',
  owner: '',
  ownerAgain: '',
  allow: { print: true, copy: true, annotate: true, form: true, pages: true }
}

const ALLOW_KEYS: [keyof Allow, string][] = [
  ['print', 'pages.protect.allowPrint'],
  ['copy', 'pages.protect.allowCopy'],
  ['annotate', 'pages.protect.allowAnnotate'],
  ['form', 'pages.protect.allowForm'],
  ['pages', 'pages.protect.allowPages']
]

/** The longest password, in characters (code points). */
const MAX_PASSWORD = 64

/** What is wrong with the fields so far, as an i18n key; null when nothing typed so far is wrong. */
function problemOf(f: Fields): string | null {
  const passwords = [f.user, f.userAgain, f.owner, f.ownerAgain]
  // MuPDF splits its save options at commas [KS-7].
  if (passwords.some((p) => p.includes(','))) return 'pages.protect.noComma'
  if (passwords.some((p) => [...p].length > MAX_PASSWORD)) return 'pages.protect.length'
  if (f.user !== '' && f.user === f.owner) return 'pages.protect.same'
  const differs = (first: string, again: string): boolean => again !== '' && again !== first
  if (differs(f.user, f.userAgain) || differs(f.owner, f.ownerAgain)) return 'pages.protect.mismatch'
  return null
}

/** True when one password is typed twice and nothing of the other yet: nothing is wrong, but both are needed. */
function needsOther(f: Fields): boolean {
  const done = (first: string, again: string): boolean => first !== '' && again === first
  const none = (first: string, again: string): boolean => first === '' && again === ''
  return (
    (done(f.user, f.userAgain) && none(f.owner, f.ownerAgain)) || (done(f.owner, f.ownerAgain) && none(f.user, f.userAgain))
  )
}

/** The spec the fields make: null until both passwords are typed twice and nothing is wrong. */
function specOf(f: Fields): ProtectSpec | null {
  if (problemOf(f) || f.user === '' || f.owner === '' || f.userAgain !== f.user || f.ownerAgain !== f.owner) return null
  return canonicalProtect({ user: f.user, owner: f.owner, allow: f.allow })
}

export interface ProtectFieldsProps {
  /** Called on every change: the spec, or null while it is not complete or not valid. */
  onChange(spec: ProtectSpec | null): void
}

export function ProtectFields({ onChange }: ProtectFieldsProps): React.JSX.Element {
  const { t } = useTranslation()
  const id = useId()
  const [fields, setFields] = useState(EMPTY)
  const problem = problemOf(fields)

  const update = (patch: Partial<Fields>): void => {
    const next = { ...fields, ...patch }
    setFields(next)
    onChange(specOf(next))
  }

  const password = (key: 'user' | 'userAgain' | 'owner' | 'ownerAgain', label: string) => (
    <div className="page-dialog-field">
      <label htmlFor={`${id}-${key}`}>{t(label)}</label>
      <input
        id={`${id}-${key}`}
        className="page-dialog-input"
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={fields[key]}
        aria-invalid={problem !== null && fields[key] !== ''}
        aria-describedby={`${id}-problem`}
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </div>
  )

  return (
    <div className="page-dialog-protect">
      {password('user', 'pages.protect.userPassword')}
      {password('userAgain', 'pages.protect.userAgain')}
      {password('owner', 'pages.protect.ownerPassword')}
      {password('ownerAgain', 'pages.protect.ownerAgain')}
      <fieldset className="page-dialog-fieldset">
        <legend>{t('pages.protect.allow')}</legend>
        {ALLOW_KEYS.map(([key, label]) => (
          <label key={key} className="page-dialog-check">
            <input
              type="checkbox"
              checked={fields.allow[key]}
              onChange={(e) => update({ allow: { ...fields.allow, [key]: e.target.checked } })}
            />
            {t(label)}
          </label>
        ))}
      </fieldset>
      <p id={`${id}-problem`} className="page-dialog-problem" role="alert">
        {problem ? t(problem) : needsOther(fields) ? t('pages.protect.needBoth') : ''}
      </p>
    </div>
  )
}

/** A password for the output asked for: null for none, 'incomplete' while its fields are not done. */
export type OutputProtection = ProtectSpec | null | 'incomplete'

/**
 * For a dialog that makes files from an encrypted document: says that they
 * will have no password [KS-4], with a box (off at first) that brings the
 * password fields.
 */
export function ProtectOutput({ onChange }: { onChange(protection: OutputProtection): void }): React.JSX.Element {
  const { t } = useTranslation()
  const [on, setOn] = useState(false)
  return (
    <div className="page-dialog-output">
      <p className="page-dialog-note">{t('pages.encryptedOutput')}</p>
      <label className="page-dialog-check">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            setOn(e.target.checked)
            onChange(e.target.checked ? 'incomplete' : null)
          }}
        />
        {t('pages.protectOutput')}
      </label>
      {on && <ProtectFields onChange={(spec) => onChange(spec ?? 'incomplete')} />}
    </div>
  )
}
