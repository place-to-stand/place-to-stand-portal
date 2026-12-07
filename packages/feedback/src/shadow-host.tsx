import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { WIDGET_CSS } from './generated/styles'

const KEY_EVENTS = ['keydown', 'keyup', 'keypress'] as const
const POINTER_EVENTS = [
  'pointerdown',
  'mousedown',
  'touchstart',
  'click',
  'focusin',
] as const
const HIDING_ATTRIBUTES = ['aria-hidden', 'inert', 'data-base-ui-inert']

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
    // The page's own rules can match this element (`body > div`); these win.
    host.style.cssText =
      'all: initial !important; display: block !important; position: static !important;'
    const shadow = host.attachShadow({ mode: 'open' })
    const container = document.createElement('div')
    // A constructed sheet where the browser has them: parsed once, and
    // allowed by sites whose security policy refuses inline <style>.
    try {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(WIDGET_CSS)
      shadow.adoptedStyleSheets = [sheet]
      shadow.append(container)
    } catch {
      const style = document.createElement('style')
      style.textContent = WIDGET_CSS
      shadow.append(style, container)
    }
    // Keys typed in the widget stay in it: the site's own shortcuts (a `?`
    // help dialog, Ctrl K) would otherwise see them, since a shadow root
    // hides the input they came from. The widget's handlers run first.
    const stop = (event: Event) => event.stopPropagation()
    for (const type of KEY_EVENTS) host.addEventListener(type, stop)
    // Clicks and focus in the widget aren't the site's either: a site menu,
    // sheet or dialog that closes on an outside click stays open while the
    // visitor uses the screenshot bar, so it's in the picture.
    for (const type of POINTER_EVENTS) host.addEventListener(type, stop)
    // A site's modal hides everything else from screen readers and focus;
    // the widget opens above it, so it takes those marks back off.
    const unhide = new MutationObserver(() => {
      for (const name of HIDING_ATTRIBUTES) {
        if (host.hasAttribute(name)) host.removeAttribute(name)
      }
    })
    unhide.observe(host, {
      attributes: true,
      attributeFilter: HIDING_ATTRIBUTES,
    })
    document.body.append(host)
    // The shadow root is outside React; this hands React its mount point.
    // oxlint-disable-next-line react-compiler/set-state-in-effect -- one render, after the host is on the page
    setMount(container)
    onHost(host)
    return () => {
      onHost(null)
      unhide.disconnect()
      host.remove()
    }
  }, [onHost])

  return mount ? createPortal(children, mount) : null
}
