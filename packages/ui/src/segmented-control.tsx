'use client'

import * as React from 'react'
import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'

import { cn } from './cn'
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip'

export type SegmentedOption<T extends string> = {
  value: T
  label: React.ReactNode
  disabled?: boolean
  /** Shown above the option on hover or focus: what choosing it does. */
  tooltip?: React.ReactNode
}

type SegmentedControlProps<T extends string> = {
  value: T
  onValueChange?: (value: T) => void
  options: readonly SegmentedOption<T>[]
  disabled?: boolean
  /** Names the choice for assistive tech when no visible label points at it. */
  'aria-label'?: string
  'aria-labelledby'?: string
  id?: string
  className?: string
}

/**
 * A one-of-a-few choice that is a form value (not a view): a radio group
 * drawn as the Tabs pill, its highlight sliding to the option picked. Each option is a radio (arrow keys move, Space
 * picks), so it binds to a form and applies on Save like any field. To flip
 * what a page or sheet *shows*, use Tabs instead.
 */
function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  disabled = false,
  className,
  ...props
}: SegmentedControlProps<T>) {
  const groupRef = React.useRef<HTMLDivElement>(null)
  const [highlight, setHighlight] = React.useState<{
    left: number
    width: number
    moved: boolean
  } | null>(null)

  // The chosen option's background is one element that slides and resizes
  // to the option picked, instead of jumping between options.
  React.useLayoutEffect(() => {
    const group = groupRef.current
    if (!group) return
    const measure = () => {
      const item = group.querySelector<HTMLElement>(
        '[data-slot=segmented-control-item][data-checked]'
      )
      setHighlight(current => {
        if (!item) return null
        const next = { left: item.offsetLeft, width: item.offsetWidth }
        if (current?.left === next.left && current.width === next.width) {
          return current
        }
        // The first placement appears where it is; later ones slide.
        return { ...next, moved: current !== null }
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(group)
    for (const item of group.children) observer.observe(item)
    return () => observer.disconnect()
  }, [value, options])

  return (
    <RadioGroup
      ref={groupRef}
      data-slot='segmented-control'
      data-highlight={highlight ? '' : undefined}
      value={value}
      onValueChange={next => onValueChange?.(next as T)}
      disabled={disabled}
      className={cn(
        'group/segmented bg-muted text-muted-foreground relative inline-flex h-9 w-fit max-w-full items-center rounded-lg p-[3px]',
        className
      )}
      {...props}
    >
      {highlight ? (
        <span
          aria-hidden='true'
          data-slot='segmented-control-highlight'
          data-moved={highlight.moved ? '' : undefined}
          className='bg-background dark:border-input dark:bg-input/30 pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-md border border-transparent shadow-sm data-moved:transition-[translate,width] data-moved:duration-200 data-moved:ease-out motion-reduce:transition-none'
          style={{
            width: highlight.width,
            translate: `${highlight.left}px 0`,
          }}
        />
      ) : null}
      {options.map(option => {
        const radio = (
          <Radio.Root
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            data-slot='segmented-control-item'
            className={cn(
              'text-foreground dark:text-muted-foreground relative inline-flex h-[calc(100%-1px)] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-transparent px-3 py-1 text-sm font-medium whitespace-nowrap transition-[color,box-shadow] outline-none select-none',
              'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
              'not-data-checked:hover:bg-muted/60 not-data-checked:hover:text-foreground',
              'data-checked:bg-background dark:data-checked:border-input dark:data-checked:bg-input/30 dark:data-checked:text-foreground data-checked:shadow-sm',
              // Once the sliding highlight is placed, it draws the background.
              'group-data-highlight/segmented:data-checked:border-transparent group-data-highlight/segmented:data-checked:bg-transparent group-data-highlight/segmented:data-checked:shadow-none dark:group-data-highlight/segmented:data-checked:border-transparent dark:group-data-highlight/segmented:data-checked:bg-transparent',
              'data-disabled:cursor-not-allowed data-disabled:opacity-50 data-disabled:not-data-checked:hover:bg-transparent',
              // The chosen option stays readable when the whole group is locked.
              'data-checked:data-disabled:opacity-80'
            )}
          >
            {option.label}
          </Radio.Root>
        )
        return option.tooltip ? (
          <Tooltip key={option.value} delayDuration={100}>
            <TooltipTrigger asChild>{radio}</TooltipTrigger>
            <TooltipContent side='top' className='max-w-64'>
              {option.tooltip}
            </TooltipContent>
          </Tooltip>
        ) : (
          radio
        )
      })}
    </RadioGroup>
  )
}

export { SegmentedControl }
