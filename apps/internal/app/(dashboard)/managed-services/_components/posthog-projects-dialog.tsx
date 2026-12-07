'use client'

import { useState, useTransition } from 'react'
import { X } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'
import { Input } from '@placetostand/ui/input'
import { RowActionButton } from '@placetostand/ui/row-action-button'

import { DialogForm } from '@/components/ui/dialog-form'
import { useToast } from '@/components/ui/use-toast'

import { savePosthogProjects } from '../actions/contracts'

type Row = { id: string; name: string }

/** A monitored project's PostHog projects, by id (PostHog has no link yet). */
export function PosthogProjectsDialog({
  contractId,
  project,
  open,
  onOpenChange,
}: {
  contractId: string
  project: { projectId: string; name: string; posthog: Row[] }
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { toast } = useToast()
  const [rows, setRows] = useState<Row[]>(
    project.posthog.length ? project.posthog : [{ id: '', name: '' }]
  )
  const [pending, startTransition] = useTransition()
  const set = (i: number, patch: Partial<Row>) =>
    setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  const submit = () =>
    startTransition(async () => {
      const posthog = rows.filter(r => r.id.trim() || r.name.trim())
      const result = await savePosthogProjects({
        contractId,
        projectId: project.projectId,
        posthog,
      })
      if (result.error) {
        toast({
          title: 'Unable to save PostHog projects',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: 'PostHog projects saved' })
      onOpenChange(false)
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>PostHog for {project.name}</DialogTitle>
          <DialogDescription>
            The project id is the number in its PostHog URL
            (us.posthog.com/project/<span className='font-mono'>12345</span>).
          </DialogDescription>
        </DialogHeader>
        <DialogForm
          className='space-y-3'
          onSubmit={event => {
            event.preventDefault()
            submit()
          }}
        >
          {rows.map((row, i) => (
            <div key={i} className='flex gap-2'>
              <Input
                aria-label='PostHog project id'
                placeholder='Project id'
                inputMode='numeric'
                className='w-32'
                value={row.id}
                onChange={e => set(i, { id: e.target.value })}
                disabled={pending}
              />
              <Input
                aria-label='PostHog project name'
                placeholder='Name'
                value={row.name}
                onChange={e => set(i, { name: e.target.value })}
                disabled={pending}
              />
              <RowActionButton
                type='button'
                label='Remove'
                icon={<X />}
                onClick={() => setRows(rs => rs.filter((_, j) => j !== i))}
                disabled={pending}
              />
            </div>
          ))}
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => setRows(rs => [...rs, { id: '', name: '' }])}
            disabled={pending}
          >
            Add a PostHog project
          </Button>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type='submit' disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogForm>
      </DialogContent>
    </Dialog>
  )
}
