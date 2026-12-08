// The one question the main process asks itself about unsaved changes: the
// page did not answer a close request (see closeGuard.ts), so the user is
// asked with a native dialog whether to close anyway. The main process has
// no i18next; it reads the texts of the same locale files the page does
// (only these, through virtual:main-texts; see scripts/main-texts.mjs).
import { app, BrowserWindow, dialog } from 'electron'
import TEXTS from 'virtual:main-texts'
import { resolveLanguage } from '../shared/lang'
import { getSettings } from './settings'

/**
 * Asks whether to close the window although its page does not answer.
 * Resolves true for "Close anyway"; the safe answer, "Keep waiting", is the
 * default and what Esc gives.
 *
 * For end-to-end tests only: with E2E_USER_DATA_DIR set (every test launch),
 * no dialog is ever shown. The answer is E2E_UNANSWERED_CLOSE ('close' to
 * close, anything else to keep waiting), and each call is counted in
 * `globalThis.__e2eUnansweredCalls`. A packaged build ignores both.
 */
export async function confirmUnanswered(win: BrowserWindow | null): Promise<boolean> {
  if (!app.isPackaged && process.env['E2E_USER_DATA_DIR']) {
    const calls = globalThis as { __e2eUnansweredCalls?: number }
    calls.__e2eUnansweredCalls = (calls.__e2eUnansweredCalls ?? 0) + 1
    return process.env['E2E_UNANSWERED_CLOSE'] === 'close'
  }
  const text = TEXTS[resolveLanguage(getSettings().language, app.getPreferredSystemLanguages())].unsaved.notAnswering
  const options: Electron.MessageBoxOptions = {
    type: 'warning',
    message: text.message,
    detail: text.detail,
    buttons: [text.wait, text.close],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  }
  const { response } = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options)
  return response === 1
}
