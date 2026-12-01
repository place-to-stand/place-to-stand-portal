import { useSyncExternalStore, type CSSProperties } from 'react'

import type { FeedbackTheme } from './types'

/** The site's colours, as the @placetostand/ui tokens they replace. */
export function themeStyle(theme: FeedbackTheme | undefined): CSSProperties {
  if (!theme) return {}
  const vars: Record<string, string | undefined> = {
    '--primary': theme.accent,
    '--ring': theme.accent,
    '--primary-foreground': theme.accentText,
    '--background': theme.background,
    '--popover': theme.background,
    '--card': theme.background,
    '--foreground': theme.text,
    '--popover-foreground': theme.text,
    '--card-foreground': theme.text,
    '--muted-foreground': theme.muted,
    '--border': theme.border,
    '--input': theme.border,
    '--radius': theme.radius,
  }
  return {
    ...(Object.fromEntries(
      Object.entries(vars).filter(([, value]) => value)
    ) as CSSProperties),
    ...(theme.font ? { fontFamily: theme.font } : {}),
  }
}

/** Whether the widget draws dark: the site's choice, else the visitor's. */
export function useDark(colorScheme: 'light' | 'dark' | 'auto') {
  const prefersDark = useSyncExternalStore(
    listener => {
      const query = window.matchMedia('(prefers-color-scheme: dark)')
      query.addEventListener('change', listener)
      return () => query.removeEventListener('change', listener)
    },
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    () => false
  )
  return colorScheme === 'auto' ? prefersDark : colorScheme === 'dark'
}
