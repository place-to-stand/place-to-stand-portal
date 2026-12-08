'use client'

import { useForm, useWatch, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { Button } from '@placetostand/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'
import { SegmentedControl } from '@placetostand/ui/segmented-control'

import { DialogForm } from '@/components/ui/dialog-form'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  MS_DECISION_STATUS_VALUES,
  MS_FINDING_STATUS_LABELS,
  msRiskReviewBy,
} from '@/lib/managed-services/constants'
import {
  findingDecisionSchema,
  type FindingDecisionValues,
} from '@/lib/managed-services/finding-decision-form'

import { StatusHelp } from './finding-decision-fields'
import { DecisionNoteFields } from './finding-decision-note-fields'
import { RiskExpiryField } from './risk-expiry-field'

const EMPTY_DECISION: FindingDecisionValues = {
  status: 'FIXED_IN_PRODUCTION',
  prUrl: '',
  note: '',
  riskExpiresOn: '',
  saveAsMemory: false,
}

/**
 * One decision for the selected findings: the finding sheet's Decision
 * fields (status, review date, PR, note, save as memory), checked by the
 * same rules. Save hands the values back; the bulk bar saves them.
 */
export function DecideFindingsDialog({
  open,
  onOpenChange,
  count,
  acceptedRiskDays,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** "3 findings", for the title and Save. */
  count: string
  acceptedRiskDays: number
  onSave: (values: FindingDecisionValues) => void
}) {
  const form = useForm<FindingDecisionValues>({
    resolver: zodResolver(
      findingDecisionSchema
    ) as Resolver<FindingDecisionValues>,
    defaultValues: EMPTY_DECISION,
  })
  const status = useWatch({ control: form.control, name: 'status' })
  const defaultReviewDate = msRiskReviewBy(
    new Date().toISOString(),
    acceptedRiskDays
  )
    .toISOString()
    .slice(0, 10)

  const changeOpen = (next: boolean) => {
    if (next) form.reset(EMPTY_DECISION)
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Decide {count}</DialogTitle>
          <DialogDescription>
            Each one gets this status, PR and note, replacing what it has.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <DialogForm
            className='flex flex-col gap-4'
            onSubmit={event =>
              void form.handleSubmit(values => {
                onSave(values)
                onOpenChange(false)
              })(event)
            }
          >
            <FormField
              control={form.control}
              name='status'
              render={({ field }) => (
                <FormItem>
                  <div className='flex items-center gap-1.5'>
                    <FormLabel>Status</FormLabel>
                    <StatusHelp riskDays={acceptedRiskDays} />
                  </div>
                  <FormControl>
                    <SegmentedControl
                      value={field.value}
                      onValueChange={field.onChange}
                      options={MS_DECISION_STATUS_VALUES.map(value => ({
                        value,
                        label: MS_FINDING_STATUS_LABELS[value],
                      }))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {status === 'ACCEPTED_RISK' ? (
              <RiskExpiryField
                form={form}
                defaultReviewDate={defaultReviewDate}
                defaultDays={acceptedRiskDays}
                disabled={false}
              />
            ) : null}
            <DecisionNoteFields form={form} disabled={false} />
            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type='submit'>Save decision</Button>
            </DialogFooter>
          </DialogForm>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
