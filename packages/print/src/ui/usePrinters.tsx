// The printers the dialog offers and what the chosen one can do. Each
// question starts a Windows PowerShell process in the main process (some
// seconds), so they are asked one at a time: the list first, then the
// details of the printer and paper chosen last, once the choice has rested
// a moment. An answer to a question no longer wanted is dropped.
import { useEffect, useRef, useState } from 'react'
import { messageOf } from '@kadran/base/core/util'
import type { PrinterDetails, PrinterInfo } from '../core/types'
import { choosePrinter } from './printForm'

/** How long a choice rests before its printer is asked. */
export const PRINTER_QUERY_DELAY_MS = 150

export interface PrinterQuery {
  name: string
  /** The paper's id (RawKind). */
  paper: number
}

/** What the dialog asks the main process about printers (in Kadran PDF, part of `window.api`). */
export interface PrinterApi {
  listPrinters(): Promise<PrinterInfo[] | null>
  printerDetails(name: string, paper: number): Promise<PrinterDetails | null>
}

export interface PrinterQueries {
  /** The printer and paper wanted now; null for none. */
  ask(query: PrinterQuery | null): void
  /** Nothing is asked or answered any more. */
  dispose(): void
}

const keyOf = (query: PrinterQuery): string => `${query.paper}\n${query.name}`

/**
 * Lists the printers at once, then answers `ask` through `on.details`. At
 * most one question is on its way at any time; the details are asked only
 * for the query asked last, `delay` ms after it, and an answer is passed on
 * only while its query is still the one wanted. Details once answered are
 * kept and given again without a question, also under the paper the printer
 * chose instead of the one asked for. A failed question answers null.
 */
export function createPrinterQueries(
  api: PrinterApi,
  on: {
    list(printers: PrinterInfo[] | null): void
    details(query: PrinterQuery, details: PrinterDetails | null): void
  },
  delay = PRINTER_QUERY_DELAY_MS
): PrinterQueries {
  const known = new Map<string, PrinterDetails>()
  let disposed = false
  /** A question is on its way; the list is the first. */
  let busy = true
  let wanted: PrinterQuery | null = null
  /** The wanted query has rested long enough to be asked. */
  let due = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const failed = (what: string) => (error: unknown) => {
    console.error(`The ${what} could not be read:`, messageOf(error))
    return null
  }

  const pump = (): void => {
    if (disposed || busy || !due || !wanted) return
    const query = wanted
    due = false
    const answered = known.get(keyOf(query))
    if (answered) {
      on.details(query, answered)
      return
    }
    busy = true
    api
      .printerDetails(query.name, query.paper)
      .catch(failed('printer'))
      .then((details) => {
        busy = false
        if (disposed) return
        if (details) {
          known.set(keyOf(query), details)
          known.set(keyOf({ name: query.name, paper: details.paper }), details)
        }
        if (wanted && keyOf(wanted) === keyOf(query)) on.details(query, details)
        else pump()
      })
  }

  api
    .listPrinters()
    .catch(failed('printer list'))
    .then((printers) => {
      busy = false
      if (disposed) return
      on.list(printers)
      pump()
    })

  return {
    ask(query) {
      if (disposed) return
      clearTimeout(timer)
      wanted = query
      due = false
      if (!query) return
      const answered = known.get(keyOf(query))
      if (answered) {
        on.details(query, answered)
        return
      }
      timer = setTimeout(() => {
        due = true
        pump()
      }, delay)
    },
    dispose() {
      disposed = true
      clearTimeout(timer)
    }
  }
}

export interface Printers {
  /** Undefined while they are being listed; null when they cannot be listed. */
  list: PrinterInfo[] | null | undefined
  /** The printer offered: the one wanted while it is listed, else the default (see choosePrinter); null without a list. */
  printer: string | null
  /** The last details answered, for the query they answer; undefined before the first. */
  answer: { query: PrinterQuery; details: PrinterDetails | null } | undefined
}

/**
 * The printers, the one of them to offer for `wanted.printer`, and its
 * details for `wanted.paper` (see createPrinterQueries).
 */
export function usePrinters(api: PrinterApi, wanted: { printer: string | null; paper: number }): Printers {
  const [list, setList] = useState<PrinterInfo[] | null | undefined>(undefined)
  const [answer, setAnswer] = useState<Printers['answer']>(undefined)
  const printer = list ? choosePrinter(list, wanted.printer) : null
  const query = printer === null ? null : { name: printer, paper: wanted.paper }
  const queries = useRef<PrinterQueries | null>(null)
  const queryRef = useRef(query)
  queryRef.current = query

  useEffect(() => {
    const created = createPrinterQueries(api, {
      list: setList,
      details: (asked, details) => setAnswer({ query: asked, details })
    })
    queries.current = created
    created.ask(queryRef.current)
    return () => {
      created.dispose()
      queries.current = null
    }
  }, [api])

  const key = query && keyOf(query)
  useEffect(() => {
    queries.current?.ask(queryRef.current)
  }, [key])

  return { list, printer, answer }
}
