// Types of main-texts.mjs (for the Vite and Vitest configs and the tests).
import type { Plugin } from 'vite'
import type { MainTexts } from 'virtual:main-texts'

export function collectMainTexts(root: string): { texts: MainTexts; files: string[] }

export function mainTexts(root: string): Plugin
