import * as React from 'react'
import { Slot as SlotPrimitive } from './slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from './cn'

const badgeVariants = cva(
  'inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide w-fit max-w-full min-w-0 whitespace-nowrap shrink-0 [&>svg]:size-3! [&>svg:not([class*=text-])]:text-current! gap-1 [&>svg]:pointer-events-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive transition-[color,box-shadow] overflow-hidden',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary text-primary-foreground [a&]:hover:bg-primary/90',
        secondary:
          'border-transparent bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90',
        destructive:
          'border-transparent bg-destructive text-white [a&]:hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60',
        outline:
          'text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? SlotPrimitive : 'span'
  const { children, ...rest } = props

  return (
    <Comp
      data-slot='badge'
      className={cn(badgeVariants({ variant }), className)}
      {...rest}
    >
      {asChild ? children : truncateText(children)}
    </Comp>
  )
}

/**
 * Wraps each run of text in a span that ends in "…" when the badge is
 * squeezed (a flex box's own text cannot), keeping icons whole. Text that
 * sits side by side stays in one span, so the gap falls only beside icons.
 */
function truncateText(children: React.ReactNode): React.ReactNode {
  const out: React.ReactNode[] = []
  let run: Array<string | number> = []
  const flush = () => {
    const text = run.join('')
    run = []
    // Whitespace between two elements: a flex box drops it, so drop it here
    // too rather than add an empty item and an extra gap.
    if (!text.trim()) return
    out.push(
      <span key={`text-${out.length}`} className='min-w-0 truncate'>
        {text}
      </span>
    )
  }
  // toArray keys each element and drops null and booleans.
  for (const child of React.Children.toArray(children)) {
    if (typeof child === 'string' || typeof child === 'number') {
      run.push(child)
    } else {
      flush()
      out.push(child)
    }
  }
  flush()
  return out
}

export { Badge, badgeVariants }
