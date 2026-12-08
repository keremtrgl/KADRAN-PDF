// The help panel: on the right of the window, beside the document, which
// keeps working meanwhile (not modal). A search box, then the contents, the
// search hits or a page; Back goes to what was shown before, × or Esc
// closes it and gives the focus back to where it was. The pages are those
// of the language shown, loaded again when the language changes. App loads
// this module the first time the help is asked for (React.lazy): nothing App
// loads at its start may import from this folder, types aside.
import { ArrowLeft, List, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HelpPage, HelpResolver } from '../../shared/help/helpDoc'
import { searchHelp } from '../../shared/help/searchHelp'
import { FALLBACK_LANG, LANGS, type Lang } from '../../shared/lang'
import { HelpView } from '../../shared/ui/HelpView'
import { IconButton } from '../../shared/ui/IconButton'
import { ShortcutsTab } from '../settings/ShortcutsTab'
import { NATIVE_SELECT_ALL_ATTR, SHORTCUTS, formatShortcut, type CommandId } from '../shortcuts'
import { loadHelp } from './content'
import { GENERATED_PAGES, HELP_ICONS, HELP_TOC } from './toc'

export interface HelpPanelProps {
  /** The page to show; a new one is gone to (Back comes back). Without it the contents show. */
  page?: string
  /**
   * Counts the requests to show the help: a new count while the panel is
   * open goes to `page` again (also when it is the same one), or without a
   * page puts the focus in the search box (F1 again).
   */
  request?: number
  onClose(): void
  /** Opens the settings dialog, on that tab. */
  openSettings(tab?: string): void
}

/** What the body shows: a page by its id, or the contents (null). */
type View = string | null

function asLang(language: string): Lang {
  return (LANGS as readonly string[]).includes(language) ? (language as Lang) : FALLBACK_LANG
}

export default function HelpPanel({ page, request, onClose, openSettings }: HelpPanelProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const lang = asLang(i18n.language)
  const [loaded, setLoaded] = useState<{ lang: Lang; pages: HelpPage[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [view, setView] = useState<View>(page ?? null)
  const [history, setHistory] = useState<View[]>([])
  const [query, setQuery] = useState('')
  // Where the focus was when the panel opened: it goes back there on close.
  const [returnTo] = useState(() => document.activeElement)
  const rootRef = useRef<HTMLElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    searchRef.current?.focus()
  }, [])

  useEffect(() => {
    let live = true
    setFailed(false)
    loadHelp(lang).then(
      (pages) => live && setLoaded({ lang, pages }),
      (error: unknown) => {
        console.error('The help could not be loaded:', error)
        if (live) setFailed(true)
      }
    )
    return () => {
      live = false
    }
  }, [lang])

  const go = (to: View): void => {
    if (to !== view) {
      setHistory((list) => [...list, view])
      setView(to)
    }
    setQuery('')
    bodyRef.current?.scrollTo?.({ top: 0 })
    // A hit or a link that was clicked is gone: the page takes the focus.
    if (!rootRef.current?.contains(document.activeElement) || document.activeElement === searchRef.current) return
    bodyRef.current?.focus()
  }

  // Asked for again while open: the menu's "Keyboard shortcuts", or F1.
  const asked = useRef({ page, request })
  useEffect(() => {
    if (page === asked.current.page && request === asked.current.request) return
    asked.current = { page, request }
    if (page === undefined) searchRef.current?.focus()
    else go(page)
    // go() reads the current view; only a new request is to run this.
  }, [page, request])

  const back = (): void => {
    if (history.length === 0) return
    setView(history[history.length - 1])
    setHistory((list) => list.slice(0, -1))
    setQuery('')
    bodyRef.current?.focus()
  }

  const close = (): void => {
    const focus = document.activeElement
    const inside = !focus || focus === document.body || rootRef.current?.contains(focus)
    if (inside && returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus()
    onClose()
  }

  const resolve = useMemo(
    (): HelpResolver => ({
      shortcut: (command) => (Object.hasOwn(SHORTCUTS, command) ? formatShortcut(command as CommandId, t) : null),
      ui: (key) => t(key),
      icon: (name) => HELP_ICONS[name] ?? null
    }),
    [t]
  )

  const pages = loaded?.pages ?? null
  const byId = useMemo(() => new Map((pages ?? []).map((p) => [p.id, p])), [pages])
  const hits = useMemo(() => (pages && query.trim() ? searchHelp(pages, query, resolve) : null), [pages, query, resolve])
  const shown = view === null ? undefined : byId.get(view)

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      return
    }
    // Ctrl+A outside the search box selects the help's text, not the window's.
    const target = e.target as HTMLElement
    if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a' && target !== searchRef.current && bodyRef.current) {
      e.preventDefault()
      const range = document.createRange()
      range.selectNodeContents(bodyRef.current)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
    }
  }

  let body: React.ReactNode
  if (failed) body = <p className="help-panel-message">{t('help.loadFailed')}</p>
  else if (!pages) body = null
  else if (hits) {
    body =
      hits.length === 0 ? (
        <p className="help-panel-message" role="status">
          {t('help.noResults')}
        </p>
      ) : (
        <ul className="help-results" aria-label={t('help.results')}>
          {hits.map((hit) => (
            <li key={hit.id}>
              <button type="button" className="help-result" onClick={() => go(hit.id)}>
                <span className="help-result-title">{hit.title}</span>
                <span className="help-result-snippet">{hit.snippet}</span>
              </button>
            </li>
          ))}
        </ul>
      )
  } else if (shown) {
    body = (
      <>
        <HelpView page={shown} resolve={resolve} onPage={(id) => go(id)} onSettings={(tab) => openSettings(tab)} />
        {GENERATED_PAGES.includes(shown.id) && <ShortcutsTab />}
      </>
    )
  } else {
    body = (
      <nav className="help-toc" aria-label={t('help.contents')}>
        {HELP_TOC.map((group) => (
          <section key={group.group} className="help-toc-group">
            <h2 className="help-toc-title">{t(`help.groups.${group.group}`)}</h2>
            <ul className="help-toc-list">
              {group.pages.map((id) => {
                const entry = byId.get(id)
                return (
                  entry && (
                    <li key={id}>
                      <button type="button" className="help-toc-item" onClick={() => go(id)}>
                        {entry.title}
                      </button>
                    </li>
                  )
                )
              })}
            </ul>
          </section>
        ))}
      </nav>
    )
  }

  return (
    <aside
      ref={rootRef}
      className="help-panel"
      aria-label={t('help.title')}
      {...{ [NATIVE_SELECT_ALL_ATTR]: '' }}
      lang={loaded?.lang ?? lang}
      onKeyDown={onKeyDown}
    >
      <div className="help-panel-head">
        <IconButton icon={ArrowLeft} label={t('help.back')} disabled={history.length === 0} onClick={back} />
        <IconButton icon={List} label={t('help.contents')} onClick={() => go(null)} />
        <span className="help-panel-title">{t('help.title')}</span>
        <IconButton icon={X} label={t('help.close')} onClick={close} />
      </div>
      <div className="help-panel-search">
        <input
          ref={searchRef}
          type="search"
          className="help-panel-input"
          data-help-search=""
          aria-label={t('help.search')}
          placeholder={t('help.search')}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={(e) => {
            // Enter opens the first hit.
            if (e.key === 'Enter' && hits && hits.length > 0) {
              e.preventDefault()
              go(hits[0].id)
              bodyRef.current?.focus()
            }
          }}
        />
      </div>
      <div ref={bodyRef} className="help-panel-body" tabIndex={-1}>
        {body}
      </div>
    </aside>
  )
}
