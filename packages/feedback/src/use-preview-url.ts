import { useEffect, useRef, useState } from 'react'

import type { Mark } from './annotate'
import { compose, type Shot } from './compose'

/**
 * A small copy of the marked-up screenshot for the panel. The old copy stays
 * until the new one is ready, so the thumbnail never blinks; a copy of an
 * earlier screenshot is never shown.
 */
export function usePreviewUrl(
  ready: Shot | null,
  marks: Mark[],
  pen: string
): string | null {
  const [preview, setPreview] = useState<{ shot: Shot; url: string } | null>(
    null
  )
  const latest = useRef<string | null>(null)

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    try {
      compose(ready, marks, pen, 320).toBlob(
        blob => {
          if (cancelled || !blob) return
          const url = URL.createObjectURL(blob)
          if (latest.current) URL.revokeObjectURL(latest.current)
          latest.current = url
          setPreview({ shot: ready, url })
        },
        'image/jpeg',
        0.85
      )
    } catch {
      // A canvas the browser won't read back (some images taint it).
    }
    return () => {
      cancelled = true
    }
  }, [ready, marks, pen])

  // The last copy goes with the widget.
  useEffect(
    () => () => {
      if (latest.current) URL.revokeObjectURL(latest.current)
    },
    []
  )

  return ready && preview?.shot === ready ? preview.url : null
}
