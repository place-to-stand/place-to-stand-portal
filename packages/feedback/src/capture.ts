import { createContext, destroyContext, domToCanvas } from 'modern-screenshot'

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

/**
 * Gives the browser a turn every few milliseconds, so a long copy doesn't
 * freeze the page or the panel opening over it.
 */
function makeYielder(budget = 8): () => Promise<void> | undefined {
  let since = performance.now()
  return () => {
    if (performance.now() - since < budget) return undefined
    return nextTurn().then(() => {
      since = performance.now()
    })
  }
}

// One channel kept for good: a channel nothing holds on to can be collected
// before its message arrives, and the wait would never end. A message runs
// sooner than a timer, which browsers stretch to 4ms or more.
let channel: MessageChannel | null = null
const waiting: (() => void)[] = []
function nextTurn(): Promise<void> {
  if (!channel) {
    channel = new MessageChannel()
    channel.port1.onmessage = () => waiting.shift()?.()
  }
  const { port2 } = channel
  return new Promise(resolve => {
    waiting.push(resolve)
    port2.postMessage(null)
  })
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

const FLOW_PARENTS = new Set(['block', 'flow-root', 'list-item'])

/**
 * Leaves out page content that starts below the screen, so it isn't copied:
 * on a long page that copy is most of the wait. Only what can't move what's
 * on screen goes: a block in plain top-to-bottom flow (not in a flex, grid,
 * table or multi-column parent), not positioned itself, with some height
 * (popup containers have none), and holding nothing fixed, sticky or
 * absolutely placed that could show on screen. Measured against the page
 * as it was when the copy began, in case the visitor scrolls meanwhile.
 */
async function belowTheFold(
  foldInPage: number,
  pause: () => Promise<void> | undefined
): Promise<(node: Node) => boolean> {
  const placed = new Set<Element>()
  for (const element of document.body.querySelectorAll('*')) {
    const turn = pause()
    if (turn) await turn
    const { position } = getComputedStyle(element)
    if (
      position === 'fixed' ||
      position === 'absolute' ||
      position === 'sticky'
    ) {
      for (
        let up = element.parentElement;
        up && !placed.has(up);
        up = up.parentElement
      ) {
        placed.add(up)
      }
      placed.add(element)
    }
  }
  return node => {
    if (!(node instanceof HTMLElement) || placed.has(node)) return false
    const parent = node.parentElement
    if (!parent || node === document.body) return false
    const rect = node.getBoundingClientRect()
    if (rect.height === 0) return false
    // Its place in the page, wherever the page is scrolled to now.
    if (rect.top + window.scrollY <= foldInPage) return false
    const style = getComputedStyle(node)
    if (style.position !== 'static' && style.position !== 'relative')
      return false
    const parentStyle = getComputedStyle(parent)
    return (
      FLOW_PARENTS.has(parentStyle.display) &&
      parentStyle.columnCount === 'auto' &&
      style.float === 'none'
    )
  }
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
  const pause = makeYielder()
  const skip = await belowTheFold(scrollY + height, pause)
  const isPrivate = (node: Node) =>
    node instanceof Element && node.matches(PRIVATE_FIELD)
  const bodyMoves = getComputedStyle(document.body).transform !== 'none'
  const context = await createContext(document.documentElement, {
    autoDestruct: true,
    width,
    height,
    scale: Math.min(window.devicePixelRatio || 1, 2),
    backgroundColor: pageBackground(),
    filter: node =>
      node !== exclude &&
      !(node instanceof Element && node.hasAttribute(SCRATCH)) &&
      !skip(node),
    // Shift the copy so the part on screen sits in the frame. A margin, not
    // a transform: a transform on <html> would carry fixed headers with it.
    style: { marginLeft: `${-scrollX}px`, marginTop: `${-scrollY}px` },
    onCloneNode: cloned => {
      // The copier also shifts each element by its parent's scroll, and
      // <html> holds the window's: that lands on <body> as a transform,
      // doubling the margin above and dragging fixed sheets and headers
      // away. Take it off again (unless <body> had one of its own).
      if (bodyMoves || !(cloned instanceof HTMLElement)) return
      for (const child of cloned.children) {
        if (child instanceof HTMLElement && child.tagName === 'BODY') {
          child.style.transform = ''
        }
      }
    },
    timeout: 8000,
    // Lists and panels scrolled inside the page show where they are.
    features: { restoreScrollPosition: true },
    onCloneEachNode: cloned => {
      if (isPrivate(cloned) && cloned instanceof HTMLElement) {
        cloned.style.filter = 'blur(6px)'
      }
      // The copier waits on this, so the copy goes in short slices.
      return pause()
    },
  })
  // The copier makes its scratch page on first use, and that page finishes
  // loading a moment later, wiping what was put in it. Copying in slices
  // would run into that, so the scratch page is ready first.
  context.sandbox = await loadSandbox()
  try {
    return await domToCanvas(context)
  } finally {
    // The copier only clears up after a copy that worked; a failed one
    // would leave its scratch page in the site.
    destroyContext(context)
  }
}

const SCRATCH = 'data-feedback-scratch'

function loadSandbox(): Promise<HTMLIFrameElement> {
  const frame = document.createElement('iframe')
  frame.width = '0'
  frame.height = '0'
  frame.style.cssText = 'visibility:hidden;position:fixed'
  frame.setAttribute('aria-hidden', 'true')
  frame.setAttribute(SCRATCH, '')
  // The page is set before the frame goes in: an empty frame reports a
  // first, blank load of its own before the real one.
  frame.srcdoc = '<!DOCTYPE html><meta charset="UTF-8"><title></title><body>'
  return new Promise(resolve => {
    const done = () => {
      if (frame.contentDocument?.body) resolve(frame)
    }
    frame.addEventListener('load', done)
    // A page whose security policy stops the frame still gets a copy: the
    // copier then makes do without default styles.
    setTimeout(() => resolve(frame), 1000)
    document.body.append(frame)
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
