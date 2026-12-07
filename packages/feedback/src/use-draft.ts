import { useEffect, useRef, type Dispatch } from 'react'

import { clearDraft, loadDraft, saveDraft } from './draft-store'
import { markFeedbackTucked } from './resume'
import {
  isBlankDraft,
  type WidgetAction as Action,
  type WidgetState as State,
} from './state'

/**
 * Keeps a report in progress in this tab until it is sent or cancelled, and
 * brings it back after a full page load: put away, or with its screenshot
 * bar up if the visitor was getting the page ready (the site hears the
 * widget opened).
 */
export function useDraft(
  projectKey: string,
  state: State,
  dispatch: Dispatch<Action>,
  onOpenChange: ((open: boolean) => void) | undefined
) {
  const onOpenChangeRef = useRef(onOpenChange)
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange
  })

  useEffect(() => {
    let cancelled = false
    void loadDraft(projectKey).then(draft => {
      if (cancelled || !draft) return
      dispatch({ kind: 'restore', draft })
      if (draft.tucked) onOpenChangeRef.current?.(true)
    })
    return () => {
      cancelled = true
    }
  }, [projectKey, dispatch])

  const { type, message, email, includeConsole, shots, sentId } = state
  const tucked = state.view === 'tucked'

  useEffect(() => {
    markFeedbackTucked(projectKey, tucked)
  }, [projectKey, tucked])

  useEffect(() => {
    if (sentId || isBlankDraft({ message, shots })) {
      void clearDraft(projectKey)
      return
    }
    const timer = setTimeout(() => {
      void saveDraft(projectKey, {
        type,
        message,
        email,
        includeConsole,
        shots,
        tucked,
      })
    }, 400)
    return () => clearTimeout(timer)
  }, [projectKey, type, message, email, includeConsole, shots, tucked, sentId])
}
