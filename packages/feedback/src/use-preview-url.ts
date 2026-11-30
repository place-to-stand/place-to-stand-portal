import { useEffect, useState } from 'react'

import type { Mark } from './annotate'
import { compose, type Shot } from './compose'

/**
 * A small copy of the marked-up screenshot for the panel. The old copy stays
 * until the new one is ready, so the thumbnail never blinks.
 */
export function usePreviewUrl(
  ready: Shot | null,
  marks: Mark[],
  pen: string
): string | null {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    try {
      compose(ready, marks, pen, 320).toBlob(
        blob => {
          if (cancelled || !blob) return
          const url = URL.createObjectURL(blob)
          setPreviewUrl(previous => {
            if (previous) URL.revokeObjectURL(previous)
            return url
          })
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
  return ready ? previewUrl : null
}
