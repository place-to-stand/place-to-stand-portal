'use client'

import { createElement } from 'react'
import { createRoot } from 'react-dom/client'

import { FeedbackWidget } from './widget'
import type { FeedbackWidgetProps } from './types'

export { FeedbackWidget }
export { installFeedbackDiagnostics } from './diagnostics'
export { postHogSessionReplay, type PostHogLike } from './send'
export type {
  FeedbackReporter,
  FeedbackTheme,
  FeedbackType,
  FeedbackWidgetProps,
  SessionReplay,
} from './types'

/**
 * For a site without React components of its own: adds the widget to the
 * page and returns a function that removes it.
 */
export function mountFeedbackWidget(props: FeedbackWidgetProps): () => void {
  const anchor = document.createElement('div')
  document.body.append(anchor)
  const root = createRoot(anchor)
  root.render(createElement(FeedbackWidget, props))
  return () => {
    root.unmount()
    anchor.remove()
  }
}
