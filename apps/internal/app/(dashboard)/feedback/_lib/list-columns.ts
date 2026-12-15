import { listColumnsFor, type ListViewKey } from '@/lib/list-columns/columns'

export type FeedbackColumnId =
  | 'received'
  | 'type'
  | 'message'
  | 'project'
  | 'from'
  | 'state'
  | 'archived'

/**
 * The Feedback list's columns, also on a project's Feedback tab (which has
 * no Project column). Message takes the room left over; on a phone it leads
 * the row.
 */
export function feedbackListColumns({
  mode,
  showProject,
}: {
  mode: 'active' | 'archive'
  showProject: boolean
}) {
  return listColumnsFor<FeedbackColumnId>([
    {
      id: 'received',
      sort: 'received',
      label: 'Received',
      width: 112,
      pinned: true,
    },
    { id: 'type', sort: 'type', label: 'Type', width: 104 },
    // A phone row leads with it.
    {
      id: 'message',
      stretch: true,
      sort: 'message',
      label: 'Message',
      width: 360,
      required: true,
    },
    {
      id: 'project',
      sort: 'project',
      label: 'Project',
      width: 160,
      show: showProject,
    },
    { id: 'from', sort: 'from', label: 'From', width: 160 },
    { id: 'state', sort: 'state', label: 'State', width: 120 },
    {
      id: 'archived',
      sort: 'archived',
      label: 'Archived',
      width: 112,
      show: mode === 'archive',
    },
  ])
}

/**
 * Each place this list shows saves its own layout: their columns differ
 * (Project on /feedback only, Archived on the archives).
 */
export function feedbackListView({
  mode,
  showProject,
}: {
  mode: 'active' | 'archive'
  showProject: boolean
}): ListViewKey {
  const base = showProject ? 'feedback' : 'project-feedback'
  return mode === 'archive' ? `${base}-archive` : base
}
