export type FeedbackType = 'bug' | 'request' | 'question'

/**
 * Colours and shape for the widget, as CSS values. Anything left out keeps
 * the @placetostand/ui default for the light or dark scheme.
 */
export type FeedbackTheme = {
  /** The Send button and other main actions. */
  accent?: string
  /** Text on the accent colour. */
  accentText?: string
  background?: string
  text?: string
  /** Hints and secondary text. */
  muted?: string
  border?: string
  /** The base corner radius (buttons and fields use it, the panel a bit more). */
  radius?: string
  font?: string
  /** The markup pen. */
  pen?: string
}

/** Who is sending, when the site already knows. Hides the email field. */
export type FeedbackReporter = {
  name?: string | null
  email?: string | null
}

export type SessionReplay = {
  sessionId: string | null
  replayUrl: string | null
}

export type FeedbackWidgetProps = {
  /** The project's widget key, shown in its project sheet in the portal. */
  projectKey: string
  /** The portal's intake address, e.g. `https://portal.example.com/api/feedback`. */
  endpoint: string
  reporter?: FeedbackReporter
  /**
   * `button` (the default) shows a Feedback button in a corner. `none` shows
   * nothing until `open` is set, for a site that opens it from its own menu.
   */
  trigger?: 'button' | 'none'
  open?: boolean
  onOpenChange?: (open: boolean) => void
  position?: 'bottom-right' | 'bottom-left'
  /** The corner button's label. Default "Feedback". */
  buttonLabel?: string
  /** Default `auto`: follows the visitor's light or dark setting. */
  colorScheme?: 'light' | 'dark' | 'auto'
  theme?: FeedbackTheme
  /**
   * The visitor's session replay, if the site records them. Default: read
   * from PostHog when the page has it as `window.posthog`.
   */
  sessionReplay?: () => SessionReplay | null
  /**
   * Who receives the report, named in the panel title ("Send feedback to
   * Acme") so visitors know it leaves this site. Without it the title is
   * "Send feedback".
   */
  recipient?: string
  /** Called with the report's id once the portal has it. */
  onSent?: (id: string) => void
  /** A link on the sent message, e.g. to the report in the portal. */
  sentLink?: (id: string) => { label: string; href: string }
  /**
   * Keep the page's console errors, warnings and failed requests from load,
   * to send with bug reports (the visitor can switch it off per report).
   * Default true.
   */
  diagnostics?: boolean
}
