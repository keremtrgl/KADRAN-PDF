// Asks what to do when a save cannot go on as it is (see saveFlow's
// SaveProblem): overwrite a file that changed on disk, save to another file,
// or leave it. The text says why, and suggests Save As where that helps.
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'
import { choicesFor, type SaveChoice, type SaveProblem } from '../state/saveFlow'

export interface SaveProblemDialogProps {
  problem: SaveProblem
  /** Esc and closing the dialog answer 'cancel'. */
  onChoose(choice: SaveChoice): void
}

/** The i18n key of the problem's text. */
function messageKey(problem: SaveProblem): string {
  switch (problem.kind) {
    case 'changed-on-disk':
      return 'save.changedOnDisk'
    case 'open-elsewhere':
      return 'save.openElsewhere'
    case 'too-large':
      return 'save.tooLarge'
    case 'error':
      return `save.error.${problem.code}`
    case 'engine':
      return problem.reason === 'repaired-after-open' ? 'save.engine.repairedAfterOpen' : 'save.engine.failed'
    case 'not-reloaded':
      return 'save.notReloaded'
    case 'breaks-signatures':
      return 'save.breaksSignatures.message'
  }
}

const TITLES: Partial<Record<SaveProblem['kind'], string>> = {
  'changed-on-disk': 'save.titleChanged',
  'not-reloaded': 'save.titleNotReloaded',
  'breaks-signatures': 'save.breaksSignatures.title'
}

const LABELS: Record<SaveChoice, string> = {
  overwrite: 'save.overwrite',
  'save-as': 'save.saveAs',
  continue: 'save.breaksSignatures.continue',
  cancel: 'save.cancel'
}

export function SaveProblemDialog({ problem, onChoose }: SaveProblemDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const choices = choicesFor(problem)
  // Nothing to choose: the dialog only tells, and its one button is OK.
  const only = choices.length === 1
  // Buttons from the least to the most suggested one, which sits last (right)
  // like the other dialogs' primary button; the dialog's focus starts on the
  // first, the least risky one.
  const ordered = [...choices].reverse()
  return (
    <Dialog
      title={t(TITLES[problem.kind] ?? 'save.titleFailed')}
      open
      onClose={() => onChoose('cancel')}
    >
      <p className="save-problem-text">{t(messageKey(problem), { name: problem.name })}</p>
      <div className="dialog-actions">
        {ordered.map((choice) => (
          <button
            key={choice}
            type="button"
            className={choice === choices[0] ? 'button button-primary' : 'button'}
            data-save-choice={choice}
            onClick={() => onChoose(choice)}
          >
            {only ? t('save.ok') : t(LABELS[choice])}
          </button>
        ))}
      </div>
    </Dialog>
  )
}
