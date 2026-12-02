import 'server-only'

import { ImageResponse } from 'next/og'

import { withPngCache } from '@pts/db/business-images'
import { BusinessImageCanvas } from '@pts/portal-ui/business-image-canvas'

/**
 * Draws an uploaded SVG to PNG bytes, for emails, PDFs and the tab icon;
 * each upload once per server instance (`withPngCache`).
 */
export const renderPng = withPngCache(async (svgDataUrl, size) => {
  const response = new ImageResponse(
    <BusinessImageCanvas
      src={svgDataUrl}
      drawWidth={size.drawWidth}
      drawHeight={size.drawHeight}
    />,
    { width: size.width, height: size.height }
  )
  return new Uint8Array(await response.arrayBuffer())
})
