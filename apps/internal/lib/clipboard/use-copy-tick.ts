'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Copies a value and reports `copied` for two seconds, for a Copy button
 * that turns into a tick. A refused copy (permissions, insecure page) shows
 * no tick.
 */
export function useCopyTick(value: string | null) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const copy = useCallback(() => {
    if (!value) return
    navigator.clipboard.writeText(value).then(
      () => {
        setCopied(true)
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => setCopied(false), 2000)
      },
      () => setCopied(false)
    )
  }, [value])

  return { copied, copy }
}
