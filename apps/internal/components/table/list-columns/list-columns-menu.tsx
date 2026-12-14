'use client'

import type { CSSProperties } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Columns3, GripVertical } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { Checkbox } from '@placetostand/ui/checkbox'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@placetostand/ui/popover'

import type {
  ListColumn,
  ListViewKey,
  ResolvedListColumn,
} from '@/lib/list-columns/columns'
import { cn } from '@/lib/utils'

import { useListColumns, type ListColumnsState } from './use-list-columns'

/**
 * The filter bar's Columns button: tick a column to show it, drag the grip
 * to move it, Reset for the page's defaults. Changes show at once and are
 * saved to the person's account, for this list page only.
 */
export function ListColumnsMenu<Id extends string>({
  view,
  columns: definition,
  className,
}: {
  view: ListViewKey
  columns: readonly ListColumn<Id>[]
  className?: string
}) {
  const columns = useListColumns(view, definition)
  const pinned = columns.all.filter(column => column.pinned)
  const movable = columns.all.filter(column => !column.pinned)
  const hiddenCount = movable.filter(column => !column.visible).length

  return (
    <Popover>
      <PopoverTrigger asChild>
        {/* Icon only, so the filters keep their room in the bar. */}
        <RowActionButton
          type='button'
          variant='outline'
          size='icon'
          tooltip={false}
          data-slot='list-columns-button'
          className={cn('shrink-0', className)}
          icon={<Columns3 />}
          label={hiddenCount > 0 ? `Columns, ${hiddenCount} hidden` : 'Columns'}
        />
      </PopoverTrigger>
      <PopoverContent align='end' className='w-64 p-0' sideOffset={8}>
        <div className='max-h-[min(60vh,360px)] overflow-y-auto overscroll-contain p-1'>
          {pinned.map(column => (
            <ColumnRow key={column.id} column={column} columns={columns} />
          ))}
          <SortableColumns columns={columns} movable={movable} />
        </div>
        <div className='flex items-center justify-end border-t p-2'>
          <Button
            type='button'
            variant='ghost'
            size='xs'
            disabled={!columns.customized}
            onClick={columns.reset}
          >
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function SortableColumns<Id extends string>({
  columns,
  movable,
}: {
  columns: ListColumnsState<Id>
  movable: ResolvedListColumn<Id>[]
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )
  const ids = movable.map(column => column.id)
  const label = (id: unknown) =>
    movable.find(column => column.id === id)?.label ?? String(id)
  const position = (id: unknown) =>
    `position ${ids.indexOf(id as Id) + 1} of ${ids.length}`
  // Read aloud by name, not id ("Picked up Tags").
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${label(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${label(active.id)} is at ${position(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${label(active.id)} dropped at ${position(over.id)}.`
        : `${label(active.id)} put back.`,
    onDragCancel: ({ active }) => `${label(active.id)} put back.`,
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = ids.indexOf(active.id as Id)
    const to = ids.indexOf(over.id as Id)
    if (from === -1 || to === -1) return
    columns.reorder(arrayMove(ids, from, to))
  }

  return (
    <DndContext
      accessibility={{ announcements }}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {movable.map(column => (
          <SortableColumnRow
            key={column.id}
            column={column}
            columns={columns}
          />
        ))}
      </SortableContext>
    </DndContext>
  )
}

function SortableColumnRow<Id extends string>({
  column,
  columns,
}: {
  column: ResolvedListColumn<Id>
  columns: ListColumnsState<Id>
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.id })
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  }
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn('relative', isDragging && 'bg-popover z-10 shadow-md')}
    >
      <ColumnRow
        column={column}
        columns={columns}
        grip={
          <button
            type='button'
            aria-label={`Move ${column.label}`}
            className='text-muted-foreground hover:text-foreground flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm active:cursor-grabbing'
            {...attributes}
            {...listeners}
          >
            <GripVertical className='size-4' aria-hidden />
          </button>
        }
      />
    </div>
  )
}

function ColumnRow<Id extends string>({
  column,
  columns,
  grip,
}: {
  column: ResolvedListColumn<Id>
  columns: ListColumnsState<Id>
  grip?: React.ReactNode
}) {
  // The first column always shows (a phone row's title), and so does a
  // required one (a phone row's first line); a required one still moves.
  const fixed = column.pinned || column.required
  return (
    <div className='flex items-center gap-1 rounded-sm pr-2'>
      {/* The pinned column keeps the grip's room, so the boxes line up. */}
      {grip ?? <span aria-hidden className='size-6 shrink-0' />}
      <label
        className={cn(
          'flex min-w-0 flex-1 items-center gap-2 py-1.5 text-sm',
          fixed ? 'text-muted-foreground' : 'cursor-pointer'
        )}
      >
        <Checkbox
          checked={column.visible}
          disabled={fixed}
          onCheckedChange={checked =>
            columns.setVisible(column.id, Boolean(checked))
          }
        />
        <span className='truncate'>{column.label}</span>
      </label>
    </div>
  )
}
