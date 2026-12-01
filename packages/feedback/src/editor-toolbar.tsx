import type { ReactNode, Ref } from 'react'
import {
  EyeOff,
  MoveUpRight,
  Pen,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { Kbd } from '@placetostand/ui/kbd'
import { RowActionButton } from '@placetostand/ui/row-action-button'

import type { Tool } from './annotate'

export const TOOLS: {
  tool: Tool
  label: string
  key: string
  icon: ReactNode
}[] = [
  { tool: 'pen', label: 'Draw', key: 'P', icon: <Pen /> },
  { tool: 'arrow', label: 'Arrow', key: 'A', icon: <MoveUpRight /> },
  { tool: 'box', label: 'Box', key: 'B', icon: <Square /> },
  { tool: 'text', label: 'Text', key: 'T', icon: <Type /> },
  { tool: 'blur', label: 'Hide something private', key: 'H', icon: <EyeOff /> },
]

const isMac = () =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

const Divider = () => (
  <span className='bg-border mx-1 h-5 w-px shrink-0' aria-hidden='true' />
)

export function EditorToolbar({
  ref,
  tool,
  hasSelection,
  canUndo,
  canRedo,
  onPick,
  onDelete,
  onUndo,
  onRedo,
  onDiscard,
  onSave,
}: {
  ref: Ref<HTMLDivElement>
  tool: Tool
  hasSelection: boolean
  canUndo: boolean
  canRedo: boolean
  onPick: (tool: Tool) => void
  onDelete: () => void
  onUndo: () => void
  onRedo: () => void
  onDiscard: () => void
  onSave: () => void
}) {
  const mod = isMac() ? '⌘' : 'Ctrl'
  return (
    <div
      ref={ref}
      role='toolbar'
      aria-label='Markup tools'
      className='bg-popover text-popover-foreground relative flex max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-xl border p-1 shadow-(--popover-shadow)'
    >
      {TOOLS.map(item => (
        <RowActionButton
          key={item.tool}
          type='button'
          size='icon'
          label={item.label}
          shortcut={<Kbd>{item.key}</Kbd>}
          icon={item.icon}
          aria-pressed={tool === item.tool}
          className='aria-pressed:bg-accent aria-pressed:text-accent-foreground'
          onClick={() => onPick(item.tool)}
        />
      ))}
      <Divider />
      <RowActionButton
        type='button'
        size='icon'
        label='Delete'
        shortcut={<Kbd>⌫</Kbd>}
        icon={<Trash2 />}
        disabled={!hasSelection}
        onClick={onDelete}
      />
      <RowActionButton
        type='button'
        size='icon'
        label='Undo'
        shortcut={<Kbd>{`${mod} Z`}</Kbd>}
        icon={<Undo2 />}
        disabled={!canUndo}
        onClick={onUndo}
      />
      <RowActionButton
        type='button'
        size='icon'
        label='Redo'
        shortcut={<Kbd>{`${mod} ⇧ Z`}</Kbd>}
        icon={<Redo2 />}
        disabled={!canRedo}
        onClick={onRedo}
      />
      <Divider />
      <Button type='button' variant='ghost' onClick={onDiscard}>
        Discard
      </Button>
      <Button type='button' onClick={onSave}>
        Save
      </Button>
    </div>
  )
}
