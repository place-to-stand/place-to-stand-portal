'use client'

import type { UseFormReturn } from 'react-hook-form'

import { formatCalendarDate } from '@placetostand/ui/dates'

import { DatePicker } from '@/components/ui/date-picker'
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  riskExpiryBounds,
  type FindingDecisionValues,
} from '@/lib/managed-services/finding-decision-form'
import { toCalendarDate } from '@/lib/dates/calendar-date'

/** Quick review dates, counted from today. */
const PRESETS = [
  { label: 'Week', days: 7 },
  { label: '30 days', days: 30 },
  { label: '60 days', days: 60 },
  { label: '90 days', days: 90 },
] as const

const daysFromToday = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return toCalendarDate(date)
}

/**
 * An accepted risk's review date. Left empty, it uses the contract's
 * default days; a picked date overrides it for this finding only.
 */
export function RiskExpiryField({
  form,
  defaultReviewDate,
  defaultDays,
  disabled,
}: {
  form: UseFormReturn<FindingDecisionValues>
  /** The contract default's date, `YYYY-MM-DD`; the calendar opens on it. */
  defaultReviewDate: string
  defaultDays: number
  disabled: boolean
}) {
  const { min, max } = riskExpiryBounds()
  return (
    <FormField
      control={form.control}
      name='riskExpiresOn'
      render={({ field }) => (
        <FormItem>
          <FormLabel optional>Review on</FormLabel>
          <FormControl>
            <DatePicker
              {...field}
              placeholder={`${formatCalendarDate(defaultReviewDate)} (default, ${defaultDays} days)`}
              openTo={defaultReviewDate}
              presets={PRESETS.map(p => ({
                label: p.label,
                value: daysFromToday(p.days),
              }))}
              clearLabel='review date'
              min={min}
              max={max}
              disabled={disabled}
            />
          </FormControl>
          <p className='text-muted-foreground text-xs'>
            Scans ignore it until then, then it needs review again.
          </p>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
