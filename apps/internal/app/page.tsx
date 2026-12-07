// permission: public — redirects to sign-in or home
import { redirect } from 'next/navigation'

import { getCurrentUser, getSignInStep } from '@/lib/auth/session'
import { twoFactorPath } from '@pts/db/two-factor'
import { homePathForRole } from '@/lib/auth/roles'

export default async function IndexPage() {
  const user = await getCurrentUser()

  if (!user) {
    redirect((await getSignInStep()) ? twoFactorPath() : '/auth/sign-out')
  }

  redirect(homePathForRole(user.role))
}
