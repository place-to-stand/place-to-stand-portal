import { useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'

import { drawMarks, labelSize, type Mark, type Tool } from './annotate'
import type { Shot } from './compose'
import { fade, zoomIn, zoomOut } from './editor-motion'
import { EditorToolbar, TOOLS } from './editor-toolbar'
import { drawSelection } from './editor-selection'
import { EditorDiscardDialog, EditorLeaveDialog } from './editor-leave-dialog'
import { EditorTextField } from './editor-text'
import type { Measure } from './marks'
import { useMarkHistory } from './use-mark-history'
import { useMarkupPointer, type TextAt } from './use-markup-pointer'

/**
 * Full-screen markup over the screenshot, grown out of the panel's
 * thumbnail. Draw, point, box, type or hide; click a mark to move it, or
 * drag its handles to resize it. Save hands back the marks; the original
 * screenshot is kept, so marks stay editable until the report is sent.
 */
export function Editor({
  shot,
  marks: initialMarks,
  pen,
  origin,
  onClosing,
  onDone,
  onCancel,
}: {
  shot: Shot
  marks: Mark[]
  pen: string
  /** Where the screenshot's thumbnail sits, to grow from and shrink into. */
  origin: () => DOMRect | null
  /** The screenshot starts shrinking back: show what it shrinks into. */
  onClosing: () => void
  onDone: (marks: Mark[]) => void
  onCancel: () => void
}) {
  const { canvas: image, unit } = shot
  const rootRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const closing = useRef(false)
  const [tool, setTool] = useState<Tool>('pen')
  const history = useMarkHistory(initialMarks)
  const { marks, commit } = history
  const [selected, setSelected] = useState<number | null>(null)
  const [textAt, setTextAt] = useState<TextAt | null>(null)
  const [text, setText] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [leaving, setLeaving] = useState(false)
  /** Measures the text field, so it grows the way the label will. */
  const [textContext] = useState(() =>
    document.createElement('canvas').getContext('2d')
  )

  /** Image pixels per screen pixel. */
  const scale = () => {
    const width = canvasRef.current?.getBoundingClientRect().width
    return width ? image.width / width : 1
  }
  const measure: Measure = mark => {
    const context = canvasRef.current?.getContext('2d')
    const size = context
      ? labelSize(context, mark.text, unit)
      : { width: 0, height: 0 }
    return { x: mark.x, y: mark.y, w: size.width, h: size.height }
  }

  /** The marks with any text still being typed. */
  const withText = (): Mark[] =>
    textAt && text.trim()
      ? [
          ...marks,
          { kind: 'text', x: textAt.x, y: textAt.y, text: text.trim() },
        ]
      : marks
  const dirty = JSON.stringify(withText()) !== JSON.stringify(initialMarks)

  const remove = () => {
    if (selected === null) return
    commit(marks.filter((_, index) => index !== selected))
    setSelected(null)
  }

  const commitText = () => {
    if (textAt && text.trim()) {
      commit([
        ...marks,
        { kind: 'text', x: textAt.x, y: textAt.y, text: text.trim() },
      ])
    }
    setTextAt(null)
    setText('')
  }

  const close = (save: boolean) => {
    if (closing.current) return
    closing.current = true
    const result = withText()
    const from = origin()
    setSelected(null)
    onClosing()
    void fade(toolbarRef.current, false, { duration: 120 })
    void fade(backdropRef.current, false, { duration: 220 })
    const shrink = stageRef.current
      ? zoomOut(stageRef.current, from)
      : Promise.resolve()
    void shrink.then(() => (save ? onDone(result) : onCancel()))
  }
  /** Leaves without saving; asks first when something changed. */
  const discard = () => {
    if (dirty) setConfirming(true)
    else close(false)
  }

  const pick = (next: Tool) => {
    commitText()
    setSelected(null)
    setTool(next)
  }

  const { draft, cursor, busy, handlers } = useMarkupPointer({
    image,
    unit,
    tool,
    history,
    selected,
    setSelected,
    textAt,
    placeText: at => {
      commitText()
      setTextAt(at)
    },
    scale,
    measure,
  })

  const undo = () => !busy() && history.undo() && setSelected(null)
  const redo = () => !busy() && history.redo() && setSelected(null)

  // Drawn before the browser paints, so the editor never shows a blank
  // canvas and its opening zoom starts with the picture already drawn.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    drawMarks(context, image, image, draft ? [...marks, draft] : marks, {
      unit,
      pen,
    })
    const mark = selected === null ? null : marks[selected]
    if (draft?.kind === 'blur') {
      drawSelection(context, draft, { pen, unit, scale: scale(), measure })
    } else if (mark) {
      drawSelection(context, mark, { pen, unit, scale: scale(), measure })
    }
  })

  useLayoutEffect(() => {
    rootRef.current?.focus()
    const from = origin()
    if (stageRef.current) zoomIn(stageRef.current, from)
    void fade(backdropRef.current, true)
    void fade(toolbarRef.current, true, { delay: 120 })
    // Runs once, as the editor opens.
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- open animation only
  }, [])

  // Keys are read here, not on the window: the site never sees them.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // The confirm dialog's keys reach here through React, not the page.
    if (
      confirming ||
      leaving ||
      !rootRef.current?.contains(event.target as Node)
    )
      return
    if (event.target instanceof HTMLInputElement) return
    const key = event.key.toLowerCase()
    if (event.key === 'Escape') {
      event.preventDefault()
      if (selected !== null) setSelected(null)
      else discard()
    } else if (
      event.key === 'Enter' &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      event.preventDefault()
      close(true)
    } else if (
      (event.key === 'Backspace' || event.key === 'Delete') &&
      selected !== null
    ) {
      event.preventDefault()
      remove()
    } else if ((event.metaKey || event.ctrlKey) && key === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    } else if (!event.metaKey && !event.ctrlKey && !event.altKey) {
      const match = TOOLS.find(item => item.key.toLowerCase() === key)
      if (match) {
        event.preventDefault()
        pick(match.tool)
      }
    }
  }

  return (
    // oxlint-disable-next-line jsx-a11y-js/no-noninteractive-element-interactions -- the markup's own shortcuts, read here so the site never sees them
    <div
      ref={rootRef}
      className='fixed inset-0 flex flex-col items-center gap-4 p-4 outline-none'
      role='dialog'
      aria-modal='true'
      aria-label='Mark up the screenshot'
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerDown={event => {
        // A click around the screenshot closes it when nothing changed, and
        // asks to save or discard when something did.
        if (!(event.target as HTMLElement).hasAttribute('data-backdrop')) return
        if (closing.current) return
        if (dirty) setLeaving(true)
        else close(false)
      }}
    >
      <div
        ref={backdropRef}
        data-backdrop=''
        className='absolute inset-0 bg-black/95'
      />
      <EditorToolbar
        ref={toolbarRef}
        tool={tool}
        hasSelection={selected !== null}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onPick={pick}
        onDelete={remove}
        onUndo={undo}
        onRedo={redo}
        onDiscard={discard}
        onSave={() => close(true)}
      />

      <div
        data-backdrop=''
        className='relative flex min-h-0 w-full flex-1 items-center justify-center'
      >
        <div
          ref={stageRef}
          className='relative'
          style={{ transformOrigin: '0 0' }}
        >
          <canvas
            ref={canvasRef}
            width={image.width}
            height={image.height}
            className='block rounded-md shadow-2xl ring-1 ring-white/10'
            style={{
              maxWidth: 'calc(100vw - 32px)',
              maxHeight: 'calc(100dvh - 104px)',
              cursor: cursor ?? (tool === 'text' ? 'text' : 'crosshair'),
              touchAction: 'none',
            }}
            {...handlers}
          />
          {textAt ? (
            <EditorTextField
              left={textAt.left}
              top={textAt.top}
              size={unit * textAt.ratio}
              pen={pen}
              widthFor={value =>
                textContext
                  ? labelSize(textContext, value, unit).width * textAt.ratio
                  : 0
              }
              value={text}
              onChange={setText}
              onCommit={refocus => {
                commitText()
                if (refocus) rootRef.current?.focus()
              }}
              onDrop={() => {
                setTextAt(null)
                setText('')
                rootRef.current?.focus()
              }}
            />
          ) : null}
        </div>
        {marks.length === 0 && !draft && !textAt ? (
          <p className='pointer-events-none absolute bottom-2 rounded-full bg-black/70 px-3 py-1 text-sm text-white'>
            Draw on the screenshot to point things out.
          </p>
        ) : null}
      </div>

      <EditorLeaveDialog
        open={leaving}
        onKeep={() => {
          setLeaving(false)
          rootRef.current?.focus()
        }}
        onDiscard={() => {
          setLeaving(false)
          close(false)
        }}
        onSave={() => {
          setLeaving(false)
          close(true)
        }}
      />
      <EditorDiscardDialog
        open={confirming}
        onKeep={() => {
          setConfirming(false)
          rootRef.current?.focus()
        }}
        onDiscard={() => {
          setConfirming(false)
          close(false)
        }}
      />
    </div>
  )
}
