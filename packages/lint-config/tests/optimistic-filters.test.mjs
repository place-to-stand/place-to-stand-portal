import { ruleTester } from './tester.mjs'

import { pts } from '../plugin.mjs'

const tester = ruleTester({ jsx: true })

tester.run('optimistic-filters', pts.rules['optimistic-filters'], {
  valid: [
    '<FilterBar search={<SearchInput value={q} onCommit={c} />}><FilterSelect value={v} onChange={c} placeholder="All" options={o} /></FilterBar>',
    '<FilterBar search={s}>{a ? <PersonSelector onSelect={c} /> : null}<DateRangePicker value={r} onChange={c} /></FilterBar>',
    '<FilterBar search={s}><><ClientSelector onNavigate={u} /><FilterCombobox items={i} /></></FilterBar>',
    // Lower-case elements and elements inside a control are not filters.
    '<FilterBar search={s}><FilterSelect options={o} render={<Badge />} /></FilterBar>',
    // A control that uses the hook and no router.
    'export function PersonSelector() { const [v, set] = useOptimisticFilterValue(a, b); return null }',
    'export function SearchInput() { const r = useFilterResetAt(); return null }',
    // Other components may use the router.
    'export function Page() { const router = useRouter(); return null }',
  ],
  invalid: [
    {
      code: '<FilterBar search={s}><SearchableCombobox value={v} onChange={c} /></FilterBar>',
      errors: [{ messageId: 'control' }],
    },
    {
      code: '<FilterBar search={<Input value={q} />}>{show && <Select />}</FilterBar>',
      errors: [{ messageId: 'control' }, { messageId: 'control' }],
    },
    {
      // The regression this guards: the person picker waited on the server.
      code: 'export function PersonSelector() { const router = useRouter(); return null }',
      errors: [{ messageId: 'hook' }, { messageId: 'router' }],
    },
    {
      code: 'export const DateRangePicker = () => null',
      errors: [{ messageId: 'hook' }],
    },
  ],
})
