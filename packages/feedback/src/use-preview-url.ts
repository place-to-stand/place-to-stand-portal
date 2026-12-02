import { useEffect, useRef, useState } from 'react'

import type { Mark } from './annotate'
import { compose, type Shot } from './compose'

/**
 * A small copy of the marked-up screenshot for the panel. The old copy stays
 * until the new one is ready, so the thumbnail never blinks; a copy of an
 * earlier screenshot is never shown.
 */
/** The panel's width at up to 2x, the most it is ever drawn at. */
const PREVIEW_WIDTH = Math.round(480 * 2)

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
      // Drawn at the size the panel shows it, so its words stay readable.
      compose(ready, marks, pen, PREVIEW_WIDTH).toBlob(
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
