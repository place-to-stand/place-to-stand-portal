/**
 * An uploaded SVG drawn to PNG with `next/og` ImageResponse, for the places
 * that take no SVG (email headers, invoice PDFs, the tab icon). Sizes come
 * from `pngSizeForSvg` (`@pts/db/business-images`): the image centred on a
 * transparent canvas.
 *
 * Plain JSX with inline styles, like `BrandOgMark`: satori supports no CSS
 * classes, and keeping `next/og` out of this file means the package needs no
 * Next dependency.
 */
export function BusinessImageCanvas({
  src,
  drawWidth,
  drawHeight,
}: {
  /** The SVG as a data URL. */
  src: string
  drawWidth: number
  drawHeight: number
}) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Satori canvas, not the DOM — next/image rules don't apply here. */}
      <img src={src} width={drawWidth} height={drawHeight} alt='' />
    </div>
  )
}
