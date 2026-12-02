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
import { Input } from '@placetostand/ui/input'

import { ToolbarActionLabel } from '@/components/layout/toolbar-action'
import { DialogForm } from '@/components/ui/dialog-form'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { useToast } from '@/components/ui/use-toast'

import { createManagedContract } from '../actions/contracts'
import { ProjectChecklist } from './project-checklist'

type ProjectOption = { id: string; name: string }

export type ContractCandidates = {
  companies: { companyId: string; name: string; projects: ProjectOption[] }[]
  internalProjects: ProjectOption[]
}

/** The owner picker's value for our own (internal) projects. */
const INTERNAL = 'internal'

const projectCount = (n: number, kind = '') =>
  `${n} ${kind}${n === 1 ? 'project' : 'projects'}`

/**
 * Starts a contract: pick its owner (a client company, or Place To Stand for
 * our internal projects), its name and the projects to monitor. It's saved
 * as Setting up and opens on its Setup tab.
 */
export function NewContractDialog({
  candidates,
}: {
  candidates: ContractCandidates
}) {
  const { toast } = useToast()
  const router = useRouter()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [owner, setOwner] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [projectIds, setProjectIds] = useState<string[]>([])
  const [pending, startTransition] = useTransition()
  const internal = owner === INTERNAL
  const company = candidates.companies.find(c => c.companyId === owner)
  const projects = internal
    ? candidates.internalProjects
    : (company?.projects ?? [])

  const reset = (next: boolean) => {
    setOpen(next)
    if (next) {
      setOwner(null)
      setName('')
      setProjectIds([])
    }
  }

  const pickOwner = (next: string) => {
    setOwner(next)
    const picked = candidates.companies.find(c => c.companyId === next)
    setName(picked?.name ?? '')
    setProjectIds(
      next === INTERNAL ? [] : (picked?.projects.map(p => p.id) ?? [])
    )
  }

  const submit = () =>
    startTransition(async () => {
      if (!owner) return
      const result = await createManagedContract({
        companyId: internal ? null : owner,
        name,
        projectIds,
      })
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
              Pick who it’s for and the projects to monitor. Next you connect
              its services, set a schedule and review a first report.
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
              <p id={`${id}-owner`} className='text-sm font-medium'>
                For
              </p>
              <SearchableCombobox
                ariaLabelledBy={`${id}-owner`}
                groups={[
                  {
                    label: 'Place To Stand',
                    items: [
                      {
                        value: INTERNAL,
                        label: 'Internal projects',
                        description: projectCount(
                          candidates.internalProjects.length,
                          'internal '
                        ),
                      },
                    ],
                  },
                  {
                    label: 'Companies',
                    items: candidates.companies.map(c => ({
                      value: c.companyId,
                      label: c.name,
                      description: projectCount(c.projects.length),
                    })),
                  },
                ]}
                value={owner}
                onChange={pickOwner}
                placeholder='Pick a company or internal projects'
                searchPlaceholder='Search'
                emptyMessage='Nothing matches.'
                disabled={pending}
              />
            </div>
            {owner ? (
              <>
                <div className='space-y-2'>
                  <label htmlFor={`${id}-name`} className='text-sm font-medium'>
                    Name
                  </label>
                  <Input
                    id={`${id}-name`}
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder={internal ? 'e.g. Internal apps' : undefined}
                    maxLength={120}
                    disabled={pending}
                  />
                </div>
                <div className='space-y-2'>
                  <p className='text-sm font-medium'>Projects to monitor</p>
                  <ProjectChecklist
                    projects={projects}
                    value={projectIds}
                    onChange={setProjectIds}
                    disabled={pending}
                    empty={
                      internal
                        ? 'There are no internal projects yet.'
                        : undefined
                    }
                  />
                </div>
              </>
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
                disabled={
                  pending || !owner || !name.trim() || !projectIds.length
                }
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
