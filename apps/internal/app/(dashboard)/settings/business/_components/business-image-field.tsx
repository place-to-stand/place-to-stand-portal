'use client'

import { useId, useState } from 'react'

import { Label } from '@placetostand/ui/label'

import { ImageUploadControls } from '@/components/forms/image-upload-controls'
import { OptionalMarker } from '@/components/ui/form'
import {
  BUSINESS_IMAGE_MAX_BYTES,
  BUSINESS_IMAGE_TYPES,
  isBusinessImageType,
} from '@/lib/business/images'
import type { BusinessImageChange } from '@/lib/business/settings-form'

import { dataUrlBytes, needsRaster, rasterizeToPng } from './rasterize-image'

type BusinessImageFieldProps = {
  label: string
  /** The stored image, or null when none is uploaded. */
  currentSrc: string | null
  change: BusinessImageChange
  onChange: (change: BusinessImageChange) => void
  error?: string
  disabled?: boolean
  /** The icon previews square; the logo keeps its shape. */
  shape: 'square' | 'wide'
  /** The ground the image is for, so the preview shows it on that colour. */
  ground: 'light' | 'dark'
  /** Size and types allowed, under the tile. */
  hint: string
}

/** Upload, replace or remove one logo or icon version. Nothing saves until Save. */
export function BusinessImageField({
  label,
  currentSrc,
  change,
  onChange,
  error,
  disabled,
  shape,
  ground,
  hint,
}: BusinessImageFieldProps) {
  const inputId = useId()
  const [localError, setLocalError] = useState<string | null>(null)

  const previewSrc =
    change.kind === 'replace'
      ? change.dataUrl
      : change.kind === 'remove'
        ? null
        : currentSrc

  const handleFile = async (file: File) => {
    if (!isBusinessImageType(file.type)) {
      setLocalError('Use an SVG, PNG, JPEG or WebP image.')
      return
    }
    if (needsRaster(file.type)) {
      // Drawn to a PNG so emails, PDFs and the tab icon can show it too;
      // smaller steps if a busy image comes out over the limit.
      try {
        for (const scale of [1, 0.75, 0.5]) {
          const png = await rasterizeToPng(file, shape, scale)
          if (dataUrlBytes(png) <= BUSINESS_IMAGE_MAX_BYTES) {
            setLocalError(null)
            onChange({ kind: 'replace', dataUrl: png })
            return
          }
        }
        setLocalError('Images must be 256 KB or smaller.')
      } catch {
        setLocalError('That file could not be read.')
      }
      return
    }
    if (file.size > BUSINESS_IMAGE_MAX_BYTES) {
      setLocalError('Images must be 256 KB or smaller.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setLocalError(null)
      onChange({ kind: 'replace', dataUrl: String(reader.result) })
    }
    reader.onerror = () => setLocalError('That file could not be read.')
    reader.readAsDataURL(file)
  }

  return (
    // Light then dark, side by side: the tiles are 64px tall, so they line up.
    <div className='grid content-start gap-2'>
      <Label htmlFor={inputId}>
        {label}
        <OptionalMarker />
      </Label>
      <ImageUploadControls
        inputId={inputId}
        shape={shape}
        ground={ground}
        image={
          previewSrc ? (
            // oxlint-disable-next-line next-js/no-img-element -- a data URL or our own route; next/image adds nothing
            <img
              src={previewSrc}
              alt={`${label} preview`}
              className='max-h-full max-w-full object-contain'
            />
          ) : null
        }
        noun={label.toLowerCase()}
        hint={hint}
        error={localError ?? error}
        accept={BUSINESS_IMAGE_TYPES.join(',')}
        onFile={file => void handleFile(file)}
        onRemove={() => {
          setLocalError(null)
          onChange(currentSrc ? { kind: 'remove' } : { kind: 'keep' })
        }}
        disabled={disabled}
      />
    </div>
  )
}
