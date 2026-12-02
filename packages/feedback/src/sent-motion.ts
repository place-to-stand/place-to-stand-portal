/**
 * The panel turning into its thank-you: the box eases to its new height, the
 * badge pops in, the check draws itself, and the words rise into place.
 */
import { reducedMotion } from './editor-motion'

const EASE = 'cubic-bezier(0.2, 0, 0, 1)'
/** A little past 1 and back: the badge lands rather than just appears. */
const POP = 'cubic-bezier(0.34, 1.56, 0.64, 1)'

export function sentIn(panel: HTMLElement, fromHeight: number | null) {
  // Started again (React runs effects twice in development): start over.
  for (const animation of panel.getAnimations({ subtree: true })) {
    animation.cancel()
  }
  panel.style.overflow = ''
  if (reducedMotion()) return

  const toHeight = panel.offsetHeight
  if (fromHeight && Math.abs(fromHeight - toHeight) > 1) {
    // Nothing scrolls or spills while it settles.
    panel.style.overflow = 'hidden'
    const resize = panel.animate(
      [{ height: `${fromHeight}px` }, { height: `${toHeight}px` }],
      { duration: 320, easing: EASE }
    )
    // A cancelled run leaves it to the run that replaced it.
    resize.finished.then(
      () => {
        panel.style.overflow = ''
      },
      () => undefined
    )
  }

  const badge = panel.querySelector<HTMLElement>('[data-sent-badge]')
  badge?.animate(
    [
      { opacity: 0, transform: 'scale(0.5)' },
      { opacity: 1, transform: 'scale(1)' },
    ],
    { duration: 420, delay: 80, easing: POP, fill: 'backwards' }
  )

  const check = panel.querySelector<SVGPathElement>('[data-sent-check]')
  check?.animate(
    [
      { strokeDasharray: 1, strokeDashoffset: 1 },
      { strokeDasharray: 1, strokeDashoffset: 0 },
    ],
    { duration: 320, delay: 260, easing: EASE, fill: 'backwards' }
  )

  panel.querySelectorAll<HTMLElement>('[data-sent-text]').forEach((text, i) =>
    text.animate(
      [
        { opacity: 0, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 280, delay: 120 + i * 70, easing: EASE, fill: 'backwards' }
    )
  )
}
