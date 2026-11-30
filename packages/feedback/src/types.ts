export type FeedbackType = 'bug' | 'request' | 'question'

/**
 * Colours and shape for the widget, as CSS values. Anything left out keeps
 * the default, which follows the page's light or dark setting.
 */
export type FeedbackTheme = {
  /** Buttons and the selected type. */
  accent?: string
  /** Text on the accent colour. */
  accentText?: string
  background?: string
  text?: string
  /** Hints and secondary text. */
  muted?: string
  border?: string
  /** Corner radius of the panel, fields and buttons. */
  radius?: string
  font?: string
  /** The markup pen (boxes, arrows, notes). */
  pen?: string
}

/** Who is sending, when the site already knows. Hides the name and email fields. */
export type FeedbackReporter = {
  name?: string | null
  email?: string | null
}

export type SessionReplay = {
  sessionId: string | null
  replayUrl: string | null
}

export type FeedbackWidgetProps = {
  /** The project's widget key, from its Feedback tab in the portal. */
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
  /** Called with the report's id once the portal has it. */
  onSent?: (id: string) => void
}
