'use client'

import { useQueryClient } from '@tanstack/react-query'

import { ProjectSheet } from '@/app/(dashboard)/projects/project-sheet'

import { useCreatePrefill } from './use-create-prefill'
import { useSheetInit } from './use-sheet-init'
import type { SheetWrapperProps } from './types'

export function ProjectSheetWrapper({
  value,
  open,
  aux,
  onRequestClose,
}: SheetWrapperProps) {
  const queryClient = useQueryClient()
  const data = useSheetInit('project', value)
  // A company's Projects (its sheet's Client column) passes its id along.
  const initialCompanyId = useCreatePrefill(value, aux, [
    'projectCompanyId',
  ] as const).projectCompanyId

  if (!data) {
    return null
  }

  return (
    <ProjectSheet
      open={open}
      onOpenChange={next => {
        if (!next) {
          onRequestClose()
        }
      }}
      onComplete={() => {
        // No router.refresh(): every project sheet action revalidates, so
        // its response already re-renders this page. A second refresh racing
        // it made Next fall back to a full page load, which dropped the
        // archive toast and its Undo.
        // A company sheet underneath lists its projects.
        void queryClient.invalidateQueries({ queryKey: ['companyClientWork'] })
        onRequestClose()
      }}
      project={data.project}
      initialCompanyId={initialCompanyId}
      clients={data.clients}
      adminUsers={data.adminUsers}
      contractorDirectory={[]}
      projectContractors={{}}
    />
  )
}
