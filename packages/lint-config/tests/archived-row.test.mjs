import { ruleTester } from './tester.mjs'

import { pts } from '../plugin.mjs'

const tester = ruleTester({ jsx: true })

const restore =
  "<TableCell><RecordRowAction kind='restore' entity='time log' /></TableCell>"

tester.run('archived-row', pts.rules['archived-row'], {
  valid: [
    `const r = <TableRow className={ARCHIVED_ROW_CLASS}>${restore}</TableRow>`,
    `const r = <TableRow className={cn(CLICKABLE_ROW_CLASS, isArchived && ARCHIVED_ROW_CLASS)}>${restore}</TableRow>`,
    `const r = <TableRow className={isArchive ? ARCHIVED_ROW_CLASS : CLICKABLE_ROW_CLASS}>{isArchive ? ${restore} : null}</TableRow>`,
    // No Restore: an active list row.
    "const r = <TableRow className={CLICKABLE_ROW_CLASS}><TableCell><RecordRowAction kind='edit' /></TableCell></TableRow>",
  ],
  invalid: [
    {
      code: `const r = <TableRow>${restore}</TableRow>`,
      errors: [{ messageId: 'missing' }],
    },
    {
      code: `const r = <TableRow className={CLICKABLE_ROW_CLASS}>{isArchive ? ${restore} : null}</TableRow>`,
      errors: [{ messageId: 'missing' }],
    },
    {
      code: `const r = <TableRow className='[&>td]:opacity-60'>${restore}</TableRow>`,
      errors: [{ messageId: 'handRolled' }],
    },
    {
      code: "const r = <TableRow className={cn('opacity-50', x)} />",
      errors: [{ messageId: 'handRolled' }],
    },
  ],
})
