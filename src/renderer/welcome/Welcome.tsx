// What the window shows while no document is open: a way to open one, the
// conversions and the merge that need none, the settings, the help, and the
// files opened lately.
import { CircleHelp, Combine, FileInput, FileText, FolderOpen, Images, Settings, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ConvertKind } from '../convert/ConvertDialogs'
import type { RecentEntry } from '../../shared/ipc'
import { ICON_STROKE, IconButton } from '../../shared/ui/IconButton'

export const MAX_WELCOME_RECENT = 8

export interface WelcomeProps {
  onOpen(): void
  /** A recent file was picked; whether it still exists is for the caller to find out. */
  onOpenRecent(path: string): void
  loadRecent(): Promise<RecentEntry[]>
  removeRecent(path: string): Promise<void>
  /** Asks for a conversion (its dialog). */
  onConvert(kind: Extract<ConvertKind, 'images-to-pdf' | 'word-to-pdf'>): void
  /** Opens the merge dialog without a document: the files to merge are all picked in it. */
  onMerge(): void
  /** Opens the settings dialog. */
  onSettings(): void
  /** Shows the help panel. */
  onHelp(): void
}

function folderOf(path: string): string {
  return path.slice(0, Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')))
}

export function Welcome({
  onOpen,
  onOpenRecent,
  loadRecent,
  removeRecent,
  onConvert,
  onMerge,
  onSettings,
  onHelp
}: WelcomeProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const [recent, setRecent] = useState<RecentEntry[]>([])

  useEffect(() => {
    let live = true
    loadRecent().then(
      (list) => live && setRecent(list.slice(0, MAX_WELCOME_RECENT)),
      (error: unknown) => console.error('The recent files could not be read:', error)
    )
    return () => {
      live = false
    }
  }, [loadRecent])

  const remove = (path: string): void => {
    setRecent((list) => list.filter((e) => e.path !== path))
    removeRecent(path).catch((error: unknown) => console.error('The recent file could not be removed:', error))
  }

  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })

  return (
    <div className="welcome">
      <div className="welcome-start">
        <button type="button" className="welcome-open" onClick={onOpen}>
          <FolderOpen size={20} strokeWidth={ICON_STROKE} aria-hidden="true" />
          {t('welcome.open')}
        </button>
        <p className="welcome-hint">{t('welcome.dropHint')}</p>
        <div className="welcome-convert" role="group" aria-labelledby="welcome-convert-title">
          <span id="welcome-convert-title" className="welcome-hint">
            {t('convert.section')}
          </span>
          <button type="button" className="button welcome-convert-button" onClick={() => onConvert('images-to-pdf')}>
            <Images size={16} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t('convert.images.label')}
          </button>
          <button type="button" className="button welcome-convert-button" onClick={() => onConvert('word-to-pdf')}>
            <FileInput size={16} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t('convert.wordToPdf.label')}
          </button>
        </div>
        <div className="welcome-more">
          <button type="button" className="button welcome-convert-button" onClick={() => onMerge()}>
            <Combine size={16} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t('pages.merge.label')}
          </button>
        </div>
        <div className="welcome-more">
          <button type="button" className="button welcome-convert-button" onClick={() => onSettings()}>
            <Settings size={16} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t('settings.title')}
          </button>
          <button type="button" className="button welcome-convert-button" onClick={() => onHelp()}>
            <CircleHelp size={16} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t('help.title')}
          </button>
        </div>
      </div>
      {recent.length > 0 && (
        <section className="welcome-recent" aria-labelledby="welcome-recent-title">
          <h2 id="welcome-recent-title" className="welcome-recent-title">
            {t('welcome.recent')}
          </h2>
          <ul className="welcome-list">
            {recent.map((e) => (
              <li key={e.path} className="welcome-item">
                <button type="button" className="welcome-file" onClick={() => onOpenRecent(e.path)}>
                  <FileText size={18} strokeWidth={ICON_STROKE} aria-hidden="true" className="welcome-file-icon" />
                  <span className="welcome-file-text">
                    <span className="welcome-file-name">{e.name}</span>
                    <span className="welcome-file-folder">{folderOf(e.path)}</span>
                  </span>
                  <span className="welcome-file-date">{date.format(e.openedAt)}</span>
                </button>
                <IconButton icon={X} label={t('welcome.remove')} onClick={() => remove(e.path)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
