'use client'

import { useEffect, useRef, useState } from 'react'

import {
  authErrorClass,
  authFieldLabelClass,
  authInputClass,
  authPrimaryButtonClass,
} from './auth-shell'
import {
  TWO_FACTOR_CODE_LENGTH,
  TwoFactorQrCode,
  cleanTwoFactorCode,
  formatTwoFactorSecret,
  useTwoFactorSetup,
  verifyTwoFactorCode,
  type MfaClient,
} from './two-factor'

/** The two-factor steps after signing in, on the auth shell of either portal. */

function CodeField({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  disabled: boolean
}) {
  return (
    <div className='space-y-2'>
      <label htmlFor={id} className={authFieldLabelClass}>
        6-digit code
      </label>
      <input
        id={id}
        name='code'
        className={`${authInputClass} text-center font-mono tracking-[0.3em]`}
        inputMode='numeric'
        autoComplete='one-time-code'
        // oxlint-disable-next-line jsx-a11y-js/no-autofocus -- the only field on the page
        autoFocus
        required
        disabled={disabled}
        value={value}
        onChange={event => onChange(cleanTwoFactorCode(event.target.value))}
      />
    </div>
  )
}

/** The code step after signing in, on the auth shell. */
export function TwoFactorCodeForm({
  mfa,
  onDone,
}: {
  mfa: MfaClient
  /** Called once the session is `aal2`: navigate on. */
  onDone: () => void
}) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit() {
    setBusy(true)
    setError(null)
    const message = await verifyTwoFactorCode(mfa, code)
    if (message) {
      setError(message)
      setCode('')
      setBusy(false)
      return
    }
    onDone()
  }

  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        void handleSubmit()
      }}
      className='space-y-4'
    >
      {error ? (
        <div role='alert' className={authErrorClass}>
          {error}
        </div>
      ) : null}
      <CodeField
        id='two-factor-code'
        value={code}
        onChange={setCode}
        disabled={busy}
      />
      <button
        type='submit'
        className={authPrimaryButtonClass}
        disabled={busy || code.length !== TWO_FACTOR_CODE_LENGTH}
      >
        {busy ? 'Checking…' : 'Continue'}
      </button>
    </form>
  )
}

/** Setting up a first authenticator app, on the auth shell. */
export function TwoFactorSetupForm({
  mfa,
  issuer,
  onDone,
}: {
  mfa: MfaClient
  /** The name the app lists the account under, e.g. the business's. */
  issuer: string
  onDone: () => void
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
    if (await setup.confirm(code)) onDone()
    else setCode('')
  }

  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        void handleSubmit()
      }}
      className='space-y-5'
    >
      {setup.error ? (
        <div role='alert' className={authErrorClass}>
          {setup.error}
        </div>
      ) : null}
      <ol className='text-brand-text-muted list-decimal space-y-1 pl-5 text-sm'>
        <li>
          Open an authenticator app on your phone: 1Password, Google
          Authenticator, Authy or your phone’s Passwords app.
        </li>
        <li>Scan this code, or type the key below it.</li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>
      {setup.pending ? (
        <div className='space-y-3'>
          <TwoFactorQrCode src={setup.pending.qrCode} />
          <p className='text-brand-text-muted text-center font-mono text-xs break-all select-all'>
            {formatTwoFactorSecret(setup.pending.secret)}
          </p>
        </div>
      ) : (
        <div
          aria-busy
          className='bg-brand-bg mx-auto size-[200px] animate-pulse'
        />
      )}
      <CodeField
        id='two-factor-setup-code'
        value={code}
        onChange={setCode}
        disabled={setup.busy || !setup.pending}
      />
      <button
        type='submit'
        className={authPrimaryButtonClass}
        disabled={
          setup.busy || !setup.pending || code.length !== TWO_FACTOR_CODE_LENGTH
        }
      >
        {setup.busy && setup.pending ? 'Checking…' : 'Turn on'}
      </button>
    </form>
  )
}
