// The last line of defence for the app's page: an error while drawing would
// otherwise unmount everything and leave an empty window. Instead the user
// is told, and can reload the window (its tabs come back, as after the
// engine stopped).
import i18next from 'i18next'
import { Component, type ReactNode } from 'react'

export interface AppErrorBoundaryProps {
  /** Loads the page again (Api.restartWindow). */
  onReload(): void
  children?: ReactNode
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: unknown): void {
    console.error('The window failed to draw:', error)
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <div className="app-error" role="alert">
        <h1 className="app-error-title">{i18next.t('app.errorTitle')}</h1>
        <p className="app-error-text">{i18next.t('app.errorText')}</p>
        <button type="button" className="button button-primary" onClick={this.props.onReload}>
          {i18next.t('app.reload')}
        </button>
      </div>
    )
  }
}
