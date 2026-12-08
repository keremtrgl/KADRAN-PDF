// Where and how to install: the folder (with the space it needs and the
// space free), the shortcuts, the file types, and for whom. An update or a
// reinstall keeps the folder and the scope it was installed with. A setup
// running with administrator rights installs only for everyone: one user's
// copy is installed by that user's own, unelevated setup.
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldCheck } from 'lucide-react'
import type { Lang } from '../../../src/shared/lang'
import { SettingRow } from '../../../src/shared/ui/SettingRow'
import type { Choices, DirCheck, DirProblem, Scope } from '../api'
import { formatBytes } from '../format'
import { Heading } from '../parts'

/** The folder's check: not yet back, back, or failed (Windows could not be asked). */
export type Checked = DirCheck | 'pending' | 'failed'

const PROBLEM_KEYS: Record<DirProblem, string> = {
  'not-absolute': 'notAbsolute',
  'drive-root': 'driveRoot',
  'system-folder': 'systemFolder',
  'not-in-program-files': 'notInProgramFiles',
  link: 'link',
  'not-empty': 'notEmpty',
  'not-writable': 'notWritable'
}

/** Why the program cannot go to the checked folder (a text key), or null when it can. */
export function folderTrouble(check: Checked, required: number): string | null {
  if (check === 'pending') return null
  if (check === 'failed') return 'installer.errors.unknown'
  if (check.problem !== null) return `installer.options.problems.${PROBLEM_KEYS[check.problem] ?? 'notWritable'}`
  if (check.freeBytes !== null && check.freeBytes < required) return 'installer.errors.diskFull'
  return null
}

export interface OptionsProps {
  lang: Lang
  /** An update or a reinstall: the folder and the scope stay. */
  locked: boolean
  /** The setup runs with administrator rights: for everyone only. */
  elevated: boolean
  dir: string
  check: Checked
  required: number
  scope: Scope
  choices: Choices
  /** Why the last Install did not start (a text key), if it did not. */
  refusal: string | null
  onPick(): void
  onScope(scope: Scope): void
  onChoices(choices: Choices): void
}

export function Options(props: OptionsProps): React.JSX.Element {
  const { t } = useTranslation()
  const noteId = useId()
  const elevatedId = useId()
  const { check, choices, lang, locked, elevated } = props
  const scopeLocked = locked || elevated
  const trouble = folderTrouble(check, props.required)
  const free = typeof check === 'object' ? check.freeBytes : null
  const required = formatBytes(props.required, lang)
  const tick = (key: keyof Choices) => (e: React.ChangeEvent<HTMLInputElement>) => props.onChoices({ ...choices, [key]: e.target.checked })

  return (
    <>
      <Heading>{t('installer.options.title')}</Heading>
      <SettingRow label={t('installer.options.folder')} hint={props.dir}>
        {/* A native button, so the row describes it by the folder's path. */}
        <button type="button" className="setup-button" disabled={locked} onClick={props.onPick}>
          {t('installer.buttons.change')}
        </button>
      </SettingRow>
      <p className="setup-space">
        {free === null
          ? t('installer.options.spaceUnknown', { required })
          : t('installer.options.space', { required, free: formatBytes(free, lang) })}
      </p>
      {locked && <p className="setup-hint">{t('installer.options.locked')}</p>}
      {trouble && (
        <p role="alert" className="setup-problem">
          {t(trouble)}
        </p>
      )}
      <SettingRow label={t('installer.options.startMenu')}>
        <input type="checkbox" checked={choices.startMenuShortcut} onChange={tick('startMenuShortcut')} />
      </SettingRow>
      <SettingRow label={t('installer.options.desktop')}>
        <input type="checkbox" checked={choices.desktopShortcut} onChange={tick('desktopShortcut')} />
      </SettingRow>
      <SettingRow label={t('installer.options.associate')}>
        <input type="checkbox" checked={choices.associate} onChange={tick('associate')} />
      </SettingRow>
      <SettingRow label={t('installer.options.scope')}>
        <div
          role="radiogroup"
          aria-label={t('installer.options.scope')}
          aria-describedby={elevated ? elevatedId : undefined}
          className="setup-scopes"
        >
          <label className="setup-choice">
            <input
              type="radio"
              name="setup-scope"
              checked={props.scope === 'user'}
              disabled={scopeLocked}
              onChange={() => props.onScope('user')}
            />
            {t('installer.options.scopeUser')}
          </label>
          <label className="setup-choice">
            <input
              type="radio"
              name="setup-scope"
              checked={props.scope === 'machine'}
              disabled={scopeLocked}
              aria-describedby={noteId}
              onChange={() => props.onScope('machine')}
            />
            {t('installer.options.scopeMachine')}
          </label>
          <span id={noteId} className="setup-admin-note">
            <ShieldCheck size={14} aria-hidden="true" />
            {t('installer.options.adminNote')}
          </span>
        </div>
      </SettingRow>
      {elevated && (
        <p id={elevatedId} className="setup-hint">
          {t('installer.options.elevatedNote')}
        </p>
      )}
      {props.refusal && (
        <p role="alert" className="setup-problem">
          {t(props.refusal)}
        </p>
      )}
    </>
  )
}
