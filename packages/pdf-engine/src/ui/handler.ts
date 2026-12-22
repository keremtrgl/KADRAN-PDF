// The engine's message handler: one PdfCore per docId, driven by RPC messages.
// Kept apart from worker.ts so tests can call it in the same process, and
// free of DOM and Node imports like the rest of the engine core.
import { isOverlayFontId } from '../core/limits'
import { messageOf } from '@kadran/base/core/util'
import { findInPage } from './find'
import { PdfCore } from './core'
import { imagesToPdf } from './convert'
import { htmlToPdf } from './notesPdf'
import {
  canonicalAction,
  canonicalGroups,
  canonicalImageSpec,
  canonicalImages,
  canonicalImagesLayout,
  canonicalMergeParts,
  canonicalOp,
  canonicalPages,
  canonicalProtect,
  EditError,
  isCompressLevel,
  isSourceId
} from './ops'
import { PRINT_PARTS } from './types'
import type { HistoryAction, PrintParts, ProtectSpec } from './types'
import type { RenderedPage, Rotation } from './types'

export type EngineMethod =
  | 'open'
  | 'render'
  | 'renderForPrint'
  | 'chars'
  | 'outline'
  | 'links'
  | 'searchPage'
  | 'annots'
  | 'widgets'
  | 'fieldPages'
  | 'drawsChinese'
  | 'edit'
  | 'undo'
  | 'redo'
  | 'replay'
  | 'snapshot'
  | 'rebase'
  | 'notes'
  | 'notesPdf'
  | 'addSource'
  | 'addFont'
  | 'sourceBytes'
  | 'extract'
  | 'split'
  | 'merge'
  | 'compress'
  | 'protect'
  | 'pageImage'
  | 'pageText'
  | 'currentBytes'
  | 'imagesToPdf'
  | 'close'

export interface EngineRequest {
  id: number
  method: EngineMethod
  args: unknown[]
}

export type EngineResponse =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; error: EngineErrorPayload }

/**
 * A failure as it crosses to the client. An EditError also carries its
 * `index` and whether the failed edit was `logged` in the history.
 */
export interface EngineErrorPayload {
  name: string
  message: string
  index?: number
  logged?: true
}

/** `transfer` lists the objects in the response to move instead of copy. */
export type EngineReply = (response: EngineResponse, transfer?: object[]) => void

const docs = new Map<string, PdfCore>()

function coreOf(docId: string): PdfCore {
  const core = docs.get(docId)
  if (!core) throw new Error(`Unknown document: ${docId}`)
  return core
}

/** A checked copy of what came as a `ProtectSpec | null`; anything else is refused (EditError 'invalid'). */
function protectArg(x: unknown): ProtectSpec | null {
  if (x === null) return null
  const spec = canonicalProtect(x)
  if (!spec) throw new EditError('invalid')
  return spec
}

/** `x` when the check passed (it is not null); otherwise the request is refused (EditError 'invalid'). */
function checked<T>(x: T | null): T {
  if (x === null) throw new EditError('invalid')
  return x
}

/**
 * Handles one request and answers it through `reply`, exactly once. Never
 * rejects: failures are sent back as `{ ok: false, error }`.
 *
 * `toBitmap` turns a rendered page into what `render` sends back (an
 * ImageBitmap in the worker); the result is transferred, not copied.
 */
export async function handleEngineMessage(
  msg: EngineRequest,
  reply: EngineReply,
  toBitmap: (page: RenderedPage) => Promise<object>
): Promise<void> {
  const { id, method, args } = msg
  try {
    const docId = args[0] as string
    switch (method) {
      case 'open': {
        // Opening again under the same id replaces the earlier document.
        docs.get(docId)?.close()
        docs.delete(docId)
        const { core, result } = PdfCore.open(args[1] as Uint8Array, args[2] as string | undefined)
        if (core) docs.set(docId, core)
        reply({ id, ok: true, value: result })
        return
      }
      case 'render': {
        const page = coreOf(docId).renderPage(args[1] as number, args[2] as number, args[3] as Rotation)
        const bitmap = await toBitmap(page)
        reply({ id, ok: true, value: bitmap }, [bitmap])
        return
      }
      case 'renderForPrint': {
        const parts = args[3]
        if (typeof parts !== 'string' || !PRINT_PARTS.has(parts)) throw new EditError('invalid')
        const page = coreOf(docId).renderForPrint(args[1] as number, args[2] as number, parts as PrintParts)
        const bitmap = await toBitmap(page)
        reply({ id, ok: true, value: bitmap }, [bitmap])
        return
      }
      case 'chars':
        reply({ id, ok: true, value: coreOf(docId).getPageChars(args[1] as number) })
        return
      case 'outline':
        reply({ id, ok: true, value: coreOf(docId).getOutline() })
        return
      case 'links':
        reply({ id, ok: true, value: coreOf(docId).getLinks(args[1] as number) })
        return
      case 'searchPage': {
        const page = args[1] as number
        const chars = coreOf(docId).getPageChars(page)
        reply({ id, ok: true, value: findInPage(page, chars, args[2] as string, args[3] as boolean) })
        return
      }
      case 'annots':
        reply({ id, ok: true, value: coreOf(docId).listAnnots(args[1] as number) })
        return
      case 'widgets':
        reply({ id, ok: true, value: coreOf(docId).listWidgets(args[1] as number) })
        return
      case 'fieldPages':
        reply({ id, ok: true, value: coreOf(docId).fieldPages() })
        return
      case 'drawsChinese': {
        const ops = args[1]
        if (!Array.isArray(ops)) throw new EditError('invalid')
        reply({ id, ok: true, value: coreOf(docId).drawsChinese(ops.map((op) => checked(canonicalOp(op)))) })
        return
      }
      case 'edit': {
        // Rebuilt from the checked fields only; that copy is what the history keeps.
        const op = canonicalOp(args[1])
        if (!op) throw new EditError('invalid')
        reply({ id, ok: true, value: coreOf(docId).apply(op) })
        return
      }
      case 'undo':
        reply({ id, ok: true, value: coreOf(docId).undo() })
        return
      case 'redo':
        reply({ id, ok: true, value: coreOf(docId).redo() })
        return
      case 'replay': {
        const actions: HistoryAction[] = []
        const raw = args[1]
        if (!Array.isArray(raw)) throw new EditError('invalid')
        for (let i = 0; i < raw.length; i++) {
          const action = canonicalAction(raw[i])
          if (!action) throw new EditError('invalid', i)
          actions.push(action)
        }
        reply({ id, ok: true, value: coreOf(docId).replayResult(actions) })
        return
      }
      case 'snapshot': {
        const snapshot = coreOf(docId).snapshot()
        // The bytes are a copy made for this answer: moved, not copied again.
        reply({ id, ok: true, value: snapshot }, [snapshot.bytes.buffer])
        return
      }
      case 'rebase': {
        const [, bytes, revision] = args
        if (!(bytes instanceof Uint8Array)) throw new TypeError('rebase needs the saved bytes')
        if (!Number.isSafeInteger(revision) || (revision as number) < 0) throw new TypeError('rebase needs a revision')
        reply({ id, ok: true, value: coreOf(docId).rebase(bytes, revision as number) })
        return
      }
      case 'notes':
        reply({ id, ok: true, value: coreOf(docId).noteItems() })
        return
      case 'notesPdf': {
        // Needs no document: args[0] is the HTML, not a docId.
        const html = args[0]
        if (typeof html !== 'string') throw new TypeError('notesPdf needs the HTML')
        const pdf = htmlToPdf(html)
        // A copy made for this answer: moved, not copied again.
        reply({ id, ok: true, value: pdf }, [pdf.buffer])
        return
      }
      case 'addSource': {
        const [, source, bytes] = args
        if (!isSourceId(source) || !(bytes instanceof Uint8Array)) throw new EditError('invalid')
        reply({ id, ok: true, value: coreOf(docId).addSource(source, bytes) })
        return
      }
      case 'addFont': {
        // Needs no document: args[0] is the font id, not a docId.
        const [font, bytes] = args
        if (!isOverlayFontId(font) || !(bytes instanceof Uint8Array)) throw new EditError('invalid')
        PdfCore.addFont(font, bytes)
        reply({ id, ok: true, value: undefined })
        return
      }
      case 'sourceBytes': {
        if (!isSourceId(args[1])) throw new EditError('invalid')
        // Copied, not moved: the document keeps them.
        reply({ id, ok: true, value: coreOf(docId).sourceBytes(args[1]) })
        return
      }
      // The new files below are made for this answer: moved, not copied again.
      // Their checks refuse with EditError 'invalid'; passwords are in no error.
      case 'extract': {
        const pages = checked(canonicalPages(args[1]))
        const bytes = coreOf(docId).extract(pages, protectArg(args[2]))
        reply({ id, ok: true, value: bytes }, [bytes.buffer])
        return
      }
      case 'split': {
        const groups = checked(canonicalGroups(args[1]))
        const parts = coreOf(docId).split(groups, protectArg(args[2]))
        reply({ id, ok: true, value: parts }, parts.map((part) => part.buffer))
        return
      }
      case 'merge': {
        // Needs no document: args[0] is the list of parts, not a docId.
        const parts = checked(canonicalMergeParts(args[0]))
        const bytes = PdfCore.merge(parts.map((part) => ('docId' in part ? { title: part.title, core: coreOf(part.docId) } : part)))
        reply({ id, ok: true, value: bytes }, [bytes.buffer])
        return
      }
      case 'compress': {
        const level = args[1]
        if (!isCompressLevel(level)) throw new EditError('invalid')
        const bytes = coreOf(docId).compress(level)
        reply({ id, ok: true, value: bytes }, [bytes.buffer])
        return
      }
      case 'protect': {
        const bytes = coreOf(docId).protect(protectArg(args[1]))
        reply({ id, ok: true, value: bytes }, [bytes.buffer])
        return
      }
      case 'pageImage': {
        const page = args[1]
        if (!Number.isInteger(page)) throw new EditError('invalid')
        const spec = checked(canonicalImageSpec(args[2]))
        const result = coreOf(docId).pageImage(page as number, spec)
        // The bytes are a copy made for this answer: moved, not copied again.
        reply({ id, ok: true, value: result }, result.ok ? [result.bytes.buffer] : undefined)
        return
      }
      case 'pageText': {
        const page = args[1]
        if (!Number.isInteger(page)) throw new EditError('invalid')
        reply({ id, ok: true, value: coreOf(docId).pageText(page as number) })
        return
      }
      case 'currentBytes': {
        // A snapshot made for this answer: moved, not copied again.
        const bytes = coreOf(docId).currentBytes()
        reply({ id, ok: true, value: bytes }, [bytes.buffer])
        return
      }
      case 'imagesToPdf': {
        // Needs no document: args[0] is the list of images, not a docId.
        const images = checked(canonicalImages(args[0]))
        const layout = checked(canonicalImagesLayout(args[1]))
        const result = imagesToPdf(images, layout)
        // The new file is made for this answer: moved, not copied again.
        reply({ id, ok: true, value: result }, result.ok ? [result.bytes.buffer] : undefined)
        return
      }
      case 'close':
        coreOf(docId).close()
        docs.delete(docId)
        reply({ id, ok: true, value: undefined })
        return
      default:
        throw new Error(`Unknown engine method: ${String(method)}`)
    }
  } catch (e) {
    // A WebAssembly RuntimeError (MuPDF hit an abort, a trap or ran out of
    // memory) leaves the WASM memory in a state nothing can be trusted with:
    // the client gives the whole worker up.
    const name = e instanceof Error ? (e.name === 'RuntimeError' ? 'EngineFatalError' : e.name) : 'Error'
    const error: EngineErrorPayload = { name, message: messageOf(e) }
    if (e instanceof EditError) {
      if (e.index !== undefined) error.index = e.index
      if (e.logged) error.logged = true
    }
    reply({ id, ok: false, error })
  }
}
