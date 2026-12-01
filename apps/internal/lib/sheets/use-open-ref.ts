import { useEffect, useRef } from 'react'

/**
 * Whether the sheet is open now, read from an async callback. A sheet that
 * closes before its archive request goes out can be open again, on another
 * record, by the time the request returns: the callback checks this so it
 * doesn't close that one.
 */
export function useOpenRef(open: boolean) {
  const ref = useRef(open)
  useEffect(() => {
    ref.current = open
  }, [open])
  return ref
}
