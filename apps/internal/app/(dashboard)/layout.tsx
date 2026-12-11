import { Suspense, type ReactNode } from 'react'
import { cookies } from 'next/headers'

import { AppShell } from '@/components/layout/app-shell'
import { AvatarPreloader } from '@/components/layout/avatar-preloader'
import { BusinessSetupBanner } from '@/components/layout/business-setup-banner'
import { roleCan } from '@/lib/auth/capabilities'
import { requirePage } from '@/lib/auth/session'
import { brandPropsFor, getBusinessIdentity } from '@/lib/business/identity'
import { fetchUnacknowledgedSubmissionCount } from '@/lib/data/form-submissions'
import {
  fetchNewFeedbackCount,
  fetchPortalFeedbackProjectId,
} from '@/lib/data/feedback'
import { getChangelog } from '@/lib/help/changelog'
import { fetchNewManagedReportCount } from '@/lib/data/managed-services'
import { listStaffWithPhotos } from '@/lib/queries/users'
import { presenceRoomKey } from '@/lib/sheets/presence/room-key'
import { SheetHost } from '@/lib/sheets/sheet-host'
import { RecentItemsRecorder } from '@/components/layout/recent-items-recorder'
import { ListColumnsProvider } from '@/components/table/list-columns/list-columns-provider'
import { fetchListViewSettings } from '@/lib/queries/list-views'

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode
}) {
  // The shell admits CRM staff (ADMIN, SALES). Each page guards itself:
  // each calls requirePage(<capability>), which sends SALES users without it to their home page.
  const user = await requirePage('portal.sign_in')
  // Started now so it runs alongside the reads below.
  const staffWithPhotosPromise = listStaffWithPhotos()
  const businessPromise = getBusinessIdentity()
  // The person's list columns, so lists draw with them on first paint. A
  // failed read (or a database the migration hasn't reached) is null: lists
  // show their defaults and nothing is saved over the layout we couldn't read.
  const listViewsPromise = fetchListViewSettings(user.id).catch(
    (error: unknown) => {
      console.error('Failed to read list column settings', error)
      return null
    }
  )
  // Send feedback is extra: a failed read hides it, never the page.
  const feedbackProjectPromise = fetchPortalFeedbackProjectId().catch(
    (error: unknown) => {
      console.error('Failed to read the portal feedback project', error)
      return null
    }
  )
  // Server-fetched unacknowledged count; refreshed via
  // revalidatePath('/', 'layout') from the submissions actions. Submissions
  // are admin-only, so SALES users get no badge.
  const unacknowledgedSubmissionsCount = roleCan(
    user.role,
    'submissions.manage'
  )
    ? await fetchUnacknowledgedSubmissionCount(user)
    : 0
  // New feedback reports (not yet looked at, not spam), admin-only too.
  const newFeedbackCount = roleCan(user.role, 'feedback.manage')
    ? await fetchNewFeedbackCount(user)
    : 0
  // Managed-services reports nobody has started reviewing, admin-only.
  const newManagedReportCount = roleCan(user.role, 'managed_services.manage')
    ? await fetchNewManagedReportCount(user)
    : 0
  // SSR-read collapse state so the sidebar renders in the right
  // mode on first paint (the ui/sidebar primitive writes this cookie on toggle).
  const cookieStore = await cookies()
  const staffWithPhotos = await staffWithPhotosPromise
  const business = await businessPromise
  // Until an admin saves Settings → Business, the seeded details stand in.
  const showSetupBanner =
    !business.confirmedAt && roleCan(user.role, 'settings.business')
  const sidebarDefaultOpen = cookieStore.get('sidebar_state')?.value !== 'false'

  return (
    <ListColumnsProvider initial={await listViewsPromise}>
      <AppShell
        user={user}
        unacknowledgedSubmissionsCount={unacknowledgedSubmissionsCount}
        newFeedbackCount={newFeedbackCount}
        newManagedReportCount={newManagedReportCount}
        sidebarDefaultOpen={sidebarDefaultOpen}
        presenceKey={presenceRoomKey()}
        brand={brandPropsFor(business)}
        banner={showSetupBanner ? <BusinessSetupBanner /> : null}
        changelog={getChangelog()}
        feedbackProjectId={await feedbackProjectPromise}
      >
        {children}
        <AvatarPreloader staff={staffWithPhotos} />
        {/* Global sheet host: renders entity sheets for `?company=`/`?task=`/…
          params on routes that don't handle them with their own instances. */}
        <Suspense fallback={null}>
          <SheetHost />
          <RecentItemsRecorder />
        </Suspense>
      </AppShell>
    </ListColumnsProvider>
  )
}
