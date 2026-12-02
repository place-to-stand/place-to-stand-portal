'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'

import { ToolbarActionLabel } from '@/components/layout/toolbar-action'
import { DialogForm } from '@/components/ui/dialog-form'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { useToast } from '@/components/ui/use-toast'

import { createManagedContract } from '../actions/contracts'
import { ProjectChecklist } from './project-checklist'

type Candidate = {
  companyId: string
  name: string
  projects: { id: string; name: string }[]
}

/**
 * Starts a contract: pick the company and the projects to monitor. It's
 * saved as Setting up and opens on its Setup tab.
 */
export function NewContractDialog({ candidates }: { candidates: Candidate[] }) {
  const { toast } = useToast()
  const router = useRouter()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [projectIds, setProjectIds] = useState<string[]>([])
  const [pending, startTransition] = useTransition()
  const company = candidates.find(c => c.companyId === companyId)

  const reset = (next: boolean) => {
    setOpen(next)
    if (next) {
      setCompanyId(null)
      setProjectIds([])
    }
  }

  const submit = () =>
    startTransition(async () => {
      if (!companyId) return
      const result = await createManagedContract({ companyId, projectIds })
      if (result.error || !result.slug) {
        toast({
          title: 'Unable to start the contract',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: 'Contract started' })
      setOpen(false)
      router.push(`/managed-services/${result.slug}/setup`)
    })

  return (
    <>
      <Button
        size='sm'
        type='button'
        className='gap-2'
        aria-label='New contract'
        onClick={() => reset(true)}
      >
        <Plus className='h-4 w-4' />
        <ToolbarActionLabel label='New contract' />
      </Button>
      <Dialog open={open} onOpenChange={reset}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New contract</DialogTitle>
            <DialogDescription>
              Pick the company and the projects to monitor. Next you connect its
              services, set a schedule and review a first report.
            </DialogDescription>
          </DialogHeader>
          <DialogForm
            className='space-y-4'
            onSubmit={event => {
              event.preventDefault()
              submit()
            }}
          >
            <div className='space-y-2'>
              <p id={`${id}-company`} className='text-sm font-medium'>
                Company
              </p>
              <SearchableCombobox
                ariaLabelledBy={`${id}-company`}
                items={candidates.map(c => ({
                  value: c.companyId,
                  label: c.name,
                  description: `${c.projects.length} ${c.projects.length === 1 ? 'project' : 'projects'}`,
                }))}
                value={companyId}
                onChange={next => {
                  setCompanyId(next)
                  setProjectIds(
                    candidates
                      .find(c => c.companyId === next)
                      ?.projects.map(p => p.id) ?? []
                  )
                }}
                placeholder='Pick a company'
                searchPlaceholder='Search companies'
                emptyMessage='No company without a contract has projects.'
                disabled={pending}
              />
            </div>
            {company ? (
              <div className='space-y-2'>
                <p className='text-sm font-medium'>Projects to monitor</p>
                <ProjectChecklist
                  projects={company.projects}
                  value={projectIds}
                  onChange={setProjectIds}
                  disabled={pending}
                />
              </div>
            ) : null}
            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => setOpen(false)}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button
                type='submit'
                disabled={pending || !companyId || !projectIds.length}
              >
                {pending ? 'Starting…' : 'Start setup'}
              </Button>
            </DialogFooter>
          </DialogForm>
        </DialogContent>
      </Dialog>
    </>
  )
}
