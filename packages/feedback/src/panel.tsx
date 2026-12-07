import { useId, useState, type Ref } from 'react'
import { LoaderCircle, SquareTerminal, X } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { Input } from '@placetostand/ui/input'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import { SegmentedControl } from '@placetostand/ui/segmented-control'
import { Switch } from '@placetostand/ui/switch'
import { Textarea } from '@placetostand/ui/textarea'

import { imageFiles } from './image-input'
import { PANEL_SHELL } from './panel-shell'
import type { PanelDrag } from './use-panel-drag'
import { ShotList } from './shot-list'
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
  pen,
  canCaptureScreen,
  consoleSummary,
  recipient,
  hidden,
  inert,
  thumbRef,
  formRef,
  onAddShot,
  onAddImages,
  onCaptureScreen,
  onSend,
  onClose,
  onCancel,
  drag,
}: {
  state: WidgetState
  dispatch: (action: WidgetAction) => void
  side: 'left' | 'right'
  /** False when the site already said who is sending. */
  askEmail: boolean
  /** The markup pen, for the thumbnails. */
  pen: string
  canCaptureScreen: boolean
  /** "2 errors, 1 failed request", or null when there is nothing to send. */
  consoleSummary: string | null
  /** Who gets the report, named in the title. */
  recipient?: string
  /** Kept in place, out of sight, while the screenshot is marked up. */
  hidden: boolean
  /** Out of reach while the editor is over it, even as it shows through. */
  inert?: boolean
  /** Each picture's thumbnail, which the editor grows out of. */
  thumbRef: (key: number, element: HTMLButtonElement | null) => void
  /** Measured as a report goes, so the thank-you can shrink from its height. */
  formRef: Ref<HTMLFormElement>
  /** Put the panel away to take another screenshot. */
  onAddShot: () => void
  /** Images pasted or dropped into the panel. */
  onAddImages: (files: File[]) => void
  onCaptureScreen: () => void
  onSend: () => void
  /** Put away, keeping the draft. */
  onClose: () => void
  /** Throw the draft away. */
  onCancel: () => void
  /** Moving the panel by its header. */
  drag: PanelDrag
}) {
  const id = useId()
  const set = (patch: Extract<WidgetAction, { kind: 'edit' }>['patch']) =>
    dispatch({ kind: 'edit', patch })
  const locked = state.sending
  const [dropping, setDropping] = useState(false)

  return (
    <form
      ref={formRef}
      className={`${PANEL_SHELL} animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 data-dropping:ring-ring/50 transition-none duration-200 data-dropping:ring-[3px] data-hidden:invisible`}
      data-side={side}
      data-panel=''
      style={drag.style}
      data-hidden={hidden ? '' : undefined}
      inert={hidden || inert}
      aria-labelledby={`${id}-title`}
      data-dropping={dropping ? '' : undefined}
      onDragOver={event => {
        if (locked || !event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setDropping(true)
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDropping(false)
        }
      }}
      onDrop={event => {
        setDropping(false)
        const files = imageFiles(event.dataTransfer.files)
        if (locked || !files.length) return
        event.preventDefault()
        onAddImages(files)
      }}
      onSubmit={event => {
        event.preventDefault()
        onSend()
      }}
    >
      <div
        className='-my-1 flex cursor-grab items-center justify-between gap-2 select-none active:cursor-grabbing max-sm:cursor-auto'
        onPointerDown={drag.onPointerDown}
      >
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
        className='max-h-80 min-h-[min(9rem,18dvh)] resize-none'
        placeholder={PLACEHOLDERS[state.type]}
        value={state.message}
        disabled={locked}
        onChange={event => set({ message: event.target.value })}
        onPaste={event => {
          const files = imageFiles(event.clipboardData.files)
          if (!files.length) return
          event.preventDefault()
          onAddImages(files)
        }}
        onKeyDown={event => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            onSend()
          }
        }}
      />

      <div className='flex flex-col gap-3'>
        <ShotList
          shots={state.shots}
          pen={pen}
          capturing={state.capture !== null}
          captureFailed={state.captureFailed}
          canCaptureScreen={canCaptureScreen}
          disabled={locked}
          thumbRef={thumbRef}
          onMarkup={key => dispatch({ kind: 'markup', key })}
          onRemove={key => dispatch({ kind: 'removeShot', key })}
          onAdd={onAddShot}
          onCaptureScreen={onCaptureScreen}
        />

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
        <Button type='button' variant='ghost' onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type='submit'
          disabled={
            locked ||
            state.capture !== null ||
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
