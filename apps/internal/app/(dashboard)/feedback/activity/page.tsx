import type { Metadata } from 'next'

import { EntityActivityPage } from '@/components/activity/entity-activity-page'
import { requirePage } from '@/lib/auth/session'

import { FEEDBACK_TABS } from '../_lib/tabs'

export const metadata: Metadata = {
  title: 'Feedback activity',
}

export default async function FeedbackActivityPage() {
  await requirePage('feedback.manage')

  // Reports are logged on their project's trail, so the feed picks them out
  // of project activity by verb.
  return (
    <EntityActivityPage
      navHref='/feedback'
      tabs={FEEDBACK_TABS}
      targetType='PROJECT'
      verbGroup='feedback'
      emptyState='No recent feedback activity.'
      description='Every report closed, reopened, turned into a task, marked as spam, archived or restored.'
    />
  )
}
