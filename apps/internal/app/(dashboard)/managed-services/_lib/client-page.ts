import 'server-only'

import { notFound } from 'next/navigation'

import type { TabsNavTab } from '@/components/layout/tabs-nav'
import { requirePage } from '@/lib/auth/session'
import { fetchManagedClient } from '@/lib/data/managed-services'
import { crumbsForNav } from '@/lib/navigation/breadcrumbs'

/** One monitored client's pages: guard, load, breadcrumbs and tabs. */
export async function loadClientPage(slug: string) {
  const user = await requirePage('managed_services.manage')
  const client = await fetchManagedClient(user, slug)
  if (!client) notFound()

  const base = `/managed-services/${client.slug}`
  const tabs: TabsNavTab[] = [
    { value: 'reports', label: 'Reports', href: base },
    { value: 'schedule', label: 'Schedule', href: `${base}/schedule` },
    { value: 'findings', label: 'Findings', href: `${base}/findings` },
    { value: 'runs', label: 'Runs', href: `${base}/runs` },
    { value: 'memory', label: 'Memory', href: `${base}/memory` },
    { value: 'setup', label: 'Setup', href: `${base}/setup` },
  ]
  const breadcrumbs = [
    ...crumbsForNav('/managed-services'),
    { label: client.name },
  ]
  return { user, client, tabs, breadcrumbs, basePath: base }
}
