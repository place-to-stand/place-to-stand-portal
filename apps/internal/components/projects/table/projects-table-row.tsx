import { User, Users } from 'lucide-react'

import {
  RecordRowAction,
  RecordRowActions,
} from '@/components/table/record-row-action'
import { RecordContextMenu } from '@/components/table/record-context-menu'
import { TableCell, TableRow } from '@placetostand/ui/table'
import { formatProjectDateRange } from '@/lib/projects/sheet/project-formatters'
import { cn } from '@/lib/utils'

import type { ProjectWithClient, ProjectsTableMode } from './types'
import type { LucideIcon } from 'lucide-react'
import { ARCHIVED_ROW_CLASS } from '@/lib/table/archived-row'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { ENTITY_ACCENTS, ENTITY_ICONS } from '@/lib/entity-accents'
import { MUTED_STATE_MARK_CLASS } from '@/lib/entity-state-icon'
import {
  ListColumnCells,
  type ListCells,
  type ListColumnsState,
} from '@/components/table/list-columns'
import type { ArchivedProjectColumnId } from './list-columns'
import {
  SelectRowCell,
  useSelectedRowProps,
} from '@/components/table/bulk-select'

type ProjectsTableRowProps = {
  project: ProjectWithClient
  columns: ListColumnsState<ArchivedProjectColumnId>
  mode: ProjectsTableMode
  isPending: boolean
  pendingReason: string
  pendingDeleteId: string | null
  pendingRestoreId: string | null
  onEdit: (project: ProjectWithClient) => void
  onRequestDelete: (project: ProjectWithClient) => void
  onRestore: (project: ProjectWithClient) => void
}

export function ProjectsTableRow({
  project,
  columns,
  mode,
  isPending,
  pendingReason,
  pendingDeleteId,
  pendingRestoreId,
  onEdit,
  onRequestDelete,
  onRestore,
}: ProjectsTableRowProps) {
  const isDeleting = isPending && pendingDeleteId === project.id
  const isRestoring = isPending && pendingRestoreId === project.id

  const deleteDisabled =
    isDeleting || isRestoring || Boolean(project.deleted_at)
  const deleteDisabledReason = deleteDisabled
    ? project.deleted_at
      ? 'Project already archived.'
      : pendingReason
    : null

  const restoreDisabled = isRestoring || isDeleting || !project.deleted_at
  const restoreDisabledReason = restoreDisabled ? pendingReason : null

  const showArchive = mode === 'active'
  const showRestore = mode === 'archive'

  const isArchived = Boolean(project.deleted_at)
  const selectedRowProps = useSelectedRowProps(project.id)

  return (
    <RecordContextMenu
      entity='project'
      id={project.id}
      onEdit={() => onEdit(project)}
      onArchive={showArchive ? () => onRequestDelete(project) : undefined}
      onRestore={showRestore ? () => onRestore(project) : undefined}
      archiveDisabledReason={
        showRestore ? restoreDisabledReason : deleteDisabledReason
      }
    >
      <TableRow
        {...getClickableRowProps(() => onEdit(project))}
        {...selectedRowProps}
        className={cn(CLICKABLE_ROW_CLASS, isArchived && ARCHIVED_ROW_CLASS)}
      >
        <SelectRowCell id={project.id} label={project.name} />
        <ListColumnCells columns={columns} cells={CELLS} row={project} />
        {showRestore ? (
          <TableCell className='text-right max-md:ml-auto'>
            <RecordRowActions>
              <RecordRowAction
                kind='restore'
                entity='project'
                onClick={() => onRestore(project)}
                disabled={restoreDisabled}
                disabledReason={restoreDisabledReason}
              />
            </RecordRowActions>
          </TableCell>
        ) : null}
      </TableRow>
    </RecordContextMenu>
  )
}

/** One cell per column, keyed by column id (`archivedProjectListColumns`). */
const CELLS: ListCells<ProjectWithClient, ArchivedProjectColumnId> = {
  name: project => (
    <TableCell>
      <div className='flex min-w-0 items-center gap-2'>
        <ENTITY_ICONS.project
          className={cn(ENTITY_ACCENTS.project.icon, 'h-4 w-4 shrink-0')}
        />
        <span className='truncate font-medium' title={project.name}>
          {project.name}
        </span>
      </div>
    </TableCell>
  ),
  owner: project => <OwnerCell project={project} />,
  timeline: project => (
    <TableCell label='Timeline' className='text-muted-foreground text-sm'>
      {formatProjectDateRange(project.starts_on, project.ends_on)}
    </TableCell>
  ),
}

function OwnerCell({ project }: { project: ProjectWithClient }) {
  const ownerDisplay = resolveProjectOwnerDisplay(project)
  return (
    <TableCell label='Owner'>
      <div className='flex min-w-0 items-center gap-2 text-sm'>
        <ownerDisplay.Icon
          className={cn(
            'text-muted-foreground h-4 w-4 shrink-0',
            MUTED_STATE_MARK_CLASS
          )}
        />
        <span className='truncate'>{ownerDisplay.label}</span>
      </div>
      {ownerDisplay.message ? (
        <p
          className={cn(
            'text-xs',
            ownerDisplay.messageTone === 'destructive'
              ? 'text-destructive'
              : 'text-muted-foreground'
          )}
        >
          {ownerDisplay.message}
        </p>
      ) : null}
    </TableCell>
  )
}

type OwnerDisplay = {
  Icon: LucideIcon
  label: string
  message?: string
  messageTone?: 'muted' | 'destructive'
}

function resolveProjectOwnerDisplay(project: ProjectWithClient): OwnerDisplay {
  if (project.type === 'PERSONAL') {
    const ownerFirstName = extractOwnerFirstName(project.owner)
    return ownerFirstName
      ? {
          Icon: User,
          label: `${ownerFirstName}'s personal project`,
        }
      : {
          Icon: User,
          label: 'Personal project (owner missing)',
          message: undefined,
          messageTone: undefined,
        }
  }

  if (project.type === 'INTERNAL') {
    return { Icon: Users, label: 'Internal project' }
  }

  const client = project.client

  if (client) {
    return {
      Icon: ENTITY_ICONS.client,
      label: client.name,
      message: client.deleted_at ? 'Client archived' : undefined,
      messageTone: client.deleted_at ? 'destructive' : undefined,
    }
  }

  return {
    Icon: ENTITY_ICONS.client,
    label: 'Client missing',
    message: 'Reassign this project to a client.',
    messageTone: 'destructive',
  }
}

function extractOwnerFirstName(
  owner: ProjectWithClient['owner']
): string | null {
  if (!owner) {
    return null
  }

  const fullName = owner.fullName?.trim()
  if (fullName) {
    const firstName = fullName.split(/\s+/)[0]
    if (firstName) {
      return firstName
    }
  }

  const email = owner.email?.trim()
  if (email) {
    const [localPart] = email.split('@')
    if (localPart) {
      const sanitized = localPart.split(/[._-]+/)[0] ?? localPart
      if (sanitized) {
        return sanitized.charAt(0).toUpperCase() + sanitized.slice(1)
      }
    }
  }

  return null
}
