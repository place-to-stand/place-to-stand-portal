'use client'

import { useState, useTransition } from 'react'

import { Button } from '@placetostand/ui/button'
import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'

import { resetPersonTwoFactorAction } from '@/app/(dashboard)/people/actions'
import { DisabledFieldTooltip } from '@/components/ui/disabled-field-tooltip'
import { toastLink, useToast } from '@/components/ui/use-toast'
import type { PortalAccountSummary } from '@/lib/queries/users/portal-account'

/**
 * The person's two-factor sign-in, under their User fields: on or off, and
 * a reset for a lost phone. The reset acts on its own click, like Send reset
 * link: it is outside the app's records.
 */
export function ContactTwoFactorRow({
  contactId,
  account,
  who,
  isSelf,
}: {
  contactId: string
  account: PortalAccountSummary
  who: string
  isSelf: boolean
}) {
  const { toast } = useToast()
  const [confirming, setConfirming] = useState(false)
  const [isResetting, startResetting] = useTransition()
  const [removed, setRemoved] = useState(false)
  const apps = removed ? 0 : account.twoFactorApps

  const status = apps
    ? `On, ${apps === 1 ? 'one app' : `${apps} apps`}`
    : account.twoFactorRequired
      ? 'Off. Set up at their next sign-in.'
      : 'Off'

  const reset = () =>
    startResetting(async () => {
      const result = await resetPersonTwoFactorAction(contactId)
      if (result.error) {
        toast({
          title: 'Unable to reset two-factor sign-in',
          description: result.error,
          variant: 'destructive',
          link: toastLink('contact', contactId),
        })
        return
      }
      setRemoved(true)
      toast({
        title: 'Two-factor sign-in reset',
        description: account.twoFactorRequired
          ? `${who} sets up a new authenticator app at their next sign-in.`
          : `${who} signs in with their password alone until they add an app.`,
        link: toastLink('contact', contactId),
      })
    })

  return (
    <div className='flex items-center justify-between gap-4'>
      <div className='flex min-w-0 flex-col gap-0.5'>
        <span className='text-sm font-medium'>Two-factor sign-in</span>
        <span className='text-muted-foreground text-xs'>{status}</span>
      </div>
      {apps ? (
        <DisabledFieldTooltip
          disabled={isResetting || isSelf}
          reason={isSelf ? 'Manage your own apps in Account → Security.' : null}
          className='w-auto'
        >
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={isResetting || isSelf}
            onClick={() => setConfirming(true)}
          >
            {isResetting ? 'Resetting…' : 'Reset'}
          </Button>
        </DisabledFieldTooltip>
      ) : null}
      <ConfirmDialog
        open={confirming}
        title='Reset two-factor sign-in?'
        description={`Removes ${who}’s authenticator apps, for a lost or replaced phone, and signs them out everywhere. Do this only once you know it’s them asking.`}
        confirmLabel='Reset'
        confirmVariant='destructive'
        onConfirm={() => {
          setConfirming(false)
          reset()
        }}
        onCancel={() => setConfirming(false)}
      />
    </div>
  )
}
