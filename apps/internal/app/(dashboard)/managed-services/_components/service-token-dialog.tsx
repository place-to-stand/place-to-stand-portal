'use client'

import { useId, useState, useTransition } from 'react'
import { ExternalLink } from 'lucide-react'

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
  contractId,
  service,
  replacing,
  open,
  onOpenChange,
}: {
  contractId: string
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
      const result = await saveServiceToken({ contractId, service, token })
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
          <DialogDescription>
            {meta.token} Create it in {meta.label} with these settings, then
            paste it below.
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-3'>
          <dl className='divide-y rounded-md border text-sm'>
            {meta.settings.map(setting => (
              <div
                key={setting.label}
                className='grid grid-cols-[9rem_1fr] gap-3 px-3 py-2'
              >
                <dt className='text-muted-foreground'>{setting.label}</dt>
                <dd className='space-y-1.5'>
                  <p>{setting.value}</p>
                  {setting.chips ? (
                    <div className='flex flex-wrap gap-1'>
                      {setting.chips.map(chip => (
                        <span
                          key={chip}
                          className='bg-muted rounded px-1.5 py-0.5 text-xs font-medium'
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
          {meta.note ? (
            <p className='text-muted-foreground text-xs'>{meta.note}</p>
          ) : null}
          <a
            href={meta.createUrl}
            target='_blank'
            rel='noopener noreferrer'
            className='text-primary inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline'
          >
            Create a token in {meta.label}
            <ExternalLink className='h-3.5 w-3.5' aria-hidden />
          </a>
        </div>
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
