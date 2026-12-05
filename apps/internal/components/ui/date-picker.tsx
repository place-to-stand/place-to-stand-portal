'use client'

import * as React from 'react'
import { CalendarIcon } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { Calendar } from '@placetostand/ui/calendar'
import { formatCalendarDate } from '@placetostand/ui/dates'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@placetostand/ui/popover'
import {
  FIELD_CLEAR_LABEL_SPACE,
  FieldClearButton,
} from '@/components/ui/field-clear-button'
import { fieldTriggerClasses } from '@/components/ui/field-trigger'
import {
  parseCalendarDate,
  toCalendarDate,
  WEEK_STARTS_ON,
} from '@/lib/dates/calendar-date'
import { cn } from '@/lib/utils'

type TriggerProps = Omit<
  React.ComponentProps<'button'>,
  'value' | 'onChange' | 'defaultValue' | 'children' | 'type'
>

export type DatePickerProps = TriggerProps & {
  /** `YYYY-MM-DD`; empty/null shows the placeholder. */
  value: string | null | undefined
  /** Fires with `YYYY-MM-DD`, or `''` when cleared. */
  onChange: (value: string) => void
  placeholder?: string
  /** Shows a clear (×) button while a date is set. Default true. */
  clearable?: boolean
  /** What the × clears, for its tooltip: "due date" → "Clear due date". */
  clearLabel?: string
  /**
   * Quick picks shown in the footer in place of Today, e.g.
   * `{ label: '30 days', value: '2027-01-03' }`. Ones outside min/max are
   * disabled.
   */
  presets?: ReadonlyArray<{ label: string; value: string }>
  /** `YYYY-MM-DD` month the calendar opens on while no date is picked. */
  openTo?: string
  /** Inclusive `YYYY-MM-DD` bounds; days outside are disabled. */
  min?: string
  max?: string
  /** Wrapper classes (width, grid placement). */
  className?: string
  triggerClassName?: string
}

/**
 * Single calendar-date field: the combobox-style trigger opening a calendar
 * popover. Values are `YYYY-MM-DD` strings, the shape `<input type='date'>`
 * uses, so react-hook-form fields need no conversion. `id`/`aria-*` props
 * land on the trigger, so `FormControl` and `<label for>` work.
 */
export const DatePicker = React.forwardRef<HTMLButtonElement, DatePickerProps>(
  function DatePicker(
    {
      value,
      onChange,
      placeholder = 'Pick a date',
      clearable = true,
      clearLabel = 'date',
      openTo,
      presets,
      min,
      max,
      disabled,
      className,
      triggerClassName,
      onBlur,
      ...triggerProps
    },
    ref
  ) {
    const [open, setOpen] = React.useState(false)
    const selected = parseCalendarDate(value)
    const label = selected ? formatCalendarDate(value) : null
    const minDate = parseCalendarDate(min)
    const maxDate = parseCalendarDate(max)
    const disabledDays = [
      ...(minDate ? [{ before: minDate }] : []),
      ...(maxDate ? [{ after: maxDate }] : []),
    ]
    const showClear = clearable && Boolean(selected) && !disabled
    const today = toCalendarDate(new Date())
    const allowed = (date: string) =>
      (!min || date >= min) && (!max || date <= max)
    const pick = (next: string) => {
      onChange(next)
      setOpen(false)
    }

    return (
      <div className={cn('relative w-full min-w-0', className)}>
        <Popover
          open={open}
          onOpenChange={next => {
            if (disabled) return
            setOpen(next)
          }}
        >
          <PopoverTrigger asChild>
            <Button
              ref={ref}
              type='button'
              variant='outline'
              aria-haspopup='dialog'
              aria-expanded={open}
              disabled={disabled}
              data-placeholder={selected ? undefined : true}
              onBlur={onBlur}
              {...triggerProps}
              className={cn(fieldTriggerClasses, triggerClassName)}
            >
              <span
                className={cn(
                  'min-w-0 flex-1 truncate text-left',
                  selected ? 'font-medium' : 'text-muted-foreground',
                  showClear && FIELD_CLEAR_LABEL_SPACE
                )}
              >
                {label ?? placeholder}
              </span>
              <CalendarIcon className='size-4 shrink-0 opacity-50' />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className='w-auto p-0'
            sideOffset={8}
            initialFocus={focusCalendarDay}
          >
            <Calendar
              mode='single'
              selected={selected}
              defaultMonth={
                selected ?? parseCalendarDate(openTo) ?? maxDate ?? minDate
              }
              weekStartsOn={WEEK_STARTS_ON}
              // The presets row widens the popover; the calendar fills it.
              classNames={presets ? { root: 'w-full' } : undefined}
              disabled={disabledDays}
              onSelect={date => pick(date ? toCalendarDate(date) : '')}
            />
            {/* Today (or the presets), and Clear for optional dates
                (required ones can't be emptied). */}
            <div className='flex items-center justify-between gap-2 border-t p-2'>
              {presets ? (
                <div className='flex flex-wrap gap-1'>
                  {presets.map(p => (
                    <Button
                      key={p.label}
                      type='button'
                      variant='ghost'
                      size='xs'
                      disabled={!allowed(p.value)}
                      onClick={() => pick(p.value)}
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>
              ) : (
                <Button
                  type='button'
                  variant='ghost'
                  size='xs'
                  disabled={!allowed(today)}
                  onClick={() => pick(today)}
                >
                  Today
                </Button>
              )}
              {clearable ? (
                <Button
                  type='button'
                  variant='ghost'
                  size='xs'
                  disabled={!selected}
                  onClick={() => pick('')}
                >
                  Clear
                </Button>
              ) : null}
            </div>
          </PopoverContent>
        </Popover>
        {showClear ? (
          <FieldClearButton label={clearLabel} onClear={() => onChange('')} />
        ) : null}
      </div>
    )
  }
)

/**
 * Opening a calendar popover puts focus on its roving-tabindex day (the
 * selected day, else today) so arrow keys move through days immediately.
 * Shared by `DatePicker` and `DateRangePicker`.
 */
export function focusCalendarDay(): HTMLElement | boolean {
  const day = document.querySelector<HTMLElement>(
    '[data-slot=popover-content] [data-slot=calendar] td button[tabindex="0"]'
  )
  return day ?? true
}
