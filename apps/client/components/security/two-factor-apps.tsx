'use client'

import { useCallback, useEffect, useState } from 'react'

import { Button } from '@placetostand/ui/button'
import { Card } from '@placetostand/ui/card'
import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { listTwoFactorApps, type TwoFactorApp } from '@pts/portal-ui/two-factor'
import { TwoFactorAddAppDialog } from '@pts/portal-ui/two-factor-dialog'

import { notifyTwoFactorChanged } from '@/app/(auth)/_actions/auth-emails'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

/**
 * The client portal's Security page: the authenticator apps that give this
 * person their codes to sign in. Optional for clients; staff must keep one.
 * Each change acts at once (Supabase holds the apps).
 */
export function TwoFactorApps({
  required,
  issuer,
}: {
  /** Their role must keep an app (staff). */
  required: boolean
  issuer: string
}) {
  const mfa = getSupabaseBrowserClient().auth.mfa
  const [apps, setApps] = useState<TwoFactorApp[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [pendingRemove, setPendingRemove] = useState<TwoFactorApp | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setApps(await listTwoFactorApps(mfa))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [mfa])

  useEffect(() => {
    let live = true
    listTwoFactorApps(mfa).then(
      list => {
        if (live) setApps(list)
      },
      () => {
        if (live) setFailed(true)
      }
    )
    return () => {
      live = false
    }
  }, [mfa])

  const remove = async (app: TwoFactorApp) => {
    setRemovingId(app.id)
    const { error } = await mfa.unenroll({ factorId: app.id })
    setRemovingId(null)
    if (!error) void notifyTwoFactorChanged('removed')
    setNotice(
      error ? `Couldn’t remove ${app.name}. Try again.` : `${app.name} removed.`
    )
    await load()
  }

  const lastRequired = required && (apps?.length ?? 0) <= 1

  return (
    <Card className='gap-0 divide-y overflow-hidden py-0'>
      <div className='flex items-center justify-between gap-4 px-4 py-4'>
        <div className='flex min-w-0 flex-col gap-1'>
          <span className='text-sm font-medium'>Authenticator app</span>
          <span className='text-muted-foreground text-sm'>
            {apps === null
              ? failed
                ? 'Couldn’t load. Reload the page.'
                : 'Checking…'
              : apps.length
                ? 'On. Signing in asks for a code from your authenticator app.'
                : 'Off. Turn it on to enter a code from an authenticator app, as well as your password, each time you sign in.'}
          </span>
        </div>
        {apps !== null ? (
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='shrink-0'
            onClick={() => setAdding(true)}
          >
            {apps.length ? 'Add backup app' : 'Turn on'}
          </Button>
        ) : null}
      </div>
      {apps?.map(app => (
        <div
          key={app.id}
          className='flex items-center justify-between gap-4 px-4 py-3'
        >
          <div className='flex min-w-0 items-baseline gap-2'>
            <span className='text-sm'>{app.name}</span>
            <span className='text-muted-foreground truncate text-xs'>
              Added {formatCalendarDate(app.createdAt) ?? '—'}
            </span>
          </div>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            disabled={removingId === app.id || lastRequired}
            onClick={() => setPendingRemove(app)}
          >
            {removingId === app.id ? 'Removing…' : 'Remove'}
          </Button>
        </div>
      ))}
      {lastRequired && apps?.length ? (
        <p className='text-muted-foreground px-4 py-3 text-sm'>
          Staff need one app. Add a backup before removing this one.
        </p>
      ) : null}
      {notice ? (
        <p role='status' className='text-muted-foreground px-4 py-3 text-sm'>
          {notice}
        </p>
      ) : null}

      <TwoFactorAddAppDialog
        mfa={mfa}
        issuer={issuer}
        open={adding}
        onOpenChange={setAdding}
        onAdded={() => {
          setAdding(false)
          setNotice('Authenticator app added.')
          void notifyTwoFactorChanged('added')
          void load()
        }}
      />
      <ConfirmDialog
        open={pendingRemove !== null}
        title='Remove app?'
        description={
          pendingRemove
            ? (apps?.length ?? 0) > 1
              ? `${pendingRemove.name} stops giving you codes to sign in. Your other app keeps working.`
              : `${pendingRemove.name} stops giving you codes to sign in, and signing in will need only your password.`
            : ''
        }
        confirmLabel='Remove'
        confirmVariant='destructive'
        onConfirm={() => {
          if (pendingRemove) void remove(pendingRemove)
          setPendingRemove(null)
        }}
        onCancel={() => setPendingRemove(null)}
      />
    </Card>
  )
}
