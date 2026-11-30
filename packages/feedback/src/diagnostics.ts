import { isSecretName, redactText, safeUrl } from './redact'

/** One line of what went wrong on the page before the report. */
export type ConsoleEntry = {
  level: 'error' | 'warn' | 'request'
  message: string
  stack?: string
  /** When it last happened, as an ISO time. */
  at: string
  /** How many times in a row. */
  count: number
}

export const CONSOLE_LIMITS = {
  entries: 50,
  message: 1000,
  stack: 2000,
} as const

const KEY = Symbol.for('placetostand.feedback.diagnostics')

type Diagnostics = {
  installed: boolean
  entries: ConsoleEntry[]
  /** A copy of `entries` handed to readers, remade after each change. */
  snapshot: readonly ConsoleEntry[] | null
  ignore: Set<string>
  listeners: Set<() => void>
  notifying: boolean
}

type Global = typeof globalThis & { [KEY]?: Diagnostics }

const clip = (text: string, limit: number) =>
  text.length > limit ? `${text.slice(0, limit - 1)}…` : text

/** Turns console arguments into text now, keeping no reference to them. */
export function describe(value: unknown, depth = 0): string {
  if (typeof value === 'string') return value
  if (value instanceof Error) return `${value.name}: ${value.message}`
  if (value === null || typeof value !== 'object') return String(value)
  if (typeof Element !== 'undefined' && value instanceof Element) {
    return `<${value.tagName.toLowerCase()}${value.id ? `#${value.id}` : ''}>`
  }
  if (depth >= 2) return Array.isArray(value) ? '[…]' : '{…}'
  try {
    if (Array.isArray(value)) {
      return `[${value
        .slice(0, 20)
        .map(item => describe(item, depth + 1))
        .join(', ')}]`
    }
    const keys = Object.keys(value).slice(0, 20)
    return `{${keys
      .map(key =>
        isSecretName(key)
          ? `${key}: [removed]`
          : `${key}: ${describe((value as Record<string, unknown>)[key], depth + 1)}`
      )
      .join(', ')}}`
  } catch {
    return '[object]'
  }
}

/** One store per page, shared by every copy of the widget on it. */
function state(): Diagnostics {
  const global = globalThis as Global
  global[KEY] ??= {
    installed: false,
    entries: [],
    snapshot: null,
    ignore: new Set(),
    listeners: new Set(),
    notifying: false,
  }
  return global[KEY]
}

function record(entry: Omit<ConsoleEntry, 'at' | 'count'>) {
  const diagnostics = state()
  // Cut first: the redaction patterns never see more than twice the limit.
  const message = clip(
    redactText(entry.message.slice(0, CONSOLE_LIMITS.message * 2)),
    CONSOLE_LIMITS.message
  )
  const stack = entry.stack
    ? clip(
        redactText(entry.stack.slice(0, CONSOLE_LIMITS.stack * 2)),
        CONSOLE_LIMITS.stack
      )
    : undefined
  const at = new Date().toISOString()
  const last = diagnostics.entries.at(-1)
  if (last && last.level === entry.level && last.message === message) {
    last.count += 1
    last.at = at
  } else {
    diagnostics.entries.push({
      level: entry.level,
      message,
      stack,
      at,
      count: 1,
    })
    if (diagnostics.entries.length > CONSOLE_LIMITS.entries) {
      diagnostics.entries.shift()
    }
  }
  diagnostics.snapshot = null
  // Listeners hear once per tick, after whatever logged has finished: React
  // logs warnings mid-render, and a widget update there would be an error.
  if (!diagnostics.notifying) {
    diagnostics.notifying = true
    queueMicrotask(() => {
      diagnostics.notifying = false
      for (const listener of diagnostics.listeners) listener()
    })
  }
}

/**
 * Starts keeping the page's console errors and warnings, uncaught errors,
 * failed loads and failed requests (status 400 and up), the last 50, so a
 * bug report can carry what went wrong before it was opened. Safe to call
 * more than once. The console still prints everything as before.
 */
export function installFeedbackDiagnostics(): void {
  if (typeof window === 'undefined') return
  const diagnostics = state()
  if (diagnostics.installed) return
  diagnostics.installed = true

  let busy = false
  for (const level of ['error', 'warn'] as const) {
    const original = console[level]
    console[level] = function (...args: unknown[]) {
      Reflect.apply(original, console, args)
      if (busy) return
      busy = true
      try {
        const error = args.find(arg => arg instanceof Error)
        record({
          level,
          message: args.map(arg => describe(arg)).join(' '),
          stack: error?.stack,
        })
      } catch {
        // Recording must never break the page's own logging.
      } finally {
        busy = false
      }
    }
  }

  window.addEventListener(
    'error',
    event => {
      const target = event.target
      if (target instanceof HTMLElement && target !== document.body) {
        const source =
          (target as HTMLImageElement).src || (target as HTMLLinkElement).href
        if (source) {
          record({
            level: 'request',
            message: `Failed to load ${target.tagName.toLowerCase()} ${safeUrl(source, { pathOnly: true })}`,
          })
        }
        return
      }
      record({
        level: 'error',
        message: event.message || 'Uncaught error',
        stack: event.error instanceof Error ? event.error.stack : undefined,
      })
    },
    true
  )
  window.addEventListener('unhandledrejection', event => {
    const reason: unknown = event.reason
    record({
      level: 'error',
      message: `Unhandled rejection: ${describe(reason)}`,
      stack: reason instanceof Error ? reason.stack : undefined,
    })
  })

  // Failed requests. Chromium leaves error responses out of its resource
  // timing records, so fetch and XMLHttpRequest are watched instead: the
  // request runs exactly as before and only its status is read afterwards.
  const failed = (method: string, href: string, status: number) => {
    try {
      const url = safeUrl(new URL(href, window.location.href).toString(), {
        pathOnly: true,
      })
      if (diagnostics.ignore.has(url)) return
      record({
        level: 'request',
        message: `${status || 'Failed'} ${method.toUpperCase()} ${url}`,
      })
    } catch {
      // Never let recording throw into the page's own promise chain.
    }
  }

  const originalFetch = window.fetch
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    const promise = Reflect.apply(originalFetch, window, [
      input,
      init,
    ]) as Promise<Response>
    try {
      const method =
        init?.method ?? (input instanceof Request ? input.method : 'GET')
      const href = input instanceof Request ? input.url : String(input)
      promise.then(
        response => {
          if (response.status >= 400) failed(method, href, response.status)
        },
        (error: unknown) => {
          // A cancelled request is not a failure.
          if (!(error instanceof DOMException && error.name === 'AbortError')) {
            failed(method, href, 0)
          }
        }
      )
    } catch {
      // Recording must never change what the page's request does.
    }
    return promise
  }

  // One request object can be opened many times (polling, wrappers): its
  // listeners go on once and read the method and address of the last open.
  const opened = new WeakMap<XMLHttpRequest, { method: string; href: string }>()
  const xhr = XMLHttpRequest.prototype
  const originalOpen = xhr.open
  xhr.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    try {
      const [method, href] = args as [string, string | URL]
      const watched = opened.has(this)
      opened.set(this, { method: String(method), href: String(href) })
      if (!watched) {
        this.addEventListener('load', () => {
          const last = opened.get(this)
          if (last && this.status >= 400) {
            failed(last.method, last.href, this.status)
          }
        })
        this.addEventListener('error', () => {
          const last = opened.get(this)
          if (last) failed(last.method, last.href, 0)
        })
      }
    } catch {
      // As above: the request itself is untouched.
    }
    return Reflect.apply(originalOpen, this, args) as void
  } as typeof xhr.open
}

/** Requests to exactly this address (the widget's own) are never recorded. */
export function ignoreDiagnosticsFor(endpoint: string) {
  const diagnostics = state()
  try {
    diagnostics.ignore.add(
      safeUrl(new URL(endpoint, window.location.href).toString(), {
        pathOnly: true,
      })
    )
  } catch {
    // Not a URL: nothing to ignore.
  }
}

/**
 * What has been kept so far, oldest first: a copy, and the same copy until
 * something new is kept (so React can read it with useSyncExternalStore).
 */
export function readConsoleEntries(): readonly ConsoleEntry[] {
  const diagnostics = state()
  diagnostics.snapshot ??= diagnostics.entries.map(entry => ({ ...entry }))
  return diagnostics.snapshot
}

/** Calls `listener` whenever something new is kept; returns an unsubscribe. */
export function subscribeConsoleEntries(listener: () => void): () => void {
  const diagnostics = state()
  diagnostics.listeners.add(listener)
  return () => diagnostics.listeners.delete(listener)
}

/** "2 errors, 1 failed request", or null when nothing went wrong. */
export function summarizeConsole(
  entries: readonly ConsoleEntry[]
): string | null {
  const count = (level: ConsoleEntry['level']) =>
    entries
      .filter(entry => entry.level === level)
      .reduce((n, e) => n + e.count, 0)
  const parts = [
    [count('error'), 'error', 'errors'],
    [count('warn'), 'warning', 'warnings'],
    [count('request'), 'failed request', 'failed requests'],
  ] as const
  const text = parts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
    .join(', ')
  return text || null
}
