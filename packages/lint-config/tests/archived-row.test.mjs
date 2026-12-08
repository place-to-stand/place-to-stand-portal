import { ruleTester } from './tester.mjs'

import { pts } from '../plugin.mjs'

const tester = ruleTester({ jsx: true })

const restore =
  "<TableCell><RecordRowAction kind='restore' entity='time log' /></TableCell>"
const either =
  "<TableCell><RecordRowAction kind={row.deletedAt ? 'restore' : 'edit'} /></TableCell>"

tester.run('archived-row', pts.rules['archived-row'], {
  valid: [
    `const r = <TableRow className={ARCHIVED_ROW_CLASS}>${restore}</TableRow>`,
    `const r = <TableRow className={cn(CLICKABLE_ROW_CLASS, isArchived && ARCHIVED_ROW_CLASS)}>${restore}</TableRow>`,
    `const r = <TableRow className={isArchive ? ARCHIVED_ROW_CLASS : CLICKABLE_ROW_CLASS}>{isArchive ? ${restore} : null}</TableRow>`,
    `const r = <TableRow className={cn(row.deletedAt && ARCHIVED_ROW_CLASS)}>${either}</TableRow>`,
    // No Restore: an active list row, even one that fades while dragged.
    "const r = <TableRow className={CLICKABLE_ROW_CLASS}><TableCell><RecordRowAction kind='edit' /></TableCell></TableRow>",
    "const r = <TableRow className={cn(CLICKABLE_ROW_CLASS, 'data-[dragging=true]:opacity-50')} />",
    // !! coerces, and !isActive is a correct test.
    `const r = <TableRow className={cn(!!row.deletedAt && ARCHIVED_ROW_CLASS)}>${either}</TableRow>`,
    `const r = <TableRow className={cn(!row.isActive && ARCHIVED_ROW_CLASS)}>${either}</TableRow>`,
    "const c = <CompanyRecordRow archived={entry.archived} className='mt-2' />",
    // A state variant on a Restore row isn't dimming it.
    `const r = <TableRow className={cn(ARCHIVED_ROW_CLASS, 'disabled:opacity-50')}>${restore}</TableRow>`,
  ],
  invalid: [
    {
      code: "const c = <CompanyRecordRow className={entry.archived ? 'opacity-60' : undefined} />",
      errors: [{ messageId: 'recordCard' }],
    },
    {
      code: `const r = <TableRow>${restore}</TableRow>`,
      errors: [{ messageId: 'missing' }],
    },
    {
      code: `const r = <TableRow className={CLICKABLE_ROW_CLASS}>{isArchive ? ${restore} : null}</TableRow>`,
      errors: [{ messageId: 'missing' }],
    },
    {
      code: `const r = <TableRow className={CLICKABLE_ROW_CLASS}>${either}</TableRow>`,
      errors: [{ messageId: 'missing' }],
    },
    {
      code: `const r = <TableRow className={cn(CLICKABLE_ROW_CLASS, !row.deletedAt && ARCHIVED_ROW_CLASS)}>${either}</TableRow>`,
      errors: [{ messageId: 'negated' }],
    },
    {
      code: `const r = <TableRow className='[&>td]:opacity-60'>${restore}</TableRow>`,
      errors: [{ messageId: 'handRolled' }],
    },
    {
      code: `const r = <TableRow className={cn('opacity-50', ARCHIVED_ROW_CLASS)}>${restore}</TableRow>`,
      errors: [{ messageId: 'handRolled' }],
    },
  ],
})
