import { useEffect, type Dispatch, type RefObject } from 'react'

import { capturePage, nextFrame } from './capture'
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
  dispatch: Dispatch<Action>,
  /** The panel (or the bar) is on screen: drawing the page holds up the
   * browser, so it waits until the visitor already sees the widget. */
  ready: boolean
) {
  const token = capture?.token ?? null
  useEffect(() => {
    if (token === null || !ready) return
    let cancelled = false
    const take = async (): Promise<Shot | null> => {
      try {
        await nextFrame()
        await nextFrame()
        if (cancelled || !hostRef.current) return null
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
  }, [token, ready, hostRef, dispatch])
}
