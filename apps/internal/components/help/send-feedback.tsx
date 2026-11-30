'use client'

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import posthog from 'posthog-js'

import { FeedbackWidget, type SessionReplay } from '@placetostand/feedback'

/** Longer than the menu and palette close animations. */
const MENU_CLOSE_MS = 300

type SendFeedbackContextValue = {
  /** False when no project takes the portal's feedback (Feedback tab). */
  available: boolean
  open: () => void
}

const SendFeedbackContext = createContext<SendFeedbackContextValue | null>(null)

export function useSendFeedback() {
  const context = useContext(SendFeedbackContext)
  if (!context) {
    throw new Error('useSendFeedback must be used within AppShell')
  }
  return context
}

/** This browser's PostHog recording, so a report links to what led up to it. */
function portalSessionReplay(): SessionReplay | null {
  try {
    const sessionId = posthog.get_session_id?.() ?? null
    if (!sessionId) return null
    return {
      sessionId,
      replayUrl:
        posthog.get_session_replay_url?.({ withTimestamp: true }) ?? null,
    }
  } catch {
    return null
  }
}

/**
 * Owns Send feedback for the whole dashboard: the same widget client sites
 * use, opened from the user menu and ⌘K, filing into the project picked on
 * its Feedback tab. The sender is the signed-in person.
 */
export function SendFeedbackProvider({
  projectId,
  reporter,
  children,
}: {
  projectId: string | null
  reporter: { name: string; email: string }
  children: ReactNode
}) {
  const [isOpen, setIsOpen] = useState(false)
  const value = useMemo(
    () => ({
      available: Boolean(projectId),
      // Opening takes a screenshot: wait for the menu or palette to finish
      // closing, so it isn't in the picture.
      open: () => window.setTimeout(() => setIsOpen(true), MENU_CLOSE_MS),
    }),
    [projectId]
  )

  return (
    <SendFeedbackContext.Provider value={value}>
      {children}
      {projectId ? (
        <FeedbackWidget
          projectKey={projectId}
          endpoint='/api/feedback'
          trigger='none'
          open={isOpen}
          onOpenChange={setIsOpen}
          reporter={reporter}
          sessionReplay={portalSessionReplay}
        />
      ) : null}
    </SendFeedbackContext.Provider>
  )
}
