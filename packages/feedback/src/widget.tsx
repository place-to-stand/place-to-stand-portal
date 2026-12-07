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

import { canCaptureScreen, captureScreen, nextFrame } from './capture'
import { penFor } from './compose'
import {
  ignoreDiagnosticsFor,
  installFeedbackDiagnostics,
  readConsoleEntries,
  subscribeConsoleEntries,
  summarizeConsole,
  type ConsoleEntry,
} from './diagnostics'
import { DiscardConfirm } from './discard-confirm'
import { Editor } from './editor'
import { clearDraft } from './draft-store'
import { shotsFromFiles } from './image-input'
import { Layer } from './layer'
import { Panel } from './panel'
import { reportImages } from './report-images'
import { postHogSessionReplay, sendFeedback } from './send'
import { ShadowHost } from './shadow-host'
import { initialState, isBlankDraft, MAX_SHOTS, reducer } from './state'
import { SentPanel } from './sent'
import { useThumbs } from './shot-list'
import { themeStyle, useDark } from './theme'
import { TriggerButton } from './trigger-button'
import { TuckBar } from './tuck-bar'
import { useDraft } from './use-draft'
import { usePageCapture } from './use-page-capture'
import type { FeedbackWidgetProps } from './types'

const NO_ENTRIES: readonly ConsoleEntry[] = []
const subscribeNothing = () => () => {}

/**
 * A feedback widget: a corner button (or the site's own menu item) opens a
 * panel with a screenshot of the page already attached. The visitor can add
 * more (the panel steps aside while they get the page ready), paste or drop
 * images in, mark any of them up or remove them, and send the report to the
 * portal. A report in progress is kept in the tab until sent or cancelled.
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
  /** Where focus was before the panel opened, to hand it back on close. */
  const returnFocus = useRef<HTMLElement | null>(null)
  const thumbs = useThumbs()
  const formRef = useRef<HTMLFormElement>(null)
  /** The form's height as the report went, for the thank-you to shrink from. */
  const [sentFrom, setSentFrom] = useState<number | null>(null)
  const dark = useDark(colorScheme)
  const pen = penFor(theme?.pen, dark)
  const side = position === 'bottom-left' ? 'left' : 'right'
  const askEmail = !reporter?.email
  /** Drafts belong to who is sending, where the site says. */
  const owner = reporter?.email ?? ''
  // Only an open panel follows the log: a page that logs in a loop doesn't
  // redraw a closed widget.
  const entries = useSyncExternalStore(
    state.view === 'closed' ? subscribeNothing : subscribeConsoleEntries,
    readConsoleEntries,
    () => NO_ENTRIES
  )
  const consoleSummary = diagnostics ? summarizeConsole(entries) : null
  const { view } = state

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
    dispatch({ kind: 'open', at: Date.now() })
  }, [])

  /** The editor is shrinking back into the panel's thumbnail. */
  const [editorLeaving, setEditorLeaving] = useState(false)

  const [confirmingCancel, setConfirmingCancel] = useState(false)

  /** Put away: the draft stays for next time. */
  const close = useCallback(() => {
    setEditorLeaving(false)
    setConfirmingCancel(false)
    dispatch({ kind: 'close' })
    onOpenChange?.(false)
    returnFocus.current?.focus()
    returnFocus.current = null
  }, [onOpenChange])

  /** Cancel: the draft goes, after asking when there's something to lose. */
  const discard = useCallback(() => {
    setEditorLeaving(false)
    setConfirmingCancel(false)
    dispatch({ kind: 'discard' })
    void clearDraft(projectKey, owner)
    onOpenChange?.(false)
    returnFocus.current?.focus()
    returnFocus.current = null
  }, [onOpenChange, projectKey, owner])

  const requestCancel = () => {
    if (isBlankDraft(state)) discard()
    else setConfirmingCancel(true)
  }

  const draftLoaded = useDraft(projectKey, owner, state, dispatch, onOpenChange)

  // Opened or closed by the site (its own menu item), once any saved draft
  // is back. Only a change of the site's value counts, so a draft that comes
  // back with its screenshot bar isn't shut before the site hears it opened.
  const lastOpenProp = useRef<boolean | undefined | null>(null)
  useEffect(() => {
    if (!draftLoaded) return
    const before = lastOpenProp.current
    lastOpenProp.current = openProp
    if (before === openProp) return
    if (openProp && view === 'closed') open()
    if (openProp === false && before !== null && view !== 'closed')
      dispatch({ kind: 'close' })
  }, [draftLoaded, openProp, view, open])

  usePageCapture(state.capture, hostRef, dispatch)

  const editing =
    state.editingKey === null
      ? null
      : (state.shots.find(item => item.key === state.editingKey) ?? null)

  /** Focus back in the panel once the editor has gone. */
  const backToPanel = () =>
    requestAnimationFrame(() =>
      hostRef.current?.shadowRoot
        ?.querySelector<HTMLElement>('[data-autofocus]')
        ?.focus()
    )

  const captureFromScreen = async () => {
    if (state.shots.length >= MAX_SHOTS) return
    // Out of the picture while the browser shares the tab.
    setHidden(true)
    await nextFrame()
    try {
      const canvas = await captureScreen()
      dispatch({
        kind: 'addShots',
        source: 'screenshot',
        shots: [
          { canvas, unit: canvas.width / Math.max(1, window.innerWidth) },
        ],
      })
    } catch {
      // The visitor said no, or the browser can't: keep what there was.
    }
    setHidden(false)
  }

  const addImages = async (files: File[]) => {
    const shots = await shotsFromFiles(files, MAX_SHOTS - state.shots.length)
    if (shots.length) dispatch({ kind: 'addShots', shots, source: 'upload' })
  }

  const send = async () => {
    if (state.sending || !state.message.trim()) return
    const { token } = state
    dispatch({ kind: 'sending' })
    const images = await reportImages(state.shots, pen)
    if (!images) {
      dispatch({
        kind: 'sendFailed',
        token,
        error:
          'One of the images can’t be sent. Remove it, or capture your screen instead.',
      })
      return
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
      images,
      consoleLog:
        state.type === 'bug' && state.includeConsole && entries.length
          ? entries
          : null,
      elapsedMs: Date.now() - (state.startedAt ?? 0),
      replay,
    })
    if (!result.ok) {
      dispatch({ kind: 'sendFailed', token, error: result.error })
      return
    }
    setSentFrom(formRef.current?.offsetHeight ?? null)
    // A cancel asked for while it went is moot now.
    setConfirmingCancel(false)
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
        {trigger === 'button' && view === 'closed' && draftLoaded ? (
          <TriggerButton
            side={side}
            label={buttonLabel}
            onOpen={() => {
              onOpenChange?.(true)
              open()
            }}
          />
        ) : null}

        {view === 'tucked' ? (
          <TuckBar
            count={state.shots.length}
            taking={state.capture !== null}
            onTake={() => dispatch({ kind: 'take' })}
            onBack={() => dispatch({ kind: 'untuck' })}
          />
        ) : null}

        {view === 'form' || view === 'editing' || view === 'sent' ? (
          // One dialog from open to close: the thank-you takes the form's
          // place without the dim going and coming back.
          <Layer
            onEscape={() => view !== 'editing' && !confirmingCancel && close()}
            onOutsideClick={close}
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
                    pen={pen}
                    canCaptureScreen={canCaptureScreen()}
                    consoleSummary={consoleSummary}
                    recipient={recipient}
                    hidden={view === 'editing' && !editorLeaving}
                    inert={view === 'editing'}
                    thumbRef={thumbs.ref}
                    formRef={formRef}
                    onAddShot={() => dispatch({ kind: 'tuck' })}
                    onAddImages={files => void addImages(files)}
                    onCaptureScreen={() => void captureFromScreen()}
                    onSend={() => void send()}
                    onClose={close}
                    onCancel={requestCancel}
                  />

                  {view === 'editing' && editing ? (
                    <Editor
                      key={editing.key}
                      shot={editing.shot}
                      marks={editing.marks}
                      pen={pen}
                      origin={() => thumbs.rectOf(editing.key)}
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

                  <DiscardConfirm
                    open={confirmingCancel}
                    onKeep={() => setConfirmingCancel(false)}
                    onDiscard={discard}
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
