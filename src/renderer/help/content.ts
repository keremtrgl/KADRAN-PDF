// The help pages of a language: content/<lang>.md, loaded the first time
// the help is shown in that language. Each file is a chunk of its own, so
// only the language asked for is read, and none at the app's start.
import { parseHelp, type HelpPage } from '../../shared/help/helpDoc'
import { FALLBACK_LANG, type Lang } from '../../shared/lang'

const FILES = import.meta.glob<string>('./content/*.md', { query: '?raw', import: 'default' })

const loaded = new Map<string, Promise<HelpPage[]>>()

/** The help pages in that language; a language without a help file gets the English ones. */
export function loadHelp(lang: Lang): Promise<HelpPage[]> {
  const name = FILES[`./content/${lang}.md`] ? lang : FALLBACK_LANG
  let pages = loaded.get(name)
  if (!pages) {
    pages = FILES[`./content/${name}.md`]().then(parseHelp)
    // A failed load is tried again next time.
    pages.catch(() => loaded.delete(name))
    loaded.set(name, pages)
  }
  return pages
}
