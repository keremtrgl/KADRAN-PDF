// Files dropped anywhere on the window are opened as tabs. Electron would
// otherwise navigate to a dropped file; the security layer blocks that too.
import { useEffect, useRef } from 'react'
import { droppedPdfPaths, isPdfName } from './drop'

/** True while the keyboard focus is in a field the user types into. */
function isTextField(el: EventTarget | null): el is HTMLElement {
  return (
    el instanceof HTMLElement &&
    (el.isContentEditable ||
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement)
  )
}

/**
 * Opens the PDFs dropped on the window with `open`. When none of the dropped
 * files can be opened, `notify` is given the i18n key of the reason.
 */
export function useFileDrop(open: (paths: string[]) => Promise<void>, notify: (key: string) => void): void {
  const ref = useRef({ open, notify })
  ref.current = { open, notify }

  useEffect(() => {
    const hasFiles = (e: DragEvent): boolean => e.dataTransfer?.types.includes('Files') ?? false
    const onDragOver = (e: DragEvent): void => {
      if (!hasFiles(e)) return
      e.preventDefault()
      e.dataTransfer!.dropEffect = 'copy'
    }
    const onDrop = (e: DragEvent): void => {
      // Text dropped into a text field is the field's business.
      if (!hasFiles(e) && isTextField(e.target)) return
      e.preventDefault()
      const files = [...(e.dataTransfer?.files ?? [])]
      if (files.length === 0) return
      droppedPdfPaths(files, window.api)
        .then((paths) => {
          if (paths.length > 0) return ref.current.open(paths)
          // PDFs that were refused (gone, say) are not "not PDFs".
          const hadPdf = files.some((f) => isPdfName(f.name))
          ref.current.notify(hadPdf ? 'error.readFailed' : 'error.notPdfDrop')
        })
        .catch((error: unknown) => console.error('Opening the dropped files failed:', error))
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])
}
