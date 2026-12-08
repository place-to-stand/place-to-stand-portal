/**
 * The lists that can archive (and restore) many rows at once, and the words
 * each one uses. Client-safe: the bulk bar and its confirm dialog read the
 * labels, the server action reads the keys.
 */
export const BULK_ARCHIVE_ENTITIES = {
  company: {
    singular: 'company',
    plural: 'companies',
    list: 'the Companies list',
  },
  contact: { singular: 'person', plural: 'people', list: 'active people' },
  hourBlock: {
    singular: 'hour block',
    plural: 'hour blocks',
    list: 'active hour blocks',
  },
  // Boards: cards picked on the board, never "every match".
  lead: { singular: 'lead', plural: 'leads', list: 'the board' },
  invoice: {
    singular: 'invoice',
    plural: 'invoices',
    list: 'active invoices',
  },
  project: {
    singular: 'project',
    plural: 'projects',
    list: 'active projects',
  },
  task: { singular: 'task', plural: 'tasks', list: 'the board' },
  feedback: {
    singular: 'report',
    plural: 'reports',
    list: 'the Feedback list',
  },
  submission: {
    singular: 'submission',
    plural: 'submissions',
    list: 'the Submissions list',
  },
  timeLog: {
    singular: 'time log',
    plural: 'time logs',
    list: 'time logs',
  },
} as const

export type BulkArchiveEntity = keyof typeof BULK_ARCHIVE_ENTITIES

/**
 * Lists that act on several rows but never archive them (findings: one
 * decision for all). Their bulk bar shows only the list's own actions.
 */
export const BULK_ACTION_ONLY_ENTITIES = {
  finding: { singular: 'finding', plural: 'findings', list: 'findings' },
} as const

/** Every list with a bulk bar, and its words. */
export const BULK_ENTITIES = {
  ...BULK_ARCHIVE_ENTITIES,
  ...BULK_ACTION_ONLY_ENTITIES,
}

export type BulkEntity = keyof typeof BULK_ENTITIES

/** The most rows one bulk action touches. */
export const BULK_ACTION_LIMIT = 500

/**
 * Rows per server call. The bar sends a long selection in chunks, so no
 * single call runs long enough to hit the function time limit.
 */
export const BULK_CHUNK_SIZE = 25

/**
 * Which rows a bulk action covers: the ticked ones, or every row matching
 * the list's current filters (its URL params), across all pages.
 */
export type BulkSelectionInput =
  | { kind: 'ids'; ids: string[] }
  | { kind: 'matching'; params: Record<string, string> }

export type BulkActionResult = {
  /** Rows changed. */
  done: number
  /** Rows the action refused, with the reason the single action gives. */
  failed: { id: string; error: string }[]
  /** Non-blocking notes (closed-month changes), each once. */
  warnings: string[]
  /** Set when nothing ran (no access, too many rows, bad input). */
  error?: string
}

export function countLabel(entity: BulkEntity, count: number) {
  const words = BULK_ENTITIES[entity]
  return `${count} ${count === 1 ? words.singular : words.plural}`
}
