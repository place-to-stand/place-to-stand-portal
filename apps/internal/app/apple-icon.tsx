import { BRAND_APPLE_ICON_PNG_BASE64 } from '@pts/portal-ui/brand-icon-assets'

import { faviconResponse } from '@/lib/business/favicon'

export const contentType = 'image/png'
export const size = { width: 180, height: 180 }

/** The home-screen icon: the uploaded icon if PNG or JPEG, else the built-in one. */
export default function AppleIcon() {
  return faviconResponse({
    fallbackPngBase64: BRAND_APPLE_ICON_PNG_BASE64,
    size,
    bandFontSize: 50,
    bandPadding: 11,
  })
}
