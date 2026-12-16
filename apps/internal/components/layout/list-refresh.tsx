'use client'

import {
  createContext,
  useContext,
  useTransition,
  type ReactNode,
  type TransitionStartFunction,
} from 'react'
import { cn } from '@/lib/utils'

import { FADE_MS, useDelayedPresence } from './use-delayed-presence'

const runNow: TransitionStartFunction = callback => {
  void callback()
}

// Two contexts: controls only need the stable start function, so they don't
// re-render when a refresh starts and ends; only the spinners read the state.
const StartRefreshContext = createContext<TransitionStartFunction>(runNow)
const IsRefreshingContext = createContext(false)

/**
 * One refresh state for the dashboard: list controls start their reloads
 * through it, and the page's main panel shows a spinner while one runs.
 */
export function ListRefreshProvider({ children }: { children: ReactNode }) {
  const [isRefreshing, startRefresh] = useTransition()
  // Spoken on the same timing as the spinner, so quick loads stay quiet.
  const announced = useDelayedPresence(isRefreshing) === 'in'
  return (
    <StartRefreshContext.Provider value={startRefresh}>
      <IsRefreshingContext.Provider value={isRefreshing}>
        {children}
        {/* One always-there live region, so screen readers hear it. */}
        <span role='status' className='sr-only'>
          {announced ? 'Loading…' : ''}
        </span>
      </IsRefreshingContext.Provider>
    </StartRefreshContext.Provider>
  )
}

/**
 * Runs a navigation that reloads the page's data (a filter, sort or page
 * change) as a tracked refresh. Outside the dashboard it simply runs.
 */
export function useStartRefresh(): TransitionStartFunction {
  return useContext(StartRefreshContext)
}

/**
 * The spinner at a panel's top right while its data reloads: a quarter arc
 * turning on a faint ring, in a 36px cell the height of
 * the filter fields beside it. It waits before showing and stays a moment
 * once shown (`useDelayedPresence`), fading in and out, so quick loads show
 * nothing and slow ones never blink. Nothing renders otherwise, so it takes
 * no space at rest. The provider's live region speaks for it.
 */
export function RefreshSpinner({ className }: { className?: string }) {
  const isRefreshing = useContext(IsRefreshingContext)
  const phase = useDelayedPresence(isRefreshing)
  if (phase === 'hidden') return null
  return (
    <span
      aria-hidden
      data-slot='refresh-spinner'
      // A transition, not an animation, so a load that restarts mid-fade
      // turns the fade around instead of dropping to nothing first.
      data-open={phase === 'in' ? '' : undefined}
      data-closed={phase === 'out' ? '' : undefined}
      style={{ transitionDuration: `${FADE_MS}ms` }}
      className={cn(
        'text-foreground pointer-events-none flex size-9 shrink-0 items-center justify-center',
        'opacity-100 transition-opacity ease-out data-closed:opacity-0 starting:opacity-0',
        className
      )}
    >
      <span className='size-[22px] animate-spin rounded-full border-2 border-current/20 border-t-current [animation-duration:0.8s] motion-reduce:[animation-duration:2.4s]' />
    </span>
  )
}
