import { listColumnsFor, type ListViewKey } from '@/lib/list-columns/columns'

export type SubmissionColumnId =
  | 'received'
  | 'form'
  | 'contact'
  | 'company'
  | 'outcome'
  | 'source'
  | 'state'
  | 'archived'

/**
 * The Submissions list's columns. Contact takes the room left over; on a
 * phone it leads the row instead of the time. The Archive tab adds when each
 * row was archived and starts with Company off (it's in the sheet), so the
 * rest still fit a laptop.
 */
export function submissionListColumns({
  mode,
}: {
  mode: 'active' | 'archive'
}) {
  const archive = mode === 'archive'
  return listColumnsFor<SubmissionColumnId>([
    {
      id: 'received',
      label: 'Received',
      sort: 'received',
      width: 112,
      pinned: true,
    },
    { id: 'form', label: 'Form', sort: 'form', width: 112 },
    {
      id: 'contact',
      stretch: true,
      // oxlint-disable-next-line pts/copy -- the visitor's contact details, not a person record
      label: 'Contact',
      sort: 'contact',
      width: 240,
      minWidth: 160,
      // A phone row leads with it.
      required: true,
    },
    {
      id: 'company',
      label: 'Company',
      sort: 'company',
      width: 144,
      hiddenByDefault: archive,
    },
    { id: 'outcome', label: 'Outcome', sort: 'outcome', width: 200 },
    { id: 'source', label: 'Source', sort: 'source', width: 128 },
    { id: 'state', label: 'State', sort: 'state', width: 128 },
    {
      id: 'archived',
      label: 'Archived',
      sort: 'archived',
      width: 112,
      show: archive,
    },
  ])
}

/** The archive saves its own layout: it adds Archived and hides Company. */
export function submissionListView(mode: 'active' | 'archive'): ListViewKey {
  return mode === 'archive' ? 'submissions-archive' : 'submissions'
}
