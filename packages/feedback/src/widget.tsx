'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { Mark } from './annotate'
import {
  canCaptureScreen,
  capturePage,
  captureScreen,
  nextFrame,
} from './capture'
import { compose, penFor } from './compose'
import { Editor } from './editor'
import { screenshotFile } from './encode'
import { Layer } from './layer'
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

  const preview = useMemo(() => {
    if (!base) return null
    try {
      return compose(base, marks, pen, 760).toDataURL('image/jpeg', 0.85)
    } catch {
      // A canvas the browser won't read back (some images taint it).
      return null
    }
  }, [base, marks, pen])
  /** Where focus was before the panel opened, to hand it back on close. */
  const returnFocus = useRef<HTMLElement | null>(null)

  const setOpen = useCallback(
    (next: boolean) => {
      onOpenChange?.(next)
    },
    [onOpenChange]
  )

  const start = useCallback(async () => {
    returnFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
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
    returnFocus.current?.focus()
    returnFocus.current = null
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

  /** Focus back in the panel once the editor has gone. */
  const backToPanel = () =>
    requestAnimationFrame(() =>
      hostRef.current?.shadowRoot
        ?.querySelector<HTMLElement>('[data-autofocus]')
        ?.focus()
    )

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
    let file: File | null = null
    if (base) {
      try {
        file = await screenshotFile(compose(base, marks, pen))
      } catch {
        file = null
      }
      if (!file) {
        setSending(false)
        setError(
          'The screenshot can’t be sent from this page. Remove it, or retake it from your screen.'
        )
        return
      }
    }
    let replay: ReturnType<typeof sessionReplay> = null
    try {
      replay = sessionReplay()
    } catch {
      replay = null
    }
    const result = await sendFeedback(endpoint, projectKey, {
      ...values,
      name: reporter?.name ?? values.name,
      email: reporter?.email ?? values.email,
      screenshot: file,
      elapsedMs: performance.now() - openedAt.current,
      replay,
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

        {phase !== 'closed' ? (
          <Layer onEscape={() => phase !== 'editing' && close()}>
            {phase === 'form' ||
            phase === 'capturing' ||
            phase === 'editing' ? (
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
                  backToPanel()
                }}
                onCancel={() => {
                  setPhase('form')
                  backToPanel()
                }}
              />
            ) : null}

            {phase === 'sent' ? (
              <div
                className='panel'
                data-side={side}
                role='dialog'
                aria-label='Feedback sent'
              >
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
                  <button
                    type='button'
                    className='primary'
                    // oxlint-disable-next-line jsx-a11y-js/no-autofocus -- the panel just changed under the person; this is where they are
                    autoFocus
                    onClick={close}
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : null}
          </Layer>
        ) : null}
      </div>
    </ShadowHost>
  )
}
