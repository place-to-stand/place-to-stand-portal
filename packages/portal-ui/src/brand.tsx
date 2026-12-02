import type { CSSProperties } from 'react'

import { cn } from '@placetostand/ui/cn'

import { BlueprintMark } from './brand-mark'

/**
 * Place To Stand brand marks, matching the marketing site.
 *
 * `BrandLogo` is the marketing header lockup: the blueprint mark (an
 * accent-bordered square holding an accent dot) beside the business name in
 * Space Grotesk. Every logo in both portals is this lockup — the signed-in
 * headers, the public share pages, and the auth screens. The "PTS" tile with
 * corner brackets is the favicon only (see `brand-icon-assets.ts`).
 *
 * The wordmark reads `--font-space-grotesk`, which both apps' root layouts
 * load.
 */

/** Marketing brand tokens — see the marketing site's globals.css. */
export const BRAND = {
  bg: '#0e0f11',
  bgCard: '#1a1b1f',
  bgPanel: 'rgba(22, 24, 28, 0.88)',
  border: '#2a2b30',
  borderLight: '#3a3b40',
  text: '#e8e6e3',
  textMuted: '#a8a8ac',
  accent: '#b5f542',
  gridDot: '#2a2b30',
} as const

/** 24px dot grid, phased to match the marketing site's body background. */
export const BRAND_DOT_GRID: CSSProperties = {
  backgroundImage: `radial-gradient(circle, ${BRAND.gridDot} 1px, transparent 1px)`,
  backgroundSize: '24px 24px',
  backgroundPosition: '50% 12px',
}

/**
 * The marketing site's registration marks: accent brackets on the top-left
 * and bottom-right corners of a card. The parent must be `relative`; pass the
 * bracket colour as a border-colour class.
 */
export function BlueprintCorners({
  size = 12,
  className,
}: {
  size?: number
  className?: string
}) {
  const style = { width: size, height: size }

  return (
    <>
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute -top-px -left-px z-10 border-t border-l',
          className
        )}
        style={style}
      />
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute -right-px -bottom-px z-10 border-r border-b',
          className
        )}
        style={style}
      />
    </>
  )
}

/**
 * `theme` follows the portal's light/dark theme. The brand lime (#b5f542)
 * is built for the dark marketing ground and all but vanishes on white, so
 * light mode swaps in lime-600 for the mark. `brand` pins the dark marketing
 * colours, for the always-dark auth screens.
 */
type BrandTone = 'theme' | 'brand'

/**
 * An uploaded image (Settings → Business) for light and for dark mode. Both
 * are always set: with one version uploaded, both are it. `brand` is the
 * dark-mode version alone, or null when only a light-mode one exists, for
 * grounds that are always dark: a light-mode logo there could be unreadable,
 * so they show the name instead.
 */
export type ThemedImage = { light: string; dark: string; brand: string | null }

/** The image a tone can show, or null: `brand` needs a dark-mode version. */
function forTone(
  image: ThemedImage | null | undefined,
  tone: BrandTone
): ThemedImage | null {
  if (!image) return null
  return tone === 'brand' && !image.brand ? null : image
}

/**
 * Shows the version that fits the ground: `theme` follows light/dark mode,
 * `brand` (always dark) takes the dark-mode one; check `forTone` first.
 * `className` goes on a wrapping span, so a caller's `hidden` / `flex` can't
 * be overridden by the dark swap; `imgClassName` and `style` go on the image.
 */
function ThemedImg({
  image,
  tone,
  alt,
  className,
  imgClassName,
  style,
  width,
  height,
}: {
  image: ThemedImage
  tone: BrandTone
  alt: string
  className?: string
  imgClassName?: string
  style?: CSSProperties
  width?: number
  height?: number
}) {
  const props = {
    width,
    height,
    style,
    'aria-hidden': alt ? undefined : true,
  }
  const single = tone === 'brand' || image.light === image.dark
  return (
    <span className={cn('inline-flex', className)}>
      {single ? (
        <img
          src={tone === 'brand' ? (image.brand ?? image.dark) : image.light}
          alt={alt}
          className={imgClassName}
          {...props}
        />
      ) : (
        <>
          <img
            src={image.light}
            alt={alt}
            className={cn(imgClassName, 'dark:hidden')}
            {...props}
          />
          <img
            src={image.dark}
            alt={alt}
            className={cn(imgClassName, 'hidden dark:block')}
            {...props}
          />
        </>
      )}
    </span>
  )
}

/** The name every install starts with; the blueprint mark belongs to it. */
export const DEFAULT_BRAND_NAME = 'Place To Stand'

const TONE_CLASSES: Record<
  BrandTone,
  { frame: string; dot: string; word: string }
> = {
  theme: {
    frame: 'border-brand-lime-600 dark:border-brand-lime',
    dot: 'bg-brand-lime-600 dark:bg-brand-lime',
    word: 'text-foreground',
  },
  brand: {
    frame: 'border-brand-lime',
    dot: 'bg-brand-lime',
    word: 'text-brand-text',
  },
}

/**
 * The blueprint mark on its own — for spaces too tight for the wordmark
 * (the collapsed sidebar). Proportions follow the marketing header: a solid
 * 2px frame and a dot a third its size, spinning on hover (`BlueprintMark`).
 */
export function BrandLogoMark({
  size = 24,
  tone = 'theme',
  className,
  icon: iconProp,
  name = DEFAULT_BRAND_NAME,
}: {
  size?: number
  tone?: BrandTone
  className?: string
  /** The business's uploaded icon (Settings → Business), in place of the mark. */
  icon?: ThemedImage | null
  /**
   * The business name. Another business with no icon gets its first letter
   * in the frame: the blueprint mark belongs to Place To Stand.
   */
  name?: string
}) {
  const icon = forTone(iconProp, tone)
  if (icon) {
    return (
      <ThemedImg
        image={icon}
        tone={tone}
        alt=''
        width={size}
        height={size}
        className={cn('shrink-0', className)}
        imgClassName='object-contain'
        style={{ width: size, height: size }}
      />
    )
  }

  if (name !== DEFAULT_BRAND_NAME) {
    return (
      <span
        aria-hidden
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-sm border leading-none font-bold',
          TONE_CLASSES[tone].frame,
          TONE_CLASSES[tone].word,
          className
        )}
        style={{
          width: size,
          height: size,
          fontSize: Math.round(size * 0.6),
          fontFamily: 'var(--font-space-grotesk, inherit)',
        }}
      >
        {name.trim().charAt(0).toUpperCase() || '·'}
      </span>
    )
  }

  return (
    <BlueprintMark
      size={size}
      frameClassName={TONE_CLASSES[tone].frame}
      dotClassName={TONE_CLASSES[tone].dot}
      className={className}
    />
  )
}

const LOGO_SIZES = {
  sm: { mark: 16, text: 'text-[15px]', gap: 'gap-2' },
  md: { mark: 20, text: 'text-lg', gap: 'gap-2.5' },
  lg: { mark: 24, text: 'text-xl', gap: 'gap-3' },
} as const

/**
 * Mark + wordmark, as in the marketing site header. `lg` is its exact size.
 * An install that set its own business shows its uploaded logo, or its icon
 * and name; the blueprint mark only ever stands beside Place To Stand.
 */
export function BrandLogo({
  size = 'md',
  tone = 'theme',
  className,
  name = DEFAULT_BRAND_NAME,
  logo: logoProp,
  icon: iconProp,
}: {
  size?: keyof typeof LOGO_SIZES
  tone?: BrandTone
  className?: string
  name?: string
  /** Uploaded logo (Settings → Business): replaces mark and wordmark. */
  logo?: ThemedImage | null
  icon?: ThemedImage | null
}) {
  const logo = forTone(logoProp, tone)
  const icon = forTone(iconProp, tone)
  const { mark, text, gap } = LOGO_SIZES[size]

  if (logo) {
    return (
      <span className={cn('inline-flex items-center', text, className)}>
        {/* Struts: the built-in lockup's baseline and line height. */}
        <span
          aria-hidden
          className='inline-flex w-0 items-center'
          style={{ height: mark }}
        >
          <span style={{ height: Math.round(mark / 3) }} />
        </span>
        <ThemedImg
          image={logo}
          tone={tone}
          alt={name}
          imgClassName='w-auto max-w-[200px] object-contain'
          style={{ height: mark }}
        />
        <span aria-hidden className='w-0 overflow-hidden'>
          {'\u200b'}
        </span>
      </span>
    )
  }

  const showMark = Boolean(icon) || name === DEFAULT_BRAND_NAME

  return (
    <span className={cn('logo-link inline-flex items-center', gap, className)}>
      {showMark ? (
        <BrandLogoMark size={mark} tone={tone} icon={icon} name={name} />
      ) : null}
      <span
        className={cn(
          'font-bold tracking-tight whitespace-nowrap',
          text,
          TONE_CLASSES[tone].word
        )}
        style={{ fontFamily: 'var(--font-space-grotesk, inherit)' }}
      >
        {name}
      </span>
    </span>
  )
}

/**
 * Mark + wordmark + a mono micro-label naming which portal you are signing in
 * to. `label` is what distinguishes the two apps' screens from each other.
 * An uploaded logo takes the place of mark and wordmark. The screens are
 * always dark, so the dark-mode versions show.
 */
export function BrandLockup({
  label,
  name = DEFAULT_BRAND_NAME,
  logo: logoProp,
  icon: iconProp,
}: {
  label: string
  name?: string
  logo?: ThemedImage | null
  icon?: ThemedImage | null
}) {
  const logo = forTone(logoProp, 'brand')
  const icon = forTone(iconProp, 'brand')
  const showMark = !logo && (Boolean(icon) || name === DEFAULT_BRAND_NAME)
  return (
    <div className='logo-link flex flex-col items-center gap-4'>
      {showMark ? (
        <BrandLogoMark size={36} tone='brand' icon={icon} name={name} />
      ) : null}
      <div className='flex flex-col items-center gap-2'>
        {logo ? (
          <ThemedImg
            image={logo}
            tone='brand'
            alt={name}
            imgClassName='w-auto max-w-[240px] object-contain'
            style={{ height: 40 }}
          />
        ) : (
          <span
            className='text-xl font-bold tracking-tight'
            style={{
              color: BRAND.text,
              fontFamily: 'var(--font-space-grotesk, inherit)',
            }}
          >
            {name}
          </span>
        )}
        <span
          className='text-overline font-mono tracking-[0.1em] uppercase'
          style={{ color: BRAND.accent }}
        >
          {label}
        </span>
      </div>
    </div>
  )
}
