'use client'

import { useState, useTransition } from 'react'

import { Button } from '@placetostand/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'

import { SheetLink } from '@/components/ui/sheet-link'
import { TruncationTooltip } from '@/components/ui/truncation-tooltip'
import { useToast } from '@/components/ui/use-toast'
import type { MsApp } from '@/lib/managed-services/types'

import { saveContractProjects } from '../actions/contracts'
import { PosthogProjectsDialog } from './posthog-projects-dialog'
import { ProjectChecklist } from './project-checklist'

/** A cell's names on one line, clipped to the column; all of them on hover when cut off. */
const list = (items: string[]) =>
  items.length ? (
    <TruncationTooltip content={items.join(', ')}>
      <span className='block truncate'>{items.join(', ')}</span>
    </TruncationTooltip>
  ) : (
    <span className='text-muted-foreground'>None</span>
  )

/**
 * The monitored projects and what each links: repos, Vercel and Supabase
 * projects come from the project itself (link them there); PostHog
 * projects are set here.
 */
export function SetupProjects({
  contractId,
  apps,
  projectOptions,
}: {
  contractId: string
  apps: MsApp[]
  projectOptions: { id: string; name: string }[]
}) {
  const { toast } = useToast()
  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [posthogFor, setPosthogFor] = useState<MsApp | null>(null)
  const [pending, startTransition] = useTransition()

  const save = () =>
    startTransition(async () => {
      const result = await saveContractProjects({
        contractId,
        projectIds: picked,
      })
      if (result.error) {
        toast({
          title: 'Unable to save projects',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: 'Projects saved' })
      setEditing(false)
    })

  return (
    <section className='space-y-2'>
      <div className='flex items-center justify-between gap-2'>
        <h2 className='text-sm font-medium'>Projects</h2>
        <Button
          size='sm'
          variant='outline'
          onClick={() => {
            setPicked(apps.map(a => a.projectId))
            setEditing(true)
          }}
        >
          Edit projects
        </Button>
      </div>
      <div className='overflow-hidden rounded-lg border'>
        <Table density='compact' layout='fixed' stack>
          <TableHeader>
            <TableRow className='bg-muted/40'>
              <TableHead className='w-[18%]'>Project</TableHead>
              <TableHead>Repos</TableHead>
              <TableHead className='w-[20%]'>Vercel</TableHead>
              <TableHead className='w-[14%]'>Supabase</TableHead>
              <TableHead className='w-[18%]'>PostHog</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {apps.length ? (
              apps.map(app => (
                <TableRow key={app.projectId}>
                  <TableCell className='font-medium'>
                    <SheetLink sheet={{ entity: 'project', id: app.projectId }}>
                      {app.name}
                    </SheetLink>
                  </TableCell>
                  <TableCell>{list(app.repos)}</TableCell>
                  <TableCell>{list(app.vercel.map(v => v.name))}</TableCell>
                  <TableCell>{list(app.supabase.map(s => s.name))}</TableCell>
                  <TableCell>
                    <TruncationTooltip
                      content={app.posthog.map(p => p.name).join(', ')}
                    >
                      <button
                        type='button'
                        className='truncate-link block max-w-full text-left hover:underline'
                        onClick={() => setPosthogFor(app)}
                      >
                        {app.posthog.length
                          ? app.posthog.map(p => p.name).join(', ')
                          : 'Add'}
                      </button>
                    </TruncationTooltip>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className='text-muted-foreground'>
                  No projects yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <p className='text-muted-foreground text-xs'>
        Repos, Vercel and Supabase projects come from each project’s links: add
        them on the project.
      </p>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Projects to monitor</DialogTitle>
            <DialogDescription>
              The projects this contract can monitor. A full report covers every
              one picked.
            </DialogDescription>
          </DialogHeader>
          <ProjectChecklist
            projects={projectOptions}
            value={picked}
            onChange={setPicked}
            disabled={pending}
          />
          <DialogFooter>
            <Button
              variant='outline'
              onClick={() => setEditing(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button onClick={save} disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {posthogFor ? (
        <PosthogProjectsDialog
          contractId={contractId}
          project={posthogFor}
          open
          onOpenChange={next => !next && setPosthogFor(null)}
        />
      ) : null}
    </section>
  )
}
