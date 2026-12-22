// Web Worker entry of the PDF engine. Only wires messages to the handler;
// everything else lives in handler.ts so it can be tested in Node.
import type { EngineRequest, EngineResponse } from './handler'
import { messageOf } from '@kadran/base/core/util'
import type { RenderedPage } from './types'

// This file is type-checked with the DOM lib, where `self` is a Window. Only
// these two members of the worker scope are used.
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<EngineRequest>) => void) | null
  postMessage(msg: unknown, transfer: Transferable[]): void
}

function toImageBitmap(page: RenderedPage): Promise<ImageBitmap> {
  return createImageBitmap(new ImageData(page.rgba, page.width, page.height))
}

// The handler pulls in MuPDF, which loads its WASM with a top-level await. A
// static import would delay `onmessage` until that finishes, and a module
// worker drops the messages that arrive before it is set. So the listener is
// installed first and the handler is loaded behind it; requests wait for it
// and are still handled in the order they arrived.
const handler = import('./handler')

scope.onmessage = (e) => {
  const request = e.data
  handler
    .then(({ handleEngineMessage }) =>
      handleEngineMessage(
        request,
        (response, transfer = []) => scope.postMessage(response, transfer as Transferable[]),
        toImageBitmap
      )
    )
    .catch((error: unknown) => {
      // The engine itself failed to load; answer instead of leaving the caller waiting.
      const response: EngineResponse = {
        id: request.id,
        ok: false,
        error: { name: 'EngineLoadError', message: messageOf(error) }
      }
      scope.postMessage(response, [])
    })
}
