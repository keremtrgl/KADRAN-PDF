// Types of collect-app-licenses.mjs (for the Vite and Vitest configs and the tests).
import type { Plugin } from 'vite'
import type { AppLicenses } from '../src/shared/licenses'

export function collectAppLicenses(root: string): { licenses: AppLicenses; files: string[] }

export function appLicenses(root: string): Plugin
