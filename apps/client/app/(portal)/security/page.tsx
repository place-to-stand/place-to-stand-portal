export const dynamic = 'force-dynamic'

import Link from 'next/link'
import { ArrowLeftIcon } from 'lucide-react'

import { twoFactorRequired } from '@pts/db/two-factor'

import { requireClientUser } from '@/lib/auth/session'
import { getBusiness } from '@/lib/business'
import { TwoFactorApps } from '@/components/security/two-factor-apps'

export const metadata = { title: 'Security' }

/** How this person signs in: two-factor sign-in, which clients may turn on. */
export default async function SecurityPage() {
  const [user, business] = await Promise.all([
    requireClientUser(),
    getBusiness(),
  ])

  return (
    <div className='space-y-6'>
      <Link
        href='/'
        className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm'
      >
        <ArrowLeftIcon className='size-4' />
        Back to dashboard
      </Link>

      <div>
        <h1 className='text-foreground text-3xl font-semibold tracking-tight'>
          Security
        </h1>
        <p className='text-muted-foreground mt-1 text-sm'>
          How you sign in to {business.name || 'the portal'}.
        </p>
      </div>

      <TwoFactorApps
        required={twoFactorRequired(user.role)}
        issuer={business.name || 'Portal'}
      />
    </div>
  )
}
