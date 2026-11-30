'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { drawMarks, type Mark } from './annotate'
import {
  canCaptureScreen,
  capturePage,
  captureScreen,
  nextFrame,
} from './capture'
import { Editor } from './editor'
import { screenshotFile } from './encode'
import { Panel, type PanelValues } from './panel'
import { postHogSessionReplay, sendFeedback } from './send'
import { ShadowHost } from './shadow-host'
import { themeStyle } from './styles'
import type { FeedbackWidgetProps } from './types'

type Phase = 'closed' | 'capturing' | 'form' | 'editing' | 'sent'

const EMPTY: PanelValues = {
  type: 'bug',
  message: '',
  name: '',
  email: '',
  website: '',
}

/** The screenshot with its marks, at full size or shrunk for the preview. */
function compose(
  base: HTMLCanvasElement,
  marks: Mark[],
  pen: string,
  width?: number
) {
  const factor = width ? Math.min(1, width / base.width) : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(base.width * factor)
  canvas.height = Math.round(base.height * factor)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const unit = Math.max(1, base.width / Math.max(1, window.innerWidth))
  // Marks are in the original's pixels: draw at full size, then shrink.
  const full = factor === 1 ? canvas : document.createElement('canvas')
  full.width = base.width
  full.height = base.height
  const fullContext = full.getContext('2d')
  if (!fullContext) return canvas
  drawMarks(fullContext, base, base, marks, { unit, pen })
  if (full !== canvas)
    context.drawImage(full, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** The markup pen: the site's theme colour, else red for the light or dark panel. */
function penFor(
  theme: FeedbackWidgetProps['theme'],
  colorScheme: FeedbackWidgetProps['colorScheme']
): string {
  if (theme?.pen) return theme.pen
  const dark =
    colorScheme === 'dark' ||
    (colorScheme !== 'light' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches)
  return dark ? '#fb7185' : '#e11d48'
}

/**
 * A feedback widget: a corner button (or the site's own menu item) opens a
 * panel that takes a screenshot of the page, lets the visitor mark it up,
 * and sends the report to the portal.
 */
export function FeedbackWidget({
  projectKey,
  endpoint,
  reporter,
  trigger = 'button',
  open: openProp,
  onOpenChange,
  position = 'bottom-right',
  buttonLabel = 'Feedback',
  colorScheme = 'auto',
  theme,
  sessionReplay = postHogSessionReplay,
  onSent,
}: FeedbackWidgetProps) {
  const [phase, setPhase] = useState<Phase>('closed')
  const [values, setValues] = useState<PanelValues>(EMPTY)
  const [base, setBase] = useState<HTMLCanvasElement | null>(null)
  const [marks, setMarks] = useState<Mark[]>([])
  const [hidden, setHidden] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hostRef = useRef<HTMLElement | null>(null)
  const openedAt = useRef(0)
  const side = position === 'bottom-left' ? 'left' : 'right'
  const askWho = !reporter?.name && !reporter?.email
  const pen = penFor(theme, colorScheme)

  const onHost = useCallback((host: HTMLElement | null) => {
    hostRef.current = host
  }, [])

  const preview = useMemo(
    () =>
      base
        ? compose(base, marks, pen, 760).toDataURL('image/jpeg', 0.85)
        : null,
    [base, marks, pen]
  )

  const setOpen = useCallback(
    (next: boolean) => {
      onOpenChange?.(next)
    },
    [onOpenChange]
  )

  const start = useCallback(async () => {
    setError(null)
    setMarks([])
    setPhase('capturing')
    openedAt.current = performance.now()
    // Out of the picture while the page is drawn.
    setHidden(true)
    await nextFrame()
    await nextFrame()
    let shot: HTMLCanvasElement | null = null
    try {
      shot = hostRef.current ? await capturePage(hostRef.current) : null
    } catch {
      shot = null
    }
    setHidden(false)
    setBase(shot)
    setPhase('form')
  }, [])

  const close = useCallback(() => {
    setPhase('closed')
    setBase(null)
    setMarks([])
    setError(null)
    setOpen(false)
  }, [setOpen])

  // Opened by the site (its own menu item).
  useEffect(() => {
    // Starting reads the page (a screenshot) and can't happen during render.
    // oxlint-disable-next-line react-compiler/set-state-in-effect -- the site opened it from its own menu
    if (openProp && phase === 'closed') void start()
    if (openProp === false && phase !== 'closed') {
      setPhase('closed')
      setBase(null)
      setMarks([])
    }
  }, [openProp, phase, start])

  const retakeFromScreen = async () => {
    setHidden(true)
    await nextFrame()
    try {
      setBase(await captureScreen())
      setMarks([])
    } catch {
      // The visitor said no, or the browser can't: keep what there was.
    }
    setHidden(false)
  }

  const send = async () => {
    setSending(true)
    setError(null)
    const file = base ? await screenshotFile(compose(base, marks, pen)) : null
    const result = await sendFeedback(endpoint, projectKey, {
      ...values,
      name: reporter?.name ?? values.name,
      email: reporter?.email ?? values.email,
      screenshot: file,
      elapsedMs: performance.now() - openedAt.current,
      replay: sessionReplay(),
    })
    setSending(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setValues(current => ({
      ...EMPTY,
      name: current.name,
      email: current.email,
    }))
    setBase(null)
    setMarks([])
    setPhase('sent')
    onSent?.(result.id)
  }

  return (
    <ShadowHost onHost={onHost}>
      <div
        className='root'
        data-scheme={colorScheme}
        data-hidden={hidden || undefined}
        style={themeStyle(theme)}
      >
        {trigger === 'button' && phase === 'closed' ? (
          <button
            type='button'
            className='trigger'
            data-side={side}
            onClick={() => {
              setOpen(true)
              void start()
            }}
          >
            {buttonLabel}
          </button>
        ) : null}

        {phase === 'form' || phase === 'capturing' || phase === 'editing' ? (
          <Panel
            side={side}
            values={values}
            onChange={setValues}
            askWho={askWho}
            screenshotUrl={preview}
            capturing={phase === 'capturing'}
            canCaptureScreen={canCaptureScreen()}
            sending={sending}
            error={error}
            onMarkUp={() => setPhase('editing')}
            onRemoveScreenshot={() => {
              setBase(null)
              setMarks([])
            }}
            onCaptureScreen={() => void retakeFromScreen()}
            onSend={() => void send()}
            onClose={close}
          />
        ) : null}

        {phase === 'editing' && base ? (
          <Editor
            image={base}
            marks={marks}
            pen={pen}
            onDone={next => {
              setMarks(next)
              setPhase('form')
            }}
            onCancel={() => setPhase('form')}
          />
        ) : null}

        {phase === 'sent' ? (
          <div className='panel' data-side={side} role='status'>
            <div className='head'>
              <h2 className='title'>Thanks, we got it.</h2>
              <button
                type='button'
                className='icon-button'
                aria-label='Close'
                onClick={close}
              >
                ✕
              </button>
            </div>
            <p className='hint'>
              It goes straight to the team building this site.
            </p>
            <div className='actions'>
              <button type='button' className='primary' onClick={close}>
                Close
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </ShadowHost>
  )
}
