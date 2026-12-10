'use client'

type Listener = (ids: string[]) => void

const listeners = new Set<Listener>()

/**
 * Announces findings just turned into tasks (Turn into task, Make tasks),
 * so an open run report can show their task in place. Tasked findings stay
 * in its lists, so nothing moves.
 */
export const emitFindingsTasked = (ids: string[]) => {
  if (!ids.length) return
  for (const listener of listeners) listener(ids)
}

export const subscribeFindingsTasked = (listener: Listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
