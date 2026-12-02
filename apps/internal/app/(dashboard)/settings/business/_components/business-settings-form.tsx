'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { Input } from '@placetostand/ui/input'

import {
  FORM_FIELD_WIDE_CLASS,
  FORM_SECTIONS_CLASS,
  FormSection,
} from '@/components/forms/form-section'
import { PageForm } from '@/components/layout/page-form'

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { useToast } from '@/components/ui/use-toast'
import type { BusinessImageKind } from '@pts/db/business'

import type {
  BusinessImageChange,
  BusinessImageChanges,
} from '@/lib/business/settings-form'
import type { BusinessSettingsFormData } from '@/lib/business/settings-query'

import { saveBusinessSettings } from '../actions'
import {
  SECTIONS,
  textSchema,
  type TextInput,
  type TextOutput,
} from './business-form-fields'
import { BusinessImageField } from './business-image-field'
import { timeZoneOptions } from './time-zone-options'

const KEEP: BusinessImageChange = { kind: 'keep' }
const KEEP_ALL: BusinessImageChanges = {
  logo: KEEP,
  'logo-dark': KEEP,
  icon: KEEP,
  'icon-dark': KEEP,
}

/**
 * The four upload slots, two per row: light then dark. Light versions sit on
 * light grounds (the app in light mode, invoice PDFs); dark versions on dark
 * ones (dark mode, sign-in, the email header). In the app an empty slot uses
 * the other version; sign-in, emails and PDFs show the name instead.
 */
const IMAGE_SLOTS: {
  kind: BusinessImageKind
  label: string
  shape: 'wide' | 'square'
  ground: 'light' | 'dark'
  hint: string
}[] = [
  {
    kind: 'logo',
    label: 'Logo, light mode',
    shape: 'wide',
    ground: 'light',
    hint: 'Wide image up to 256 KB. PNG, JPEG, WEBP or SVG. For light mode, and invoice PDFs if PNG or JPEG.',
  },
  {
    kind: 'logo-dark',
    label: 'Logo, dark mode',
    shape: 'wide',
    ground: 'dark',
    hint: 'Wide image up to 256 KB. PNG, JPEG, WEBP or SVG. For dark mode and sign-in, and emails if PNG or JPEG.',
  },
  {
    kind: 'icon',
    label: 'Icon, light mode',
    shape: 'square',
    ground: 'light',
    hint: 'Square image up to 256 KB. PNG, JPEG, WEBP or SVG. For light mode; a PNG or JPEG is also the browser tab icon.',
  },
  {
    kind: 'icon-dark',
    label: 'Icon, dark mode',
    shape: 'square',
    ground: 'dark',
    hint: 'Square image up to 256 KB. PNG, JPEG, WEBP or SVG. For dark mode and sign-in.',
  },
]

function textDefaults(initial: BusinessSettingsFormData): TextInput {
  return {
    name: initial.name,
    legalName: initial.legalName,
    website: initial.website,
    addressLine1: initial.addressLine1,
    addressLine2: initial.addressLine2,
    city: initial.city,
    region: initial.region,
    postalCode: initial.postalCode,
    country: initial.country,
    phone: initial.phone,
    inboxEmail: initial.inboxEmail,
    sendingEmail: initial.sendingEmail,
    bookingUrl: initial.bookingUrl,
    timeZone: initial.timeZone,
  }
}

export function BusinessSettingsForm({
  initial,
}: {
  initial: BusinessSettingsFormData
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [images, setImages] = useState<BusinessImageChanges>(KEEP_ALL)
  const [imageErrors, setImageErrors] = useState<
    Partial<Record<BusinessImageKind, string>>
  >({})
  const imagesDirty = Object.values(images).some(
    change => change.kind !== 'keep'
  )

  const form = useForm<TextInput, unknown, TextOutput>({
    resolver: zodResolver(textSchema),
    defaultValues: textDefaults(initial),
  })

  const zones = useMemo(
    () => timeZoneOptions(initial.timeZone),
    [initial.timeZone]
  )

  const isPending = form.formState.isSubmitting

  const onSave = async (values: TextOutput) => {
    let result: Awaited<ReturnType<typeof saveBusinessSettings>>
    try {
      result = await saveBusinessSettings({ ...values, images })
    } catch {
      // The request itself failed (offline, or refused before the action ran).
      result = { ok: false, error: 'The save did not go through. Try again.' }
    }
    if (!result.ok) {
      for (const [name, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(name as keyof TextInput, { message })
      }
      setImageErrors(result.imageErrors ?? {})
      toast({
        variant: 'destructive',
        title: 'Unable to save business settings',
        description: result.error,
      })
      return false
    }
    setImageErrors({})
    setImages(KEEP_ALL)
    form.reset(form.getValues())
    router.refresh()
    return true
  }

  return (
    <PageForm
      form={form}
      onSave={onSave}
      historyKey='business-settings'
      externalDirty={imagesDirty}
      getExternalState={() => images}
      applyExternalState={state => setImages(state as BusinessImageChanges)}
      onDiscard={() => {
        setImages(KEEP_ALL)
        setImageErrors({})
      }}
    >
      <div className={`${FORM_SECTIONS_CLASS} max-w-3xl`}>
        {SECTIONS.map((section, index) => (
          <FormSection key={section.title} title={section.title}>
            {section.fields.map(field => (
              <FormField
                key={field.name}
                control={form.control}
                name={field.name}
                render={({ field: control }) => (
                  <FormItem
                    className={field.wide ? FORM_FIELD_WIDE_CLASS : undefined}
                  >
                    <FormLabel optional={field.optional}>
                      {field.label}
                    </FormLabel>
                    <FormControl>
                      <Input
                        {...control}
                        value={control.value ?? ''}
                        type={field.type ?? 'text'}
                        autoComplete={field.autoComplete}
                        disabled={isPending}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
            {index === 0
              ? IMAGE_SLOTS.map(slot => (
                  <BusinessImageField
                    key={slot.kind}
                    label={slot.label}
                    shape={slot.shape}
                    ground={slot.ground}
                    hint={slot.hint}
                    currentSrc={initial.imageSrcs[slot.kind]}
                    change={images[slot.kind]}
                    onChange={change =>
                      setImages(current => ({
                        ...current,
                        [slot.kind]: change,
                      }))
                    }
                    error={imageErrors[slot.kind]}
                    disabled={isPending}
                  />
                ))
              : null}
          </FormSection>
        ))}
        <FormSection title='Dates'>
          <FormField
            control={form.control}
            name='timeZone'
            render={({ field }) => (
              <FormItem>
                <FormLabel>Time zone</FormLabel>
                <FormControl>
                  <SearchableCombobox
                    items={zones}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    searchPlaceholder='Search time zones...'
                    disabled={isPending}
                    ariaLabel='Time zone'
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </FormSection>
      </div>
    </PageForm>
  )
}
