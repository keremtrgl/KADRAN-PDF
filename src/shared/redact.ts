// Hides, in a text the user may pass on (a bug report), what would tell who
// they are or what they work on. Pure: no Node, DOM or Electron imports.

/** What `redact` hides besides paths, e-mail addresses and file names. */
export interface RedactSecrets {
  /** The Windows user name. */
  userName: string
  /** The user's home folder; its last part counts as a user name too. */
  home: string
  /**
   * Paths or names of files the user worked with (open, recent, written):
   * these paths, their names, and their names without the extension, are
   * hidden whole wherever they show, also without a path or an extension.
   */
  names?: readonly string[]
}

// Each kind is first marked with a character of the private use area, so a
// later rule never matches inside an earlier one's mark (a user named
// "path", say); the marks become the visible ones at the end. The same
// characters in the input are replaced first, so it cannot fake a mark.
const MARK = { path: '\uE000', user: '\uE001', email: '\uE002', file: '\uE003' } as const
const MARKS = /[\uE000-\uE003]/g
const SHOWN: Record<string, string> = {
  [MARK.path]: '<path>',
  [MARK.user]: '<user>',
  [MARK.email]: '<email>',
  [MARK.file]: '<file>'
}

/**
 * A path on a drive (`C:\…`, `C:/…`) or a UNC path (`\\server\share\…`,
 * `\\?\C:\…`). A name may hold spaces, apostrophes and backticks
 * ("Ahmet'in Kira Sözleşmesi.pdf"), so a path runs to the first character
 * no Windows name may hold (`: * ? " < > |`), a control character or the
 * end of the line: more than the path is hidden rather than part of a name
 * left (a closing quote goes with it).
 */
const DRIVE_OR_UNC = /(?<![\p{L}\p{N}])[A-Za-z]:[\\/][^:*?"<>|\u0000-\u001f]*|\\\\(?:[?.]\\(?:[A-Za-z]:)?)?[^:*?"<>|\u0000-\u001f]*/gu
/** A `file:` address, to the first space, double quote or bracket (an apostrophe may be in a name). */
const FILE_URL = /\bfile:[^\s"<>|()[\]]*/giu
/**
 * An e-mail address, and those written right after it without a space
 * between (`a@b.com%c@d.org`). An address starts where its run of such
 * characters does: tried from inside a long run, the rule would take a time
 * that grows with the run's square.
 */
const EMAIL = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+(?:[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)*/gu
/**
 * A bare file name of a kind people keep their work in: a run of characters
 * a name may hold, to its last such extension. It starts where the run
 * does, so each run is tried once and the time stays linear (bounding the
 * name to Windows' 255 characters instead still tries every place in a long
 * run). A run longer than any name that ends like one is hidden whole, its
 * head too, rather than left in part.
 */
const FILE_NAME = /(?<![^\s\\/:*?"<>|\uE000-\uE003])[^\s\\/:*?"<>|\uE000-\uE003]+\.(?:pdf|docx|doc|odt|rtf|txt|png|jpg|jpeg)(?![\p{L}\p{N}])/giu

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * A pattern whose i's match the Turkish ones too: a case-insensitive rule
 * takes neither "İ" for "i" nor a lowered key's "i" + U+0307 for "İ".
 */
const loose = (pattern: string): string => pattern.replace(/i̇|[iıİ]/gi, '[iıİI]̇?')

/** A path's pattern that takes `\` and `/` for each other. */
const pathPattern = (path: string): string => escape(path).replace(/\\\\|\//g, '[\\\\/]')

/** A rule that hides any of `patterns` (case-insensitive) where it stands as a whole word. */
function wordsRule(patterns: string[]): RegExp | null {
  const unique = [...new Set(patterns.filter((pattern) => pattern !== ''))].sort((a, b) => b.length - a.length)
  if (unique.length === 0) return null
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${unique.map(loose).join('|')})(?![\\p{L}\\p{N}_])`, 'giu')
}

/** Keeps the spaces a match ended in outside its mark. */
const marked = (mark: string) => (match: string) => mark + match.slice(match.trimEnd().length)

/** The last part of a path. */
const lastPart = (path: string): string => path.split(/[\\/]/).pop()?.trim() ?? ''

/**
 * The paths in `secrets.names` → `<path>`, then their names (with and
 * without the extension) → `<file>`, each hidden whole before any other
 * rule runs; then drive and UNC paths and `file:` addresses → `<path>`;
 * e-mail addresses → `<email>`; the user name → `<user>`; bare file names
 * (`.pdf .docx .doc .odt .rtf .txt .png .jpg .jpeg`) → `<file>`. Over-hides
 * rather than leaves part of a name.
 */
export function redact(text: string, secrets: RedactSecrets): string {
  let out = text.replace(MARKS, '\uFFFD')

  const known = (secrets.names ?? []).map((path) => path.trim()).filter((path) => path !== '')
  const pathsRule = wordsRule(known.filter((path) => /[\\/]/.test(path)).map(pathPattern))
  if (pathsRule) out = out.replace(pathsRule, MARK.path)
  const names = known.flatMap((path) => {
    const name = lastPart(path)
    const dot = name.lastIndexOf('.')
    const stem = dot > 0 ? name.slice(0, dot) : ''
    return [name, ...(stem.trim().length >= 3 ? [stem] : [])]
  })
  const namesRule = wordsRule(names.map(escape))
  if (namesRule) out = out.replace(namesRule, MARK.file)

  // The home folder is on a drive, so the path rule hides it with the rest.
  out = out.replace(FILE_URL, MARK.path).replace(DRIVE_OR_UNC, marked(MARK.path)).replace(EMAIL, MARK.email)

  const users = [secrets.userName.trim(), lastPart(secrets.home)].filter((name) => name.length >= 2)
  const usersRule = wordsRule(users.map(escape))
  if (usersRule) out = out.replace(usersRule, MARK.user)

  return out.replace(FILE_NAME, MARK.file).replace(MARKS, (mark) => SHOWN[mark])
}
