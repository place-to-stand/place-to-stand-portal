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

// Eight dots on an 8.5px radius, each lit 0.12s after the one before it.
// Negative delays start mid-cycle, so the ring moves from the first frame.
const DOT_COUNT = 8
const DOT_STEP_S = 0.12
const DOTS = Array.from({ length: DOT_COUNT }, (_, i) => {
  const angle = (i / DOT_COUNT) * 2 * Math.PI
  return {
    x: (Math.sin(angle) * 8.5).toFixed(2),
    y: (-Math.cos(angle) * 8.5).toFixed(2),
    delay: ((i - DOT_COUNT) * DOT_STEP_S).toFixed(2),
  }
})

/**
 * The spinner at a panel's top right while its data reloads: a ring of
 * eight dots lit in turn, in a 36px cell the height of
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
      <span className='relative size-[22px]'>
        {DOTS.map(dot => (
          <span
            key={dot.delay}
            className='absolute top-1/2 left-1/2 -m-[1.75px] size-[3.5px] animate-[refresh-dot_0.96s_linear_infinite] rounded-full bg-current opacity-20 motion-reduce:animate-[refresh-dot_2.4s_linear_infinite]'
            style={{
              transform: `translate(${dot.x}px, ${dot.y}px)`,
              animationDelay: `${dot.delay}s`,
            }}
          />
        ))}
      </span>
    </span>
  )
}
