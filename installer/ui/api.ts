// The contract between the setup window and its Rust side. The Rust side
// (installer/src-tauri) implements the same commands and events; JSON is
// camelCase. Command arguments, as invoke() sends them:
//   check_dir { picked, scope }   pick_folder { start }   start_install { plan }
//   start_uninstall { deleteUserData }   finish { launch }   (the rest: none)
// Events: 'setup://progress' (Progress, at most 20 a second), 'setup://done' (Done).
import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import type { Lang } from '../../src/shared/lang'

export type Scope = 'user' | 'machine'
export interface Choices {
  desktopShortcut: boolean
  startMenuShortcut: boolean
  associate: boolean
}
export interface ProductInfo {
  id: string
  name: string
  version: string
  publisher: string
  /** Bytes, as packed. */
  installedSize: number
  /** Labels of the file types the product opens ("XYZ"). */
  fileTypes: string[]
}
export interface InstalledInfo {
  version: string
  scope: Scope
  dir: string
  choices: Choices
  language: string | null
}
export type SetupMode = 'install' | 'update' | 'reinstall' | 'downgrade' | 'uninstall'
export interface InstallPlan {
  scope: Scope
  dir: string
  choices: Choices
  language: Lang
}
export interface SetupInfo {
  mode: SetupMode
  product: ProductInfo
  installed: InstalledInfo | null
  defaultDirs: Record<Scope, string>
  systemLanguages: string[]
  elevated: boolean
  /** The plan an elevated copy was started with: it installs at once. */
  resume: InstallPlan | null
}
export type DirProblem =
  | 'not-absolute'
  | 'drive-root'
  | 'system-folder'
  /** For all users: not below Program Files, or a folder there others can change. */
  | 'not-in-program-files'
  /** The folder, or one above it, is a link (junction, symbolic link). */
  | 'link'
  | 'not-empty'
  | 'not-writable'
export interface DirCheck {
  /** The folder the program goes to: the one picked, with the product's folder added. */
  dir: string
  problem: DirProblem | null
  freeBytes: number | null
}
export type Phase = 'verify' | 'extract' | 'register' | 'cleanup'
export interface Progress {
  phase: Phase
  done: number
  total: number
}
export type InstallErrorCode =
  | 'disk-full'
  | 'access-denied'
  | 'app-running'
  | 'payload-corrupt'
  | 'folder-not-empty'
  | 'downgrade'
  | 'cancelled'
  /** Installed for the same users in another folder. */
  | 'installed-elsewhere'
  /** The folder was refused as the install began. */
  | 'folder-refused'
  | 'unknown'
export type Done = { ok: true; leftovers: string[] } | { ok: false; error: InstallErrorCode; cleanedUp: boolean }

export interface SetupApi {
  /** 'setup_info' */
  info(): Promise<SetupInfo>
  /** 'check_dir' */
  checkDir(picked: string, scope: Scope): Promise<DirCheck>
  /** 'pick_folder': null when the picker was cancelled. */
  pickFolder(start: string): Promise<string | null>
  /** 'app_running' */
  appRunning(): Promise<boolean>
  /** 'close_app': true when the program closed within 30 seconds. */
  closeApp(): Promise<boolean>
  /** 'start_install' */
  install(plan: InstallPlan): Promise<'started' | 'elevation-refused'>
  /** 'start_uninstall' */
  uninstall(opts: { deleteUserData: boolean }): Promise<'started' | 'elevation-refused'>
  /** 'cancel' */
  cancel(): Promise<void>
  /** Event 'setup://progress'; returns the unsubscribe. */
  onProgress(cb: (p: Progress) => void): () => void
  /** Event 'setup://done'; returns the unsubscribe. */
  onDone(cb: (d: Done) => void): () => void
  /** 'open_default_apps' */
  openDefaultApps(): Promise<boolean>
  /** 'finish': closes the window. */
  finish(opts: { launch: boolean }): Promise<void>
  /** 'ready': shows the window, once it is drawn. */
  ready(): Promise<void>
}

/** The SetupApi over Tauri's IPC. */
export function tauriApi(): SetupApi {
  // listen() registers asynchronously: an install waits for every listener,
  // so a quick 'setup://done' cannot come before anyone hears it.
  const registering = new Set<Promise<void>>()

  function on<T>(event: string, cb: (payload: T) => void): () => void {
    let unlisten: UnlistenFn | null = null
    let stopped = false
    const registered = listen<T>(event, (e) => cb(e.payload)).then(
      (fn) => {
        if (stopped) fn()
        else unlisten = fn
      },
      (error: unknown) => console.error(`Could not listen to ${event}:`, error)
    )
    registering.add(registered)
    void registered.finally(() => registering.delete(registered))
    return () => {
      stopped = true
      unlisten?.()
    }
  }

  const listening = async (): Promise<void> => {
    await Promise.all(registering)
  }

  return {
    info: () => invoke<SetupInfo>('setup_info'),
    checkDir: (picked, scope) => invoke<DirCheck>('check_dir', { picked, scope }),
    pickFolder: (start) => invoke<string | null>('pick_folder', { start }),
    appRunning: () => invoke<boolean>('app_running'),
    closeApp: () => invoke<boolean>('close_app'),
    install: async (plan) => {
      await listening()
      return invoke<'started' | 'elevation-refused'>('start_install', { plan })
    },
    uninstall: async ({ deleteUserData }) => {
      await listening()
      return invoke<'started' | 'elevation-refused'>('start_uninstall', { deleteUserData })
    },
    cancel: () => invoke<void>('cancel'),
    onProgress: (cb) => on<Progress>('setup://progress', cb),
    onDone: (cb) => on<Done>('setup://done', cb),
    openDefaultApps: () => invoke<boolean>('open_default_apps'),
    finish: ({ launch }) => invoke<void>('finish', { launch }),
    ready: () => invoke<void>('ready')
  }
}
