// The search bar (Ctrl+F): a query box, "match case", the "3 / 12" counter
// and previous/next. The search starts once typing has paused, a new query
// cancels the one before, and the matches come in page by page.
import { CaseSensitive, ChevronDown, ChevronUp, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../../shared/ui/IconButton'
import type { EngineClient } from '../engine/client'
import type { Match } from '../search/find'
import type { SearchResults } from '../search/types'

/** How long typing has to pause before the search starts, in milliseconds. */
export const SEARCH_DELAY_MS = 250

export interface SearchBarProps {
  /** The document to search; another one starts the search over. */
  docId: string
  engine: Pick<EngineClient, 'search'>
  /** 0-based; the first match from this page on becomes the current one. */
  currentPage: number
  /** The document's layout revision (docModel's `allRev`): a new one (pages moved, went or came) searches again. */
  layoutRev: number
  /** Changes each time the query box is to take the focus (Ctrl+F again). */
  focusKey: number
  /** Called with what is to be highlighted, and with null when there is nothing. */
  onResults(results: SearchResults | null): void
  onClose(): void
}

interface State {
  docId: string
  matches: Match[]
  /** Index into `matches`; -1 while none is chosen. */
  active: number
  /** True when the search went through the whole document. */
  done: boolean
  /** Goes up each time the current match is to be brought into view; never back, not even for a new query. */
  revealKey: number
}

const initial = (docId: string): State => ({ docId, matches: [], active: -1, done: false, revealKey: 0 })

export function SearchBar({
  docId,
  engine,
  currentPage,
  layoutRev,
  focusKey,
  onResults,
  onClose
}: SearchBarProps): React.JSX.Element {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [state, setState] = useState<State>(() => initial(docId))
  const pageRef = useRef(currentPage)
  pageRef.current = currentPage

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusKey])

  // A new query, option, document or page layout: the old matches go at once, the new
  // search starts after the pause. Leaving (closing the bar, switching or
  // closing the tab) cancels it.
  useEffect(() => {
    // The reveal key keeps counting across queries: the viewer brings a
    // match into view only when the key is one it has not seen.
    setState((old) => ({ ...initial(docId), revealKey: old.revealKey }))
    if (query.trim() === '') return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      const from = pageRef.current
      engine
        .search(
          docId,
          query,
          caseSensitive,
          (found) =>
            setState((old) => {
              // The first match from the current page on becomes the current one.
              const choose = old.active < 0 && found[0].page >= from
              return {
                ...old,
                matches: [...old.matches, ...found],
                active: choose ? old.matches.length : old.active,
                revealKey: choose ? old.revealKey + 1 : old.revealKey
              }
            }),
          controller.signal
        )
        .then(
          () =>
            setState((old) =>
              // None after the current page: wrap around to the first.
              old.active < 0 && old.matches.length > 0
                ? { ...old, active: 0, revealKey: old.revealKey + 1, done: true }
                : { ...old, done: true }
            ),
          (error: unknown) => {
            if (controller.signal.aborted || (error as { name?: unknown } | null)?.name === 'AbortError') return
            console.error('The search failed:', error)
            setState((old) => ({ ...old, done: true }))
          }
        )
    }, SEARCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [docId, query, caseSensitive, engine, layoutRev])

  const byPage = useMemo(() => {
    const map = new Map<number, Match[]>()
    for (const match of state.matches) {
      const list = map.get(match.page)
      if (list) list.push(match)
      else map.set(match.page, [match])
    }
    return map
  }, [state.matches])
  const active = state.active >= 0 ? (state.matches[state.active] ?? null) : null

  useEffect(() => {
    onResults(byPage.size > 0 ? { docId: state.docId, byPage, active, revealKey: state.revealKey } : null)
  }, [state.docId, byPage, active, state.revealKey, onResults])
  // Closing the bar takes the highlights with it.
  useEffect(() => () => onResults(null), [onResults])

  const step = (dir: 1 | -1): void =>
    setState((old) => {
      const n = old.matches.length
      if (n === 0) return old
      const from = old.active < 0 ? (dir > 0 ? -1 : 0) : old.active
      return { ...old, active: (from + dir + n) % n, revealKey: old.revealKey + 1 }
    })

  const total = state.matches.length
  const empty = state.done && total === 0 && query.trim() !== ''

  return (
    <div className="searchbar" role="search">
      <input
        ref={inputRef}
        type="search"
        data-search-input=""
        className="searchbar-input"
        aria-label={t('search.label')}
        placeholder={t('search.placeholder')}
        spellCheck={false}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            step(e.shiftKey ? -1 : 1)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            onClose()
          }
        }}
      />
      <span className="searchbar-status" aria-live="polite">
        {total > 0 && (
          <span data-search-counter="" data-done={state.done ? '' : undefined}>
            {t('search.counter', { current: state.active >= 0 ? state.active + 1 : '–', total })}
          </span>
        )}
        {empty && <span className="searchbar-empty">{t('search.noResults')}</span>}
      </span>
      <IconButton
        icon={CaseSensitive}
        label={t('search.caseSensitive')}
        aria-pressed={caseSensitive}
        className={caseSensitive ? 'searchbar-toggle-on' : undefined}
        onClick={() => setCaseSensitive((was) => !was)}
      />
      <IconButton icon={ChevronUp} label={t('search.prev')} disabled={total === 0} onClick={() => step(-1)} />
      <IconButton icon={ChevronDown} label={t('search.next')} disabled={total === 0} onClick={() => step(1)} />
      <IconButton icon={X} label={t('search.close')} onClick={onClose} />
    </div>
  )
}
