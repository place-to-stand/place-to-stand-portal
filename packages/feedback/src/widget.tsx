'use client'

import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { MessageSquare } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { PopupContainerProvider } from '@placetostand/ui/popup-container'
import { TooltipProvider } from '@placetostand/ui/tooltip'

import {
  canCaptureScreen,
  capturePage,
  captureScreen,
  nextFrame,
} from './capture'
import { compose, penFor, type Shot } from './compose'
import {
  ignoreDiagnosticsFor,
  installFeedbackDiagnostics,
  readConsoleEntries,
  subscribeConsoleEntries,
  summarizeConsole,
  type ConsoleEntry,
} from './diagnostics'
import { Editor } from './editor'
import { screenshotFile } from './encode'
import { Layer } from './layer'
import { Panel } from './panel'
import { postHogSessionReplay, sendFeedback } from './send'
import { ShadowHost } from './shadow-host'
import { initialState, reducer } from './state'
import { SentNote } from './sent'
import { themeStyle, useDark } from './theme'
import type { FeedbackWidgetProps } from './types'

const NO_ENTRIES: readonly ConsoleEntry[] = []
const subscribeNothing = () => () => {}
const SENT_CLOSE_MS = 4000

/**
 * A feedback widget: a corner button (or the site's own menu item) opens a
 * panel with a screenshot of the page already attached. The visitor can
 * mark it up or leave it out, and sends the report to the portal.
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
  sentLink,
  recipient = 'Place To Stand',
  diagnostics = true,
}: FeedbackWidgetProps) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const [hidden, setHidden] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [popupRoot, setPopupRoot] = useState<HTMLElement | null>(null)
  const hostRef = useRef<HTMLElement | null>(null)
  const openedAt = useRef(0)
  /** Where focus was before the panel opened, to hand it back on close. */
  const returnFocus = useRef<HTMLElement | null>(null)
  const thumbRef = useRef<HTMLButtonElement>(null)
  const dark = useDark(colorScheme)
  const pen = penFor(theme?.pen, dark)
  const side = position === 'bottom-left' ? 'left' : 'right'
  const askEmail = !reporter?.email
  // Only an open panel follows the log: a page that logs in a loop doesn't
  // redraw a closed widget.
  const entries = useSyncExternalStore(
    state.view === 'closed' ? subscribeNothing : subscribeConsoleEntries,
    readConsoleEntries,
    () => NO_ENTRIES
  )
  const consoleSummary = diagnostics ? summarizeConsole(entries) : null
  const { view, shot } = state

  const onHost = useCallback((host: HTMLElement | null) => {
    hostRef.current = host
  }, [])

  useEffect(() => {
    if (!diagnostics) return
    installFeedbackDiagnostics()
    ignoreDiagnosticsFor(endpoint)
  }, [diagnostics, endpoint])

  const open = useCallback(() => {
    returnFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    openedAt.current = performance.now()
    dispatch({ kind: 'open' })
  }, [])

  const close = useCallback(() => {
    dispatch({ kind: 'close' })
    onOpenChange?.(false)
    returnFocus.current?.focus()
    returnFocus.current = null
  }, [onOpenChange])

  // Opened or closed by the site (its own menu item).
  useEffect(() => {
    if (openProp && view === 'closed') open()
    if (openProp === false && view !== 'closed') dispatch({ kind: 'close' })
  }, [openProp, view, open])

  // The screenshot is taken as the panel opens; the panel is left out of it.
  const captureToken = shot.status === 'capturing' ? shot.token : null
  useEffect(() => {
    if (captureToken === null) return
    let cancelled = false
    const take = async (): Promise<Shot | null> => {
      try {
        if (!hostRef.current) return null
        const canvas = await capturePage(hostRef.current)
        return { canvas, unit: canvas.width / Math.max(1, window.innerWidth) }
      } catch {
        return null
      }
    }
    void take().then(next => {
      if (!cancelled)
        dispatch({ kind: 'captured', token: captureToken, shot: next })
    })
    return () => {
      cancelled = true
    }
  }, [captureToken])

  // A small copy of the marked-up screenshot for the panel.
  const ready = shot.status === 'ready' ? shot.shot : null
  useEffect(() => {
    if (!ready) return
    let url: string | null = null
    let cancelled = false
    try {
      compose(ready, state.marks, pen, 320).toBlob(
        blob => {
          if (cancelled || !blob) return
          url = URL.createObjectURL(blob)
          setPreviewUrl(url)
        },
        'image/jpeg',
        0.85
      )
    } catch {
      // A canvas the browser won't read back (some images taint it).
    }
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
      setPreviewUrl(null)
    }
  }, [ready, state.marks, pen])

  // The thank-you closes itself.
  useEffect(() => {
    if (view !== 'sent') return
    const timer = setTimeout(close, SENT_CLOSE_MS)
    return () => clearTimeout(timer)
  }, [view, close])

  /** Focus back in the panel once the editor has gone. */
  const backToPanel = () =>
    requestAnimationFrame(() =>
      hostRef.current?.shadowRoot
        ?.querySelector<HTMLElement>('[data-autofocus]')
        ?.focus()
    )

  const captureFromScreen = async () => {
    // Out of the picture while the browser shares the tab.
    setHidden(true)
    await nextFrame()
    try {
      const canvas = await captureScreen()
      dispatch({ kind: 'retaking' })
      dispatch({
        kind: 'captured',
        token: state.token,
        shot: { canvas, unit: canvas.width / Math.max(1, window.innerWidth) },
      })
    } catch {
      // The visitor said no, or the browser can't: keep what there was.
    }
    setHidden(false)
  }

  const send = async () => {
    if (state.sending || !state.message.trim()) return
    dispatch({ kind: 'sending' })
    let file: File | null = null
    if (ready && state.includeShot) {
      try {
        file = await screenshotFile(compose(ready, state.marks, pen))
      } catch {
        file = null
      }
      if (!file) {
        dispatch({
          kind: 'sendFailed',
          error:
            'This page’s screenshot can’t be sent. Switch it off, or capture your screen instead.',
        })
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
      type: state.type,
      message: state.message,
      name: reporter?.name ?? '',
      email: reporter?.email ?? state.email,
      website: state.website,
      screenshot: file,
      consoleLog:
        state.type === 'bug' && state.includeConsole && entries.length
          ? entries
          : null,
      elapsedMs: performance.now() - openedAt.current,
      replay,
    })
    if (!result.ok) {
      dispatch({ kind: 'sendFailed', error: result.error })
      return
    }
    dispatch({ kind: 'sent', id: result.id })
    onSent?.(result.id)
  }

  const link = state.sentId && sentLink ? sentLink(state.sentId) : null

  return (
    <ShadowHost onHost={onHost}>
      <div
        className={`fb-root text-foreground antialiased data-[hidden]:invisible${dark ? ' dark' : ''}`}
        data-hidden={hidden || undefined}
        style={themeStyle(theme)}
      >
        {trigger === 'button' && view === 'closed' ? (
          <Button
            type='button'
            variant='outline'
            className='fixed bottom-4 rounded-full shadow-(--popover-shadow) data-[side=left]:left-4 data-[side=right]:right-4'
            data-side={side}
            onClick={() => {
              onOpenChange?.(true)
              open()
            }}
          >
            <MessageSquare />
            {buttonLabel}
          </Button>
        ) : null}

        {view !== 'closed' ? (
          <Layer onEscape={() => view !== 'editing' && close()}>
            {/* Popups need their container in the dialog before anything opens. */}
            {popupRoot ? (
              <TooltipProvider>
                <PopupContainerProvider container={popupRoot}>
                  {view === 'form' || view === 'editing' ? (
                    <Panel
                      state={state}
                      dispatch={dispatch}
                      side={side}
                      askEmail={askEmail}
                      previewUrl={previewUrl}
                      canCaptureScreen={canCaptureScreen()}
                      consoleSummary={consoleSummary}
                      recipient={recipient}
                      hidden={view === 'editing'}
                      thumbRef={thumbRef}
                      onCaptureScreen={() => void captureFromScreen()}
                      onSend={() => void send()}
                      onClose={close}
                    />
                  ) : null}

                  {view === 'editing' && ready ? (
                    <Editor
                      shot={ready}
                      marks={state.marks}
                      pen={pen}
                      origin={() =>
                        thumbRef.current?.getBoundingClientRect() ?? null
                      }
                      onDone={marks => {
                        dispatch({ kind: 'markupDone', marks })
                        backToPanel()
                      }}
                      onCancel={() => {
                        dispatch({ kind: 'markupCancel' })
                        backToPanel()
                      }}
                    />
                  ) : null}

                  {view === 'sent' ? (
                    <SentNote side={side} link={link} onClose={close} />
                  ) : null}
                </PopupContainerProvider>
              </TooltipProvider>
            ) : null}
            <div ref={setPopupRoot} />
          </Layer>
        ) : null}
      </div>
    </ShadowHost>
  )
}
