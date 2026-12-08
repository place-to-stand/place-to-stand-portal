'use client'

import type { MsFindingStatus } from './types'

type FindingDecided = { id: string; status: MsFindingStatus }

type Listener = (decided: FindingDecided) => void

const listeners = new Set<Listener>()

/**
 * Announces a saved decision on a finding, so an open run report can mark
 * its row in place without reloading the report (its lists and ratings
 * wait for the report's Refresh).
 */
export const emitFindingDecided = (decided: FindingDecided) => {
  for (const listener of listeners) {
    listener(decided)
  }
}

export const subscribeFindingDecided = (listener: Listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
