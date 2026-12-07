import { useEffect, useRef, useState, type Dispatch } from 'react'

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

  // Nothing is saved or cleared until the saved draft has been read, or the
  // blank first render would wipe it.
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const loaded = loadedFor === projectKey
  useEffect(() => {
    let cancelled = false
    void loadDraft(projectKey).then(draft => {
      if (cancelled) return
      if (draft) {
        dispatch({ kind: 'restore', draft })
        if (draft.tucked) onOpenChangeRef.current?.(true)
      }
      setLoadedFor(projectKey)
    })
    return () => {
      cancelled = true
    }
  }, [projectKey, dispatch])

  const { type, message, email, includeConsole, shots, sentId } = state
  const tucked = state.view === 'tucked'

  useEffect(() => {
    if (loaded) markFeedbackTucked(projectKey, tucked)
  }, [loaded, projectKey, tucked])

  useEffect(() => {
    if (!loaded) return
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
  }, [
    loaded,
    projectKey,
    type,
    message,
    email,
    includeConsole,
    shots,
    tucked,
    sentId,
  ])
}
