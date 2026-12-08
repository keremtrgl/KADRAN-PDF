// One help page (shared/help/helpDoc.ts) as it is read: its title, then its
// headings, paragraphs, steps, lists and notes. Button names, keys and icons
// come from the resolver, so they are the interface's own in the language
// shown. Everything of the source is shown as text, never as markup. The
// page has no text of its own; its looks are the app's (help-* classes).
import { Fragment } from 'react'
import type { HelpBlock, HelpInline, HelpPage, HelpResolver } from '../help/helpDoc'

export interface HelpViewProps {
  page: HelpPage
  resolve: HelpResolver
  /** A link to another page was followed. */
  onPage(id: string): void
  /** A link to a settings tab was followed. */
  onSettings(tab: string): void
}

export function HelpView({ page, resolve, onPage, onSettings }: HelpViewProps): React.JSX.Element {
  const inlines = (list: HelpInline[]): React.JSX.Element[] =>
    list.map((inline, i) => <Inline key={i} inline={inline} resolve={resolve} onPage={onPage} onSettings={onSettings} />)
  return (
    <article className="help-view" data-help-page-id={page.id}>
      <h2 className="help-view-title">{page.title}</h2>
      {page.blocks.map((block, i) => (
        <Block key={i} block={block} inlines={inlines} />
      ))}
    </article>
  )
}

function Block({
  block,
  inlines
}: {
  block: HelpBlock
  inlines(list: HelpInline[]): React.JSX.Element[]
}): React.JSX.Element {
  switch (block.kind) {
    case 'heading':
      return <h3 className="help-heading">{inlines(block.inlines)}</h3>
    case 'paragraph':
      return <p className="help-paragraph">{inlines(block.inlines)}</p>
    case 'note':
      return (
        <p className="help-note" role="note">
          {inlines(block.inlines)}
        </p>
      )
    case 'steps':
    case 'list': {
      const items = block.items.map((item, i) => <li key={i}>{inlines(item)}</li>)
      return block.kind === 'steps' ? <ol className="help-steps">{items}</ol> : <ul className="help-list">{items}</ul>
    }
  }
}

function Inline({
  inline,
  resolve,
  onPage,
  onSettings
}: { inline: HelpInline } & Pick<HelpViewProps, 'resolve' | 'onPage' | 'onSettings'>): React.JSX.Element | null {
  switch (inline.kind) {
    case 'text':
      return <Fragment>{inline.text}</Fragment>
    case 'bold':
      return <strong>{inline.text}</strong>
    case 'shortcut': {
      const keys = resolve.shortcut(inline.command)
      return keys === null ? null : <kbd className="help-keys">{keys}</kbd>
    }
    case 'ui':
      return <span className="help-ui">{resolve.ui(inline.key)}</span>
    case 'icon': {
      const Icon = resolve.icon(inline.name)
      return Icon ? <Icon className="help-icon" size={16} strokeWidth={1.75} aria-hidden="true" /> : null
    }
    case 'page':
      return (
        <button type="button" className="help-link" data-help-page={inline.id} onClick={() => onPage(inline.id)}>
          {inline.text}
        </button>
      )
    case 'settings':
      return (
        <button type="button" className="help-link" data-help-settings={inline.tab} onClick={() => onSettings(inline.tab)}>
          {inline.text}
        </button>
      )
  }
}
