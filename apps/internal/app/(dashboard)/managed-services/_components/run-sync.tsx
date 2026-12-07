'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

import { syncManagedRuns } from '../actions/runs'

const EVERY_MS = 10_000

/**
 * While a client has a run in progress, checks the runner every 10 seconds
 * and refreshes the page when one moves on or finishes. (The cron does the same every
 * 15 minutes for pages nobody has open.)
 */
export function RunSync({
  contractId,
  running,
}: {
  contractId: string
  running: boolean
}) {
  const router = useRouter()

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      void syncManagedRuns(contractId)
        .then(({ finished, progressed }) => {
          if (finished || progressed) router.refresh()
        })
        .catch(() => {})
    }, EVERY_MS)
    return () => clearInterval(timer)
  }, [contractId, router, running])

  return null
}
