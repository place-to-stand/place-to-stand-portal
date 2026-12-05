'use client'

import { useEffect, useRef, useState } from 'react'

import { Button } from '@placetostand/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'
import { Input } from '@placetostand/ui/input'
import { Label } from '@placetostand/ui/label'

import {
  TWO_FACTOR_CODE_LENGTH,
  TwoFactorQrCode,
  cleanTwoFactorCode,
  formatTwoFactorSecret,
  useTwoFactorSetup,
  type MfaClient,
} from './two-factor'

/**
 * Adding an authenticator app from a signed-in page (the internal portal's
 * Account → Security, the client portal's Security page), in the app's own
 * theme. The signed-out first setup is `TwoFactorSetupForm` on the auth shell.
 */

export function TwoFactorAddAppDialog({
  mfa,
  issuer,
  open,
  onOpenChange,
  onAdded,
}: {
  mfa: MfaClient
  /** The name the app lists the account under, e.g. the business's. */
  issuer: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        {/* Mounted only while open: each opening starts a fresh secret. */}
        {open ? (
          <AddAppForm
            mfa={mfa}
            issuer={issuer}
            onAdded={onAdded}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function AddAppForm({
  mfa,
  issuer,
  onAdded,
  onCancel,
}: {
  mfa: MfaClient
  issuer: string
  onAdded: () => void
  onCancel: () => void
}) {
  const setup = useTwoFactorSetup(mfa, issuer)
  const { start } = setup
  const [code, setCode] = useState('')
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void start()
  }, [start])

  async function handleSubmit() {
    if (await setup.confirm(code)) onAdded()
    else setCode('')
  }

  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        void handleSubmit()
      }}
      className='flex flex-col gap-4'
    >
      <DialogHeader>
        <DialogTitle>Add an authenticator app</DialogTitle>
        <DialogDescription>
          Scan the code with an authenticator app (1Password, Google
          Authenticator, Authy or your phone’s Passwords app), or type the key
          below it. Then enter the 6-digit code it shows.
        </DialogDescription>
      </DialogHeader>
      {setup.pending ? (
        <div className='flex flex-col gap-2'>
          <TwoFactorQrCode src={setup.pending.qrCode} />
          <p className='text-muted-foreground text-center font-mono text-xs break-all select-all'>
            {formatTwoFactorSecret(setup.pending.secret)}
          </p>
        </div>
      ) : (
        <div
          aria-busy
          className='bg-muted mx-auto size-48 animate-pulse rounded-md'
        />
      )}
      <div className='flex flex-col gap-2'>
        <Label htmlFor='account-two-factor-code'>6-digit code</Label>
        <Input
          id='account-two-factor-code'
          inputMode='numeric'
          autoComplete='one-time-code'
          className='text-center font-mono tracking-[0.3em]'
          value={code}
          disabled={setup.busy || !setup.pending}
          onChange={event => setCode(cleanTwoFactorCode(event.target.value))}
          aria-invalid={setup.error ? true : undefined}
        />
        {setup.error ? (
          <p role='alert' className='text-destructive text-sm'>
            {setup.error}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button type='button' variant='outline' onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type='submit'
          disabled={
            setup.busy ||
            !setup.pending ||
            code.length !== TWO_FACTOR_CODE_LENGTH
          }
        >
          {setup.busy && setup.pending ? 'Checking...' : 'Turn on'}
        </Button>
      </DialogFooter>
    </form>
  )
}
