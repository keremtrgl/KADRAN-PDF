/** Which of the app's windows a renderer belongs to. */
export type WindowRole = 'app' | 'print'

/**
 * The renderer command-line switch that names its window's role (followed by
 * the role). The main process sets it; the preload reads it.
 */
export const WINDOW_ROLE_ARG = '--app-window-role='
