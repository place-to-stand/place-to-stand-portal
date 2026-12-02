'use client'

import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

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
import { CloseConfirm } from './close-confirm'
import { Editor } from './editor'
import { screenshotFile } from './encode'
import { Layer } from './layer'
import { Panel } from './panel'
import { postHogSessionReplay, sendFeedback } from './send'
import { ShadowHost } from './shadow-host'
import { initialState, reducer } from './state'
import { SentPanel } from './sent'
import { themeStyle, useDark } from './theme'
import { usePreviewUrl } from './use-preview-url'
import { TriggerButton } from './trigger-button'
import type { FeedbackWidgetProps } from './types'

const NO_ENTRIES: readonly ConsoleEntry[] = []
const subscribeNothing = () => () => {}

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
  recipient,
  diagnostics = true,
}: FeedbackWidgetProps) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const [hidden, setHidden] = useState(false)
  const [popupRoot, setPopupRoot] = useState<HTMLElement | null>(null)
  const hostRef = useRef<HTMLElement | null>(null)
  const openedAt = useRef(0)
  /** Where focus was before the panel opened, to hand it back on close. */
  const returnFocus = useRef<HTMLElement | null>(null)
  const thumbRef = useRef<HTMLButtonElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  /** The form's height as the report went, for the thank-you to shrink from. */
  const [sentFrom, setSentFrom] = useState<number | null>(null)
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

  /** The editor is shrinking back into the panel's thumbnail. */
  const [editorLeaving, setEditorLeaving] = useState(false)

  const [confirmingClose, setConfirmingClose] = useState(false)

  const close = useCallback(() => {
    setEditorLeaving(false)
    setConfirmingClose(false)
    dispatch({ kind: 'close' })
    onOpenChange?.(false)
    returnFocus.current?.focus()
    returnFocus.current = null
  }, [onOpenChange])

  // Closing keeps what was written, but the marks go with the screenshot.
  const requestClose = () => {
    if (state.marks.length > 0) setConfirmingClose(true)
    else close()
  }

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

  const ready = shot.status === 'ready' ? shot.shot : null
  const previewUrl = usePreviewUrl(ready, state.marks, pen)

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
    const { token } = state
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
          token,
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
      dispatch({ kind: 'sendFailed', token, error: result.error })
      return
    }
    setSentFrom(formRef.current?.offsetHeight ?? null)
    // A close asked for while it went is moot now.
    setConfirmingClose(false)
    dispatch({ kind: 'sent', token, id: result.id })
    onSent?.(result.id)
  }

  return (
    <ShadowHost onHost={onHost}>
      <div
        className={`fb-root text-foreground antialiased data-[hidden]:invisible${dark ? ' dark' : ''}`}
        data-hidden={hidden || undefined}
        style={themeStyle(theme)}
      >
        {trigger === 'button' && view === 'closed' ? (
          <TriggerButton
            side={side}
            label={buttonLabel}
            onOpen={() => {
              onOpenChange?.(true)
              open()
            }}
          />
        ) : null}

        {view !== 'closed' ? (
          // One dialog from open to close: the thank-you takes the form's
          // place without the dim going and coming back.
          <Layer
            onEscape={() =>
              view !== 'editing' && !confirmingClose && requestClose()
            }
            onOutsideClick={requestClose}
            onDismissed={close}
          >
            {view === 'sent' ? (
              <SentPanel side={side} fromHeight={sentFrom} onClose={close} />
            ) : /* Popups need their container in the dialog before anything opens. */
            popupRoot ? (
              <TooltipProvider>
                <PopupContainerProvider container={popupRoot}>
                  <Panel
                    state={state}
                    dispatch={dispatch}
                    side={side}
                    askEmail={askEmail}
                    previewUrl={previewUrl}
                    canCaptureScreen={canCaptureScreen()}
                    consoleSummary={consoleSummary}
                    recipient={recipient}
                    hidden={view === 'editing' && !editorLeaving}
                    inert={view === 'editing'}
                    thumbRef={thumbRef}
                    formRef={formRef}
                    onCaptureScreen={() => void captureFromScreen()}
                    onSend={() => void send()}
                    onClose={requestClose}
                  />

                  {view === 'editing' && ready ? (
                    <Editor
                      shot={ready}
                      marks={state.marks}
                      pen={pen}
                      origin={() =>
                        thumbRef.current?.getBoundingClientRect() ?? null
                      }
                      onClosing={() => setEditorLeaving(true)}
                      onDone={marks => {
                        setEditorLeaving(false)
                        dispatch({ kind: 'markupDone', marks })
                        backToPanel()
                      }}
                      onCancel={() => {
                        setEditorLeaving(false)
                        dispatch({ kind: 'markupCancel' })
                        backToPanel()
                      }}
                    />
                  ) : null}

                  <CloseConfirm
                    open={confirmingClose}
                    onKeep={() => setConfirmingClose(false)}
                    onClose={() => {
                      setConfirmingClose(false)
                      close()
                    }}
                  />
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
