'use client'

import { useId } from 'react'

import { Checkbox } from '@placetostand/ui/checkbox'

/** The owner's projects as checkboxes: which ones the contract monitors. */
export function ProjectChecklist({
  projects,
  value,
  onChange,
  disabled,
  empty = 'This company has no projects yet.',
}: {
  projects: { id: string; name: string }[]
  value: string[]
  onChange: (value: string[]) => void
  disabled?: boolean
  /** What to say when there are no projects to pick. */
  empty?: string
}) {
  const id = useId()
  if (!projects.length) {
    return <p className='text-muted-foreground text-sm'>{empty}</p>
  }
  return (
    <div role='group' aria-label='Projects' className='space-y-2'>
      {projects.map(p => (
        <div key={p.id} className='flex items-center gap-2'>
          <Checkbox
            id={`${id}-${p.id}`}
            checked={value.includes(p.id)}
            onCheckedChange={checked =>
              onChange(
                checked
                  ? projects
                      .filter(x => x.id === p.id || value.includes(x.id))
                      .map(x => x.id)
                  : value.filter(v => v !== p.id)
              )
            }
            disabled={disabled}
          />
          <label htmlFor={`${id}-${p.id}`} className='text-sm'>
            {p.name}
          </label>
        </div>
      ))}
    </div>
  )
}
