import { domToCanvas } from 'modern-screenshot'

const nextFrame = () =>
  new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

/** Fields whose contents never go in a screenshot. */
const PRIVATE_FIELD =
  'input[type="password"], input[autocomplete^="cc-"], [data-feedback-private]'

/** Waits for menus and dialogs to finish closing (at most `limit` ms). */
async function settle(limit = 400) {
  const running = document
    .getAnimations()
    .filter(animation => animation.playState === 'running')
    .map(animation => animation.finished.catch(() => undefined))
  await Promise.race([
    Promise.all(running),
    new Promise(resolve => setTimeout(resolve, limit)),
  ])
}

/** No alpha: `transparent`, `rgba(…, 0)`, or any `… / 0)` form. */
const isClear = (color: string) =>
  !color ||
  color === 'transparent' ||
  /,\s*0(\.0*)?\)$/.test(color) ||
  /\/\s*0(\.0*)?%?\s*\)$/.test(color)

/**
 * What the browser paints behind the page: <html>'s background, else the one
 * <body> lends the canvas, else the browser's own for the page's colour
 * scheme (dark on a dark-scheme page). Without it, bare areas come out black.
 */
function pageBackground(): string {
  for (const element of [document.documentElement, document.body]) {
    if (!element) continue
    const color = getComputedStyle(element).backgroundColor
    if (!isClear(color)) return color
  }
  const probe = document.createElement('div')
  probe.style.cssText =
    'position:fixed;inset:0 auto auto 0;width:0;height:0;background-color:Canvas'
  document.documentElement.append(probe)
  const canvas = getComputedStyle(probe).backgroundColor
  probe.remove()
  return isClear(canvas) ? '#fff' : canvas
}

/**
 * The visible part of the page, drawn from the page itself, without asking
 * the visitor for anything. `exclude` is the widget's own element, left out
 * of the picture. Passwords, card fields and anything marked
 * `data-feedback-private` are blurred. Throws when the page can't be drawn
 * (some cross-origin images and frames block it); the panel then offers
 * `captureScreen`.
 */
export async function capturePage(
  exclude: Element
): Promise<HTMLCanvasElement> {
  await settle()
  const { innerWidth: width, innerHeight: height, scrollX, scrollY } = window
  const isPrivate = (node: Node) =>
    node instanceof Element && node.matches(PRIVATE_FIELD)
  return domToCanvas(document.documentElement, {
    width,
    height,
    scale: Math.min(window.devicePixelRatio || 1, 2),
    backgroundColor: pageBackground(),
    // Only what's on screen is drawn, so what lies below it isn't copied:
    // on a long page that copy is most of the wait. Leaving it out moves
    // nothing above it. Fixed and sticky parts are on screen by their box.
    filter: node =>
      node !== exclude &&
      !(node instanceof Element && node.getBoundingClientRect().top > height),
    // Shift the copy so the part on screen sits in the frame. A margin, not
    // a transform: a transform on <html> would carry fixed headers with it.
    style: { marginLeft: `${-scrollX}px`, marginTop: `${-scrollY}px` },
    timeout: 8000,
    // Lists and panels scrolled inside the page show where they are.
    features: { restoreScrollPosition: true },
    onCloneEachNode: cloned => {
      if (isPrivate(cloned) && cloned instanceof HTMLElement) {
        cloned.style.filter = 'blur(6px)'
      }
    },
  })
}

/**
 * One frame of the tab, through the browser's own screen sharing prompt.
 * Exact, but the visitor has to say yes; used when `capturePage` fails or
 * the visitor wants it. Call `hide` first so the widget isn't in the shot.
 */
export async function captureScreen(): Promise<HTMLCanvasElement> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false,
    // Chrome offers this tab first.
    preferCurrentTab: true,
  } as DisplayMediaStreamOptions)
  try {
    const video = document.createElement('video')
    video.srcObject = stream
    video.muted = true
    await video.play()
    // The prompt itself may still be fading out.
    await nextFrame()
    await nextFrame()
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No 2D canvas')
    context.drawImage(video, 0, 0)
    return canvas
  } finally {
    for (const track of stream.getTracks()) track.stop()
  }
}

/** True when the browser can share a screen at all (not on most phones). */
export const canCaptureScreen = () =>
  typeof navigator !== 'undefined' &&
  typeof navigator.mediaDevices?.getDisplayMedia === 'function'

export { nextFrame }
