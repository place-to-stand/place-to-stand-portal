/**
 * The mark-up editor grows out of the panel's thumbnail and shrinks back
 * into it, so it is clear the screenshot is what is being edited and not the
 * page behind it.
 */

const EASE = 'cubic-bezier(0.2, 0, 0, 1)'

const reducedMotion = () =>
  typeof matchMedia === 'function' &&
  matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * From the thumbnail to where `element` sits. The thumbnail shows the top of
 * the screenshot at its width, so the scale follows the width and the rest
 * is clipped off until it grows.
 */
function zoomFrames(element: HTMLElement, from: DOMRect): Keyframe[] {
  const to = element.getBoundingClientRect()
  if (!to.width || !to.height) return []
  const scale = from.width / to.width
  const cut = Math.max(0, to.height - from.height / scale)
  return [
    {
      transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`,
      clipPath: `inset(0 0 ${cut}px 0 round ${6 / scale}px)`,
    },
    { transform: 'none', clipPath: 'inset(0 0 0 0 round 6px)' },
  ]
}

const settle = (animation: Animation) =>
  animation.finished.then(
    () => undefined,
    () => undefined
  )

export function zoomIn(element: HTMLElement, from: DOMRect | null) {
  if (!from || reducedMotion()) return
  const frames = zoomFrames(element, from)
  if (frames.length) element.animate(frames, { duration: 300, easing: EASE })
}

export function zoomOut(
  element: HTMLElement,
  from: DOMRect | null
): Promise<void> {
  // Closed while still opening: measure where it rests, not mid-zoom.
  for (const animation of element.getAnimations()) animation.cancel()
  if (!from || reducedMotion()) return Promise.resolve()
  const frames = zoomFrames(element, from).reverse()
  if (!frames.length) return Promise.resolve()
  return settle(
    element.animate(frames, { duration: 220, easing: EASE, fill: 'forwards' })
  )
}

export function fade(
  element: HTMLElement | null,
  show: boolean,
  { duration = 200, delay = 0 } = {}
): Promise<void> {
  if (!element || reducedMotion()) return Promise.resolve()
  const frames = [{ opacity: 0 }, { opacity: 1 }]
  return settle(
    element.animate(show ? frames : frames.reverse(), {
      duration,
      delay,
      easing: EASE,
      fill: 'both',
    })
  )
}
