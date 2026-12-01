import type { TabsNavTab } from '@/components/layout/tabs-nav'
import { roleCan, type Capability, type Role } from '@/lib/auth/capabilities'
import type { Crumb } from '@/lib/navigation/breadcrumbs'

type ReferenceTabDefinition = TabsNavTab & { capability: Capability }

/**
 * Admin → Reference: one sidebar item, one tab per topic. A new topic is a
 * tab here, never a new sidebar item. Each tab is shown only to roles with
 * its capability; the page itself checks the same one.
 */
const REFERENCE_TABS = [
  // First, so /reference opens on whether things are healthy.
  {
    label: 'System health',
    value: 'health',
    href: '/reference/health',
    capability: 'settings.health',
  },
  {
    label: 'Roles & permissions',
    value: 'permissions',
    href: '/reference/permissions',
    capability: 'settings.permissions',
  },
  {
    label: 'Notifications',
    value: 'notifications',
    href: '/reference/notifications',
    capability: 'settings.templates',
  },
  // Each kind of template is its own tab (no tabs inside a tab).
  {
    label: 'Emails',
    value: 'emails',
    href: '/reference/templates/emails',
    capability: 'settings.templates',
  },
  {
    label: 'PDFs',
    value: 'pdfs',
    href: '/reference/templates/pdfs',
    capability: 'settings.templates',
  },
  {
    label: 'Chat messages',
    value: 'chat',
    href: '/reference/templates/chat',
    capability: 'settings.templates',
  },
  {
    label: 'Design system',
    value: 'design-system',
    href: '/reference/design-system',
    capability: 'settings.design',
  },
] as const satisfies readonly ReferenceTabDefinition[]

type ReferenceTab = (typeof REFERENCE_TABS)[number]['value']

/**
 * Where links to Reference go: its first tab, and who may see such a link
 * (whoever can open that tab). `/reference` still redirects there for a typed
 * URL, but a link to it costs a server round trip that shows an empty page in
 * between.
 */
export const REFERENCE_HOME_HREF = REFERENCE_TABS[0].href
export const REFERENCE_HOME_CAPABILITY = REFERENCE_TABS[0].capability

export function referenceTabsFor(role: Role): TabsNavTab[] {
  return REFERENCE_TABS.filter(tab => roleCan(role, tab.capability)).map(
    ({ label, value, href }) => ({ label, value, href })
  )
}

/** "Admin / Reference / <tab>". */
export function referenceCrumbs(tab: ReferenceTab): Crumb[] {
  const label = REFERENCE_TABS.find(item => item.value === tab)?.label ?? ''
  return [
    { label: 'Admin' },
    { label: 'Reference', href: REFERENCE_HOME_HREF },
    { label },
  ]
}
