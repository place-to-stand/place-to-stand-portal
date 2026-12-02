import { useId, type Ref } from 'react'
import { Camera, LoaderCircle, Pencil, SquareTerminal, X } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { Input } from '@placetostand/ui/input'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import { SegmentedControl } from '@placetostand/ui/segmented-control'
import { Switch } from '@placetostand/ui/switch'
import { Textarea } from '@placetostand/ui/textarea'

import { PANEL_SHELL } from './panel-shell'
import type { WidgetAction, WidgetState } from './state'
import type { FeedbackType } from './types'

const TYPES = [
  { value: 'bug', label: 'Bug' },
  { value: 'request', label: 'Request' },
  { value: 'question', label: 'Question' },
] as const satisfies readonly { value: FeedbackType; label: string }[]

const PLACEHOLDERS: Record<FeedbackType, string> = {
  bug: 'What happened? What did you expect?',
  request: 'What would make this better?',
  question: 'What would you like to know?',
}

/**
 * The screenshot's own shape, between 4:3 and 2:1: a wide page shows whole,
 * a phone's tall one shows its top.
 */
const previewAspect = ({
  canvas,
}: {
  canvas: { width: number; height: number }
}) => Math.min(2, Math.max(4 / 3, canvas.width / Math.max(1, canvas.height)))

/** A quiet row for an attachment: what it is, a line under it, its controls. */
function AttachmentRow({
  media,
  title,
  caption,
  children,
}: {
  media?: React.ReactNode
  title: React.ReactNode
  caption: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className='flex items-center gap-3'>
      {media}
      <div className='min-w-0 flex-1'>
        <p className='text-foreground truncate text-sm font-medium'>{title}</p>
        <p className='text-muted-foreground truncate text-xs'>{caption}</p>
      </div>
      {children}
    </div>
  )
}

/** The report form: type, message, attachments, and who is sending. */
export function Panel({
  state,
  dispatch,
  side,
  askEmail,
  previewUrl,
  canCaptureScreen,
  consoleSummary,
  recipient,
  hidden,
  inert,
  thumbRef,
  formRef,
  onCaptureScreen,
  onSend,
  onClose,
}: {
  state: WidgetState
  dispatch: (action: WidgetAction) => void
  side: 'left' | 'right'
  /** False when the site already said who is sending. */
  askEmail: boolean
  previewUrl: string | null
  canCaptureScreen: boolean
  /** "2 errors, 1 failed request", or null when there is nothing to send. */
  consoleSummary: string | null
  /** Who gets the report, named in the title. */
  recipient?: string
  /** Kept in place, out of sight, while the screenshot is marked up. */
  hidden: boolean
  /** Out of reach while the editor is over it, even as it shows through. */
  inert?: boolean
  /** The screenshot's thumbnail, which the editor grows out of. */
  thumbRef: Ref<HTMLButtonElement>
  /** Measured as a report goes, so the thank-you can shrink from its height. */
  formRef: Ref<HTMLFormElement>
  onCaptureScreen: () => void
  onSend: () => void
  onClose: () => void
}) {
  const id = useId()
  const set = (patch: Extract<WidgetAction, { kind: 'edit' }>['patch']) =>
    dispatch({ kind: 'edit', patch })
  const { shot } = state
  const locked = state.sending

  return (
    <form
      ref={formRef}
      className={`${PANEL_SHELL} animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 transition-none duration-200 data-hidden:invisible`}
      data-side={side}
      data-hidden={hidden ? '' : undefined}
      inert={hidden || inert}
      aria-labelledby={`${id}-title`}
      onSubmit={event => {
        event.preventDefault()
        onSend()
      }}
    >
      <div className='-my-1 flex items-center justify-between gap-2'>
        <h2 id={`${id}-title`} className='text-sm font-semibold'>
          {recipient ? `Send feedback to ${recipient}` : 'Send feedback'}
        </h2>
        <RowActionButton
          type='button'
          label='Close'
          icon={<X />}
          onClick={onClose}
        />
      </div>

      <SegmentedControl
        aria-label='Kind of feedback'
        className='w-full'
        value={state.type}
        onValueChange={type => set({ type })}
        options={TYPES}
        disabled={locked}
      />

      <Textarea
        aria-label='Message'
        required
        // oxlint-disable-next-line jsx-a11y-js/no-autofocus -- the panel opened on request; typing starts here
        autoFocus
        data-autofocus
        rows={6}
        maxLength={5000}
        className='max-h-80 min-h-36 resize-none'
        placeholder={PLACEHOLDERS[state.type]}
        value={state.message}
        disabled={locked}
        onChange={event => set({ message: event.target.value })}
        onKeyDown={event => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            onSend()
          }
        }}
      />

      <div className='flex flex-col gap-3'>
        {shot.status === 'capturing' ? (
          <div className='flex flex-col gap-2'>
            <div className='bg-muted flex aspect-[16/10] max-h-[28dvh] w-full animate-pulse items-center justify-center rounded-md border'>
              <LoaderCircle className='text-muted-foreground size-5 animate-spin' />
            </div>
            <AttachmentRow title='Screenshot' caption='Taking it now…' />
          </div>
        ) : shot.status === 'ready' && previewUrl ? (
          <div className='flex flex-col gap-2'>
            {/* Big enough to read without opening it; the editor grows out of it. */}
            <button
              ref={thumbRef}
              type='button'
              className='focus-visible:border-ring focus-visible:ring-ring/50 relative max-h-[28dvh] w-full cursor-pointer overflow-hidden rounded-md border outline-none focus-visible:ring-[3px] data-[off]:opacity-40'
              style={{ aspectRatio: previewAspect(shot.shot) }}
              data-off={state.includeShot ? undefined : ''}
              aria-label='Mark up the screenshot'
              onClick={() => dispatch({ kind: 'markup' })}
            >
              <img
                src={previewUrl}
                alt=''
                className='size-full object-cover object-top'
              />
            </button>
            <AttachmentRow
              title={
                state.marks.length ? 'Screenshot, marked up' : 'Screenshot'
              }
              caption='Sent only with your report.'
            >
              <RowActionButton
                type='button'
                label='Mark up'
                icon={<Pencil />}
                onClick={() => dispatch({ kind: 'markup' })}
              />
              <Switch
                aria-label='Include the screenshot'
                checked={state.includeShot}
                onCheckedChange={includeShot => set({ includeShot })}
              />
            </AttachmentRow>
          </div>
        ) : (
          <AttachmentRow
            media={
              <div className='bg-muted text-muted-foreground flex h-10 w-16 shrink-0 items-center justify-center rounded-md'>
                <Camera className='size-4' />
              </div>
            }
            title='No screenshot'
            caption={
              canCaptureScreen
                ? 'This page can’t be captured directly.'
                : 'This page can’t be captured.'
            }
          >
            {canCaptureScreen ? (
              <Button
                type='button'
                size='xs'
                variant='outline'
                onClick={onCaptureScreen}
              >
                Capture screen
              </Button>
            ) : null}
          </AttachmentRow>
        )}

        {state.type === 'bug' && consoleSummary ? (
          <AttachmentRow
            media={
              <div className='bg-muted text-muted-foreground flex h-10 w-16 shrink-0 items-center justify-center rounded-md'>
                <SquareTerminal className='size-4' />
              </div>
            }
            title='Console errors'
            caption={consoleSummary}
          >
            <Switch
              aria-label='Include console errors'
              checked={state.includeConsole}
              onCheckedChange={includeConsole => set({ includeConsole })}
            />
          </AttachmentRow>
        ) : null}
      </div>

      {askEmail ? (
        <Input
          type='email'
          aria-label='Email'
          autoComplete='email'
          maxLength={320}
          placeholder='Email, if you’d like a reply'
          value={state.email}
          disabled={locked}
          onChange={event => set({ email: event.target.value })}
        />
      ) : null}

      <div
        className='absolute -left-[9999px] size-px overflow-hidden'
        aria-hidden='true'
      >
        <label htmlFor={`${id}-website`}>Website</label>
        <input
          id={`${id}-website`}
          tabIndex={-1}
          autoComplete='off'
          value={state.website}
          onChange={event => set({ website: event.target.value })}
        />
      </div>

      {state.error ? (
        <p className='text-destructive -mt-1 text-sm' role='alert'>
          {state.error}
        </p>
      ) : null}

      <div className='flex justify-end gap-2'>
        <Button type='button' variant='ghost' onClick={onClose}>
          Cancel
        </Button>
        <Button
          type='submit'
          disabled={
            locked ||
            shot.status === 'capturing' ||
            state.message.trim().length === 0
          }
        >
          {locked ? <LoaderCircle className='animate-spin' /> : null}
          {locked ? 'Sending…' : state.error ? 'Try again' : 'Send'}
        </Button>
      </div>
    </form>
  )
}
