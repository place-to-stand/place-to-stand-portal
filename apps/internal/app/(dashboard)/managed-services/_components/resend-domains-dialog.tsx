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

import { saveResendDomains } from '../actions/contracts'

/** A monitored project's Resend sending domains, by name (Resend has no link). */
export function ResendDomainsDialog({
  contractId,
  project,
  open,
  onOpenChange,
}: {
  contractId: string
  project: { projectId: string; name: string; resend: { name: string }[] }
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { toast } = useToast()
  const [rows, setRows] = useState<string[]>(
    project.resend.length ? project.resend.map(d => d.name) : ['']
  )
  const [pending, startTransition] = useTransition()

  const submit = () =>
    startTransition(async () => {
      const resend = rows.map(r => r.trim()).filter(Boolean)
      const result = await saveResendDomains({
        contractId,
        projectId: project.projectId,
        resend: resend.map(name => ({ name })),
      })
      if (result.error) {
        toast({
          title: 'Unable to save Resend domains',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: 'Resend domains saved' })
      onOpenChange(false)
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resend for {project.name}</DialogTitle>
          <DialogDescription>
            The domains it sends email from, as Resend → Domains lists them (for
            example <span className='font-mono'>mail.example.com</span>).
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
                aria-label='Resend domain'
                placeholder='mail.example.com'
                autoComplete='off'
                spellCheck={false}
                value={row}
                onChange={e =>
                  setRows(rs =>
                    rs.map((r, j) => (j === i ? e.target.value : r))
                  )
                }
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
            onClick={() => setRows(rs => [...rs, ''])}
            disabled={pending}
          >
            Add a domain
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
