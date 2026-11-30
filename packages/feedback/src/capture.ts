import { domToCanvas } from 'modern-screenshot'

const nextFrame = () =>
  new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

/**
 * The visible part of the page, drawn from the page itself, without asking
 * the visitor for anything. `exclude` is the widget's own element, left out
 * of the picture. Throws when the page can't be drawn (some cross-origin
 * images and frames block it); the panel then offers `captureScreen`.
 */
export async function capturePage(
  exclude: Element
): Promise<HTMLCanvasElement> {
  const { innerWidth: width, innerHeight: height, scrollX, scrollY } = window
  return domToCanvas(document.documentElement, {
    width,
    height,
    scale: Math.min(window.devicePixelRatio || 1, 2),
    filter: node => node !== exclude,
    // Shift the copy so the part on screen sits in the frame. A margin, not
    // a transform: a transform on <html> would carry fixed headers with it.
    style: { marginLeft: `${-scrollX}px`, marginTop: `${-scrollY}px` },
    timeout: 8000,
    // Lists and panels scrolled inside the page show where they are.
    features: { restoreScrollPosition: true },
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
