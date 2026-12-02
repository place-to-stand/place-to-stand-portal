'use client'

import { useId, useState, useTransition } from 'react'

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

import { DialogForm } from '@/components/ui/dialog-form'
import { useToast } from '@/components/ui/use-toast'
import { MS_SERVICES, type MsService } from '@/lib/managed-services/services'

import { saveServiceToken } from '../actions/contracts'

/**
 * Pastes a service's token. It's stored in Vault and never shown again;
 * saving tests it against every project it will monitor.
 */
export function ServiceTokenDialog({
  companyId,
  service,
  replacing,
  open,
  onOpenChange,
}: {
  companyId: string
  service: MsService
  replacing: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { toast } = useToast()
  const id = useId()
  const [token, setToken] = useState('')
  const [pending, startTransition] = useTransition()
  const meta = MS_SERVICES[service]

  const close = (next: boolean) => {
    if (!next) setToken('')
    onOpenChange(next)
  }

  const submit = () =>
    startTransition(async () => {
      const result = await saveServiceToken({ companyId, service, token })
      if (result.error) {
        toast({
          title: 'Unable to save the token',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast(
        result.testError
          ? {
              title: `${meta.label} token saved, but the test failed`,
              description: result.testError,
              variant: 'destructive',
            }
          : { title: `${meta.label} connected` }
      )
      close(false)
    })

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {replacing
              ? `Replace ${meta.label} token`
              : `Connect ${meta.label}`}
          </DialogTitle>
          <DialogDescription>{meta.token}</DialogDescription>
        </DialogHeader>
        <DialogForm
          className='space-y-4'
          onSubmit={event => {
            event.preventDefault()
            submit()
          }}
        >
          <div className='space-y-2'>
            <label htmlFor={`${id}-token`} className='text-sm font-medium'>
              Token
            </label>
            <Input
              id={`${id}-token`}
              type='password'
              autoComplete='off'
              spellCheck={false}
              value={token}
              onChange={e => setToken(e.target.value)}
              disabled={pending}
            />
            <p className='text-muted-foreground text-xs'>
              Stored encrypted in Supabase Vault. It can’t be viewed again, only
              replaced.
            </p>
          </div>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              onClick={() => close(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type='submit' disabled={pending || token.trim().length < 8}>
              {pending ? 'Saving and testing…' : 'Save and test'}
            </Button>
          </DialogFooter>
        </DialogForm>
      </DialogContent>
    </Dialog>
  )
}
