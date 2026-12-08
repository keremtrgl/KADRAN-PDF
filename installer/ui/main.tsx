// The setup window's entry: the Tauri side behind the SetupApi, the shared
// look (tokens.css), and the window's title following the page's.
import { getCurrentWindow } from '@tauri-apps/api/window'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/shared/ui/tokens.css'
import '../../src/shared/ui/ui.css'
import { tauriApi } from './api'
import { App } from './App'
import './installer.css'

// App sets document.title in the chosen language; the window shows it too.
const title = document.querySelector('title')
if (title) {
  new MutationObserver(() => {
    getCurrentWindow()
      .setTitle(document.title)
      .catch((error: unknown) => console.error('The window title could not be set:', error))
  }).observe(title, { childList: true, characterData: true, subtree: true })
}

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App api={tauriApi()} />
    </StrictMode>
  )
}
