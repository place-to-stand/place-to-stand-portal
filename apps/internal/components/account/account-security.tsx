'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, ShieldCheck, Trash2 } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import { listTwoFactorApps, type TwoFactorApp } from '@pts/portal-ui/two-factor'
import { TwoFactorAddAppDialog } from '@pts/portal-ui/two-factor-dialog'

import {
  INTEGRATION_ROW_CLASS,
  IntegrationCard,
  IntegrationStatus,
} from '@/components/integrations/integration-card'
import { useBusinessName } from '@/components/providers/business-name'
import { toast } from '@/components/ui/use-toast'
import type { AppUser } from '@/lib/auth/session'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'
import { notifyTwoFactorChanged } from '@/app/(auth)/_actions/two-factor-notice'

const QUERY_KEY = ['twoFactorApps'] as const

/**
 * Account → Security: the authenticator apps that give the signed-in person
 * their sign-in codes. Each change acts at once (Supabase holds the apps),
 * like Integrations. Staff must keep one, so their last can't be removed.
 */
export function AccountSecurity({ user }: { user: AppUser }) {
  const mfa = getSupabaseBrowserClient().auth.mfa
  const queryClient = useQueryClient()
  const issuer = useBusinessName() || 'Portal'
  const required = user.two_factor_required
  const [adding, setAdding] = useState(false)
  const [pendingRemove, setPendingRemove] = useState<TwoFactorApp | null>(null)

  const { data, isLoading, isError } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => listTwoFactorApps(mfa),
  })
  const apps = data ?? []
  const lastRequired = required && apps.length <= 1

  const remove = useMutation({
    mutationFn: async (app: TwoFactorApp) => {
      const { error } = await mfa.unenroll({ factorId: app.id })
      if (error) throw new Error(error.message)
      return app
    },
    onSuccess: async app => {
      void notifyTwoFactorChanged('removed')
      toast({ title: `${app.name} removed` })
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY })
    },
    onError: (error: unknown) => {
      toast({
        title: 'Unable to remove app',
        description: error instanceof Error ? error.message : String(error),
        variant: 'destructive',
      })
    },
  })

  return (
    <>
      <IntegrationCard
        icon={<ShieldCheck />}
        title='Two-factor sign-in'
        description={
          required
            ? 'A code from an authenticator app at every sign-in. Required for staff; add a second app as a backup.'
            : 'A code from an authenticator app at every sign-in, as well as your password.'
        }
        action={
          isLoading ? (
            <IntegrationStatus>Checking...</IntegrationStatus>
          ) : isError ? (
            <IntegrationStatus>Unable to load</IntegrationStatus>
          ) : (
            <Button
              type='button'
              variant='outline'
              size='xs'
              onClick={() => setAdding(true)}
            >
              <Plus aria-hidden />
              {apps.length ? 'Add backup app' : 'Set up'}
            </Button>
          )
        }
      >
        {apps.length
          ? apps.map(app => {
              const isRemoving =
                remove.isPending && remove.variables?.id === app.id
              return (
                <div key={app.id} className={INTEGRATION_ROW_CLASS}>
                  <div className='flex min-w-0 items-baseline gap-2'>
                    <span className='shrink-0 text-sm'>{app.name}</span>
                    <span className='text-muted-foreground truncate text-xs'>
                      Added {formatCalendarDate(app.createdAt) ?? '—'}
                    </span>
                  </div>
                  <RowActionButton
                    label={
                      lastRequired
                        ? 'Staff need one app. Add another before removing this one.'
                        : `Remove ${app.name}`
                    }
                    icon={
                      isRemoving ? (
                        <Loader2 className='animate-spin' />
                      ) : (
                        <Trash2 />
                      )
                    }
                    className='text-muted-foreground hover:text-destructive'
                    disabled={isRemoving || lastRequired}
                    onClick={() => setPendingRemove(app)}
                  />
                </div>
              )
            })
          : null}
      </IntegrationCard>

      <TwoFactorAddAppDialog
        mfa={mfa}
        issuer={issuer}
        open={adding}
        onOpenChange={setAdding}
        onAdded={() => {
          setAdding(false)
          toast({ title: 'Authenticator app added' })
          void notifyTwoFactorChanged('added')
          void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
        }}
      />

      <ConfirmDialog
        open={pendingRemove !== null}
        title='Remove app?'
        description={
          pendingRemove
            ? apps.length > 1
              ? `${pendingRemove.name} stops giving you sign-in codes. Your other app keeps working.`
              : `${pendingRemove.name} stops giving you sign-in codes, and signing in will need only your password.`
            : ''
        }
        confirmLabel='Remove'
        confirmVariant='destructive'
        onConfirm={() => {
          if (pendingRemove) remove.mutate(pendingRemove)
          setPendingRemove(null)
        }}
        onCancel={() => setPendingRemove(null)}
      />
    </>
  )
}
