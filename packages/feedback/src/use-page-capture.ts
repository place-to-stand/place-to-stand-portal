import { useEffect, type Dispatch, type RefObject } from 'react'

import { capturePage } from './capture'
import type { Shot } from './compose'
import type { WidgetAction as Action, WidgetState as State } from './state'

/**
 * Takes the screenshot the state asks for (on open, or from the screenshot
 * bar). The widget's own host is left out, so the panel and the bar never
 * appear in it.
 */
export function usePageCapture(
  capture: State['capture'],
  hostRef: RefObject<HTMLElement | null>,
  dispatch: Dispatch<Action>
) {
  const token = capture?.token ?? null
  useEffect(() => {
    if (token === null) return
    let cancelled = false
    const take = async (): Promise<Shot | null> => {
      try {
        if (!hostRef.current) return null
        const canvas = await capturePage(hostRef.current)
        return { canvas, unit: canvas.width / Math.max(1, window.innerWidth) }
      } catch {
        return null
      }
    }
    void take().then(shot => {
      if (!cancelled) dispatch({ kind: 'captured', token, shot })
    })
    return () => {
      cancelled = true
    }
  }, [token, hostRef, dispatch])
}
