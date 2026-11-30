import { useId } from 'react'

import type { FeedbackType } from './types'

const TYPES: { type: FeedbackType; label: string; placeholder: string }[] = [
  {
    type: 'bug',
    label: 'Bug',
    placeholder: 'What went wrong? What did you expect to happen?',
  },
  { type: 'request', label: 'Request', placeholder: 'What would help you?' },
  {
    type: 'question',
    label: 'Question',
    placeholder: 'What would you like to know?',
  },
]

export type PanelValues = {
  type: FeedbackType
  message: string
  name: string
  email: string
  website: string
}

/** The report form: type, message, screenshot, and who is sending. */
export function Panel({
  side,
  values,
  onChange,
  askWho,
  screenshotUrl,
  capturing,
  canCaptureScreen,
  sending,
  error,
  onMarkUp,
  onRemoveScreenshot,
  onCaptureScreen,
  onSend,
  onClose,
}: {
  side: 'left' | 'right'
  values: PanelValues
  onChange: (values: PanelValues) => void
  /** False when the site already said who is sending. */
  askWho: boolean
  screenshotUrl: string | null
  capturing: boolean
  canCaptureScreen: boolean
  sending: boolean
  error: string | null
  onMarkUp: () => void
  onRemoveScreenshot: () => void
  onCaptureScreen: () => void
  onSend: () => void
  onClose: () => void
}) {
  const id = useId()
  const current = TYPES.find(item => item.type === values.type) ?? TYPES[0]
  const set = (patch: Partial<PanelValues>) => onChange({ ...values, ...patch })

  return (
    <form
      className='panel'
      data-side={side}
      role='dialog'
      aria-label='Send feedback'
      onSubmit={event => {
        event.preventDefault()
        onSend()
      }}
    >
      <div className='head'>
        <h2 className='title'>Send feedback</h2>
        <button
          type='button'
          className='icon-button'
          aria-label='Close'
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <div className='types' role='group' aria-label='Kind of feedback'>
        {TYPES.map(item => (
          <button
            key={item.type}
            type='button'
            className='type'
            aria-pressed={values.type === item.type}
            onClick={() => set({ type: item.type })}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className='field'>
        <label className='label' htmlFor={`${id}-message`}>
          Message
        </label>
        <textarea
          id={`${id}-message`}
          className='textarea'
          required
          // oxlint-disable-next-line jsx-a11y-js/no-autofocus -- the panel opened on request; typing starts here
          autoFocus
          data-autofocus
          maxLength={5000}
          placeholder={current.placeholder}
          value={values.message}
          onChange={event => set({ message: event.target.value })}
        />
      </div>

      <div className='shot'>
        <span className='label'>Screenshot</span>
        {capturing ? (
          <p className='hint'>Taking a screenshot…</p>
        ) : screenshotUrl ? (
          <>
            <button
              type='button'
              className='thumb'
              aria-label='Mark up the screenshot'
              onClick={onMarkUp}
            >
              <img src={screenshotUrl} alt='The page as you see it' />
            </button>
            <div className='links'>
              <button type='button' className='link' onClick={onMarkUp}>
                Mark up
              </button>
              {canCaptureScreen ? (
                <button
                  type='button'
                  className='link'
                  onClick={onCaptureScreen}
                >
                  Retake from screen
                </button>
              ) : null}
              <button
                type='button'
                className='link'
                onClick={onRemoveScreenshot}
              >
                Remove
              </button>
            </div>
          </>
        ) : (
          <>
            <p className='hint'>No screenshot.</p>
            {canCaptureScreen ? (
              <div className='links'>
                <button
                  type='button'
                  className='link'
                  onClick={onCaptureScreen}
                >
                  Take one from your screen
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>

      {askWho ? (
        <div className='row'>
          <div className='field'>
            <label className='label' htmlFor={`${id}-name`}>
              {/* oxlint-disable-next-line pts/copy -- the widget runs on other sites, outside the portal's form components */}
              Name <span className='optional'>(optional)</span>
            </label>
            <input
              id={`${id}-name`}
              className='input'
              autoComplete='name'
              maxLength={200}
              value={values.name}
              onChange={event => set({ name: event.target.value })}
            />
          </div>
          <div className='field'>
            <label className='label' htmlFor={`${id}-email`}>
              {/* oxlint-disable-next-line pts/copy -- the widget runs on other sites, outside the portal's form components */}
              Email <span className='optional'>(optional)</span>
            </label>
            <input
              id={`${id}-email`}
              className='input'
              type='email'
              autoComplete='email'
              maxLength={320}
              value={values.email}
              onChange={event => set({ email: event.target.value })}
            />
          </div>
        </div>
      ) : null}

      <div className='honeypot' aria-hidden='true'>
        <label htmlFor={`${id}-website`}>Website</label>
        <input
          id={`${id}-website`}
          tabIndex={-1}
          autoComplete='off'
          value={values.website}
          onChange={event => set({ website: event.target.value })}
        />
      </div>

      {error ? (
        <p className='error' role='alert'>
          {error}
        </p>
      ) : null}

      <div className='actions'>
        <button type='button' className='secondary' onClick={onClose}>
          Cancel
        </button>
        <button
          type='submit'
          className='primary'
          disabled={sending || capturing || values.message.trim().length === 0}
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </form>
  )
}
