'use client'

import { useState } from 'react'
import { Gavel } from 'lucide-react'

import { Button } from '@placetostand/ui/button'

import { bulkDecideFindings } from '@/app/(dashboard)/managed-services/actions/bulk-decide-findings'
import {
  BulkActionBar,
  type BulkBarSelection,
  type RunBulkAction,
} from '@/components/table/bulk-select'
import { countLabel } from '@/lib/bulk/archive-entities'
import { emitFindingDecided } from '@/lib/managed-services/finding-decided'
import type { FindingDecisionValues } from '@/lib/managed-services/finding-decision-form'

import { DecideFindingsDialog } from './decide-findings-dialog'
import { MakeTasksButton } from './findings-make-tasks'

/**
 * The bulk bar for selected findings. Decide opens one decision for all of
 * them, saved on its own click through the finding sheet's save, in one
 * transaction; each decided finding is announced (`emitFindingDecided`),
 * so an open run report marks its rows in place. Make tasks turns each
 * into its own task through the sheet's Turn into task.
 */
export function FindingsBulkBar({
  selection,
  contractId,
  acceptedRiskDays,
  nameOf,
  inline = false,
  onDone,
}: {
  selection: BulkBarSelection
  /** The findings' contract: whose projects Make tasks' assignees can work. */
  contractId: string
  acceptedRiskDays: number
  /** "#14 Missing auth check", for naming skipped findings in the toast. */
  nameOf: (id: string) => string | undefined
  /** Inside a sheet (the run report): see `BulkActionBar`'s `inline`. */
  inline?: boolean
  /** After a save lands (defaults to a router refresh). */
  onDone?: () => void
}) {
  return (
    <BulkActionBar
      selection={selection}
      entity='finding'
      mode='actions'
      inline={inline}
      onDone={onDone}
      nameOf={nameOf}
      controls={(run, pending) => (
        <>
          <DecideButton
            run={run}
            pending={pending}
            count={countLabel('finding', selection.count)}
            acceptedRiskDays={acceptedRiskDays}
          />
          <MakeTasksButton
            run={run}
            pending={pending}
            count={countLabel('finding', selection.count)}
            contractId={contractId}
            ids={[...selection.ids]}
          />
        </>
      )}
    />
  )
}

function DecideButton({
  run,
  pending,
  count,
  acceptedRiskDays,
}: {
  run: RunBulkAction
  pending: boolean
  count: string
  acceptedRiskDays: number
}) {
  const [open, setOpen] = useState(false)
  // Only this button says it's busy, not every control on the bar.
  const [started, setStarted] = useState(false)
  if (started && !pending) setStarted(false)
  const save = (decision: FindingDecisionValues) => {
    setStarted(true)
    run(
      { verb: 'decide', past: 'decided' },
      'decide',
      selection => bulkDecideFindings({ selection, decision }),
      // Each call decides its chunk of ids all or none, in order, so the
      // first `done` ids are the decided ones.
      ids => result => {
        for (const id of ids.slice(0, result.done)) {
          emitFindingDecided({ id, status: decision.status })
        }
      }
    )
  }
  return (
    <>
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        <Gavel />
        {started ? 'Deciding…' : 'Decide'}
      </Button>
      <DecideFindingsDialog
        open={open}
        onOpenChange={setOpen}
        count={count}
        acceptedRiskDays={acceptedRiskDays}
        onSave={save}
      />
    </>
  )
}
