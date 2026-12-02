'use client'

import type { UseFormReturn } from 'react-hook-form'

import { Input } from '@placetostand/ui/input'

import { SheetSection } from '@/components/sheets/sheet-section'
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import type { MemoryFormValues } from '@/lib/managed-services/memory-form'
import type { MsMemoryClient } from '@/lib/managed-services/types'

/** What a memory applies to: a repo, a path, a finding (each optional). */
export function MemoryAppliesToFields({
  form,
  client,
  disabled,
}: {
  form: UseFormReturn<MemoryFormValues>
  client: MsMemoryClient | undefined
  disabled: boolean
}) {
  const repoItems = (client?.repos ?? []).map(r => ({ value: r, label: r }))
  const findingItems = (client?.findings ?? []).map(f => ({
    value: f.id,
    label: f.title,
    description: f.key,
    keywords: [f.key],
  }))

  return (
    <SheetSection title='Applies to'>
      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
        <FormField
          control={form.control}
          name='repo'
          render={({ field }) => (
            <FormItem>
              <FormLabel optional>Repo</FormLabel>
              <FormControl>
                <SearchableCombobox
                  name={field.name}
                  value={field.value}
                  onChange={field.onChange}
                  onClear={() => field.onChange('')}
                  clearLabel='repo'
                  placeholder='Any repo'
                  items={repoItems}
                  searchPlaceholder='Search repos…'
                  emptyMessage='This contract has no repos.'
                  disabled={disabled || !client}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='path'
          render={({ field }) => (
            <FormItem>
              <FormLabel optional>Path</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  placeholder='e.g. apps/internal/lib/auth'
                  disabled={disabled}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={form.control}
        name='findingId'
        render={({ field }) => (
          <FormItem>
            <FormLabel entity='finding' optional>
              Finding
            </FormLabel>
            <FormControl>
              <SearchableCombobox
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onClear={() => field.onChange('')}
                clearLabel='finding'
                placeholder='No finding'
                items={findingItems}
                searchPlaceholder='Search findings…'
                emptyMessage='No findings for this client.'
                disabled={disabled || !client}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </SheetSection>
  )
}
