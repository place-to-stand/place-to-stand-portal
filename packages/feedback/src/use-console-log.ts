import { useEffect, useSyncExternalStore } from 'react'

import {
  ignoreDiagnosticsFor,
  installFeedbackDiagnostics,
  readConsoleEntries,
  subscribeConsoleEntries,
  summarizeConsole,
  type ConsoleEntry,
} from './diagnostics'

const NO_ENTRIES: readonly ConsoleEntry[] = []
const subscribeNothing = () => () => {}

/**
 * What went wrong on the page, for bug reports. Only an open panel follows
 * the log: a page that logs in a loop doesn't redraw a closed widget.
 */
export function useConsoleLog(
  open: boolean,
  diagnostics: boolean,
  endpoint: string
) {
  useEffect(() => {
    if (!diagnostics) return
    installFeedbackDiagnostics()
    ignoreDiagnosticsFor(endpoint)
  }, [diagnostics, endpoint])
  const entries = useSyncExternalStore(
    open ? subscribeConsoleEntries : subscribeNothing,
    readConsoleEntries,
    () => NO_ENTRIES
  )
  return {
    entries,
    summary: diagnostics ? summarizeConsole(entries) : null,
  }
}
