import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { WIDGET_CSS } from './styles'

/**
 * Renders the widget into its own shadow root at the end of `<body>`, so it
 * looks the same on every site and the site's styles stay untouched.
 * `onHost` hands back the outer element (left out of screenshots).
 */
export function ShadowHost({
  children,
  onHost,
}: {
  children: ReactNode
  onHost: (host: HTMLElement | null) => void
}) {
  const [mount, setMount] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const host = document.createElement('div')
    host.setAttribute('data-placetostand-feedback', '')
    const shadow = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = WIDGET_CSS
    const container = document.createElement('div')
    shadow.append(style, container)
    document.body.append(host)
    // The shadow root is outside React; this hands React its mount point.
    // oxlint-disable-next-line react-compiler/set-state-in-effect -- one render, after the host is on the page
    setMount(container)
    onHost(host)
    return () => {
      onHost(null)
      host.remove()
    }
  }, [onHost])

  return mount ? createPortal(children, mount) : null
}
