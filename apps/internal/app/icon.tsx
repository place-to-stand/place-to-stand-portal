import { BRAND_ICON_PNG_BASE64 } from '@pts/portal-ui/brand-icon-assets'

import { faviconResponse } from '@/lib/business/favicon'

export const contentType = 'image/png'
export const size = { width: 192, height: 192 }

/** The tab icon: the uploaded icon if PNG or JPEG, else the built-in one. */
export default function Icon() {
  return faviconResponse({
    fallbackPngBase64: BRAND_ICON_PNG_BASE64,
    size,
    bandFontSize: 54,
    bandPadding: 12,
  })
}
