// An About page: the program's name and version, its own licence in full,
// and every third-party component with its licence. A component's licence
// text is folded away under its name; where there is none yet, its licence
// and address are all it shows. No address here is a link, and nothing on
// it opens anything. Its texts come from the caller.
import { useId } from 'react'
import './ui.css'

export interface AboutComponent {
  name: string
  version: string
  /** An SPDX expression. */
  license: string
  url: string
  /** Where its source code is offered. */
  source?: string
  /** Its licence text, when there is one. */
  text?: string
}

export interface AboutPanelLabels {
  /** Before the version number. */
  version: string
  /** The heading of the program's own licence, with its name. */
  license: string
  /** The name of a component's source address. */
  sourceCode: string
  /** The heading of the component list. */
  components: string
  /** The name of a component's licence. */
  componentLicense: string
  /** The name of a component's address. */
  website: string
  /** What unfolds a component's licence text, with the component's name (a screen reader lists them by it). */
  licenseText(name: string): string
  /** Said of a component whose licence text is not here. */
  noText: string
}

export interface AboutPanelProps {
  name: string
  version: string
  /** The program's own licence, the full text. */
  license: string
  components: readonly AboutComponent[]
  labels: AboutPanelLabels
}

export function AboutPanel({ name, version, license, components, labels }: AboutPanelProps): React.JSX.Element {
  const baseId = useId()
  const id = (part: string): string => `${baseId}-${part}`

  return (
    <div className="ui-about" data-testid="about-panel">
      <h3 className="ui-about-name">{name}</h3>
      <p className="ui-about-version">
        {labels.version} {version}
      </p>

      <section aria-labelledby={id('license')} className="ui-about-section">
        <h4 id={id('license')} className="ui-about-heading">
          {labels.license}
        </h4>
        {/* Scrolls on its own (Chromium lets the keyboard reach a scroller). */}
        <pre className="ui-about-text">{license}</pre>
      </section>

      <section aria-labelledby={id('components')} className="ui-about-section">
        <h4 id={id('components')} className="ui-about-heading">
          {labels.components}
        </h4>
        <ul className="ui-about-components" aria-labelledby={id('components')}>
          {components.map((component, index) => (
            <li key={index} className="ui-about-component">
              <div>
                <span className="ui-about-component-name">{component.name}</span>{' '}
                <span className="ui-about-component-version">{component.version}</span>
              </div>
              <dl className="ui-about-facts">
                <dt>{labels.componentLicense}</dt>
                <dd>{component.license}</dd>
                <dt>{labels.website}</dt>
                <dd className="ui-about-address">{component.url}</dd>
                {component.source !== undefined && (
                  <>
                    <dt>{labels.sourceCode}</dt>
                    <dd className="ui-about-address">{component.source}</dd>
                  </>
                )}
              </dl>
              {component.text !== undefined ? (
                <details className="ui-about-details">
                  <summary>{labels.licenseText(component.name)}</summary>
                  <pre className="ui-about-text">{component.text}</pre>
                </details>
              ) : (
                <p className="ui-about-missing">{labels.noText}</p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
