import { z } from 'zod'

import { redactText } from '@placetostand/feedback/redact'

import { FEEDBACK_LIMITS } from './constants'

export const CONSOLE_LEVELS = ['error', 'warn', 'request'] as const
export type ConsoleLevel = (typeof CONSOLE_LEVELS)[number]

/** One line of what went wrong on the reporter's page before they sent it. */
export type ConsoleLogEntry = {
  level: ConsoleLevel
  message: string
  stack: string | null
  /** When it last happened (ISO), by the reporter's clock. */
  at: string | null
  count: number
}

/** Cut, redact, cut again: the patterns never see more than twice the limit. */
const clip = (limit: number) =>
  z
    .string()
    .transform(value => redactText(value.slice(0, limit * 2)).slice(0, limit))

const entryShape = <T extends z.ZodType<string>>(text: (limit: number) => T) =>
  z.object({
    level: z.enum(CONSOLE_LEVELS),
    message: text(FEEDBACK_LIMITS.consoleMessage),
    stack: text(FEEDBACK_LIMITS.consoleStack)
      .nullable()
      .optional()
      .transform(value => value || null),
    at: z.iso
      .datetime()
      .nullable()
      .optional()
      .catch(null)
      .transform(value => value ?? null),
    count: z.coerce.number().int().min(1).max(100_000).catch(1),
  })

/** What arrives from a visitor: redacted again, since anyone can post. */
const entrySchema = entryShape(clip)
/** What was stored: already clean, only checked for shape. */
const storedEntrySchema = entryShape(limit => z.string().max(limit))

/**
 * The widget's `consoleLog` field: a JSON array of entries. The widget
 * already took out tokens and email addresses; the same pass runs again
 * here, since anyone can post to the endpoint. Anything that doesn't read
 * as a log is dropped, never refused: the report still matters.
 */
export function parseConsoleLog(
  raw: FormDataEntryValue | null
): ConsoleLogEntry[] | null {
  if (typeof raw !== 'string' || raw === '') return null
  if (raw.length > FEEDBACK_LIMITS.consoleLogBytes) return null
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return null
  }
  if (!Array.isArray(json)) return null
  const entries: ConsoleLogEntry[] = []
  for (const item of json.slice(-FEEDBACK_LIMITS.consoleEntries)) {
    const parsed = entrySchema.safeParse(item)
    if (parsed.success && parsed.data.message) entries.push(parsed.data)
  }
  return entries.length ? entries : null
}

/** The stored column back as entries, ignoring anything malformed. */
export function readConsoleLog(value: unknown): ConsoleLogEntry[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    const parsed = storedEntrySchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}

/** "3 errors, 1 failed request", or null when there is nothing. */
export function summarizeConsoleLog(
  entries: readonly ConsoleLogEntry[]
): string | null {
  const total = (level: ConsoleLevel) =>
    entries
      .filter(entry => entry.level === level)
      .reduce((sum, entry) => sum + entry.count, 0)
  const parts: [number, string, string][] = [
    [total('error'), 'error', 'errors'],
    [total('warn'), 'warning', 'warnings'],
    [total('request'), 'failed request', 'failed requests'],
  ]
  const text = parts
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`)
    .join(', ')
  return text || null
}
