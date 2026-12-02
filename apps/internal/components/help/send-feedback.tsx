'use client'

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import dynamic from 'next/dynamic'
import posthog from 'posthog-js'

import type { SessionReplay } from '@placetostand/feedback'
import { installFeedbackDiagnostics } from '@placetostand/feedback/diagnostics'
import { postHogSessionReplay } from '@placetostand/feedback/send'
import { useBusinessName } from '@/components/providers/business-name'
import { useTheme } from '@/components/providers/theme-provider'
import { feedbackHref } from '@/lib/sheets/hrefs'

type SendFeedbackContextValue = {
  /** False when no project takes the portal's feedback (set in the project sheet). */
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

/**
 * The widget and its screenshot library load on first use, not with every
 * dashboard page.
 */
const FeedbackWidget = dynamic(
  () => import('@placetostand/feedback').then(module => module.FeedbackWidget),
  { ssr: false }
)

/** This browser's PostHog recording, so a report links to what led up to it. */
const portalSessionReplay = (): SessionReplay | null =>
  postHogSessionReplay(posthog)

const sentLink = (id: string) => ({
  label: 'Open in Feedback',
  href: feedbackHref(id),
})

/**
 * Owns Send feedback for the whole dashboard: the same widget client sites
 * use, opened from the user menu and ⌘K, filing into the project picked in
 * the project sheet. The sender is the signed-in person.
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
  const [loaded, setLoaded] = useState(false)
  const { theme } = useTheme()
  const businessName = useBusinessName()

  // Console errors are kept from page load, before the widget itself loads.
  useEffect(() => {
    if (projectId) installFeedbackDiagnostics()
  }, [projectId])
  const value = useMemo(
    () => ({
      available: Boolean(projectId),
      // The widget waits for the menu or palette to finish closing before
      // it takes the screenshot.
      open: () => {
        setLoaded(true)
        setIsOpen(true)
      },
    }),
    [projectId]
  )

  return (
    <SendFeedbackContext.Provider value={value}>
      {children}
      {projectId && loaded ? (
        <FeedbackWidget
          projectKey={projectId}
          endpoint='/api/feedback'
          trigger='none'
          open={isOpen}
          onOpenChange={setIsOpen}
          reporter={reporter}
          sessionReplay={portalSessionReplay}
          sentLink={sentLink}
          colorScheme={theme}
          recipient={businessName}
        />
      ) : null}
    </SendFeedbackContext.Provider>
  )
}
