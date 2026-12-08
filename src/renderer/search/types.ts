// What a search hands the viewer. Pure types: no DOM, no React.
import type { Match } from './find'

/** What the viewer shows of a search. */
export interface SearchResults {
  /** The document the matches belong to. */
  docId: string
  /** The matches by 0-based page. */
  byPage: ReadonlyMap<number, Match[]>
  /** The current match; null until one is chosen. */
  active: Match | null
  /**
   * Goes up each time the current match is to be brought into view, also
   * across new queries; it starts over only when the search bar is opened anew.
   */
  revealKey: number
}
