import { siGithub, siPosthog, siSupabase, siVercel } from 'simple-icons/icons'

import type { MsApp, MsJob, MsRunKind } from '@/lib/managed-services/types'

type Service = 'github' | 'vercel' | 'supabase' | 'posthog'

const SERVICES: Record<
  Service,
  { name: string; icon: { title: string; path: string } }
> = {
  github: { name: 'GitHub', icon: siGithub },
  vercel: { name: 'Vercel', icon: siVercel },
  supabase: { name: 'Supabase', icon: siSupabase },
  posthog: { name: 'PostHog', icon: siPosthog },
}

/** What each job reads (the runner's collectors). */
const JOB_SERVICES: Record<MsJob, Service[]> = {
  security_scan: ['github', 'supabase'],
  status: ['github'],
  log_trace: ['vercel', 'supabase', 'posthog'],
}

const servicesFor = (kind: MsRunKind): Service[] =>
  kind === 'full_report'
    ? ['github', 'vercel', 'supabase', 'posthog']
    : JOB_SERVICES[kind]

const targetsOf = (app: MsApp, service: Service) =>
  service === 'github'
    ? app.repos
    : service === 'posthog'
      ? app.posthog.map(p => p.name)
      : app[service].map(t => t.name)

function BrandIcon({ icon }: { icon: { title: string; path: string } }) {
  return (
    <svg
      role='img'
      viewBox='0 0 24 24'
      className='text-muted-foreground mt-0.5 size-3.5 shrink-0'
      xmlns='http://www.w3.org/2000/svg'
      fill='currentColor'
    >
      <title>{icon.title}</title>
      <path d={icon.path} />
    </svg>
  )
}

/**
 * The client's services a run reads, per app, for what's picked: so it's
 * clear what a run touches before it starts. Clients differ, so a service
 * an app doesn't use isn't listed.
 */
export function ConnectedServices({
  apps,
  kind,
}: {
  apps: MsApp[]
  kind: MsRunKind
}) {
  const services = servicesFor(kind)
  const rows = apps
    .map(app => ({
      app,
      used: services
        .map(service => ({ service, targets: targetsOf(app, service) }))
        .filter(s => s.targets.length),
    }))
    .filter(r => r.used.length)

  if (!rows.length) {
    return (
      <p className='text-muted-foreground text-sm'>
        No connected services for this report.
      </p>
    )
  }
  return (
    <div className='space-y-3'>
      {rows.map(({ app, used }) => (
        <div key={app.projectId} className='space-y-1.5'>
          <p className='text-xs font-medium'>{app.name}</p>
          <ul className='space-y-1'>
            {used.map(({ service, targets }) => (
              <li key={service} className='flex gap-2 text-sm'>
                <BrandIcon icon={SERVICES[service].icon} />
                <span className='shrink-0'>{SERVICES[service].name}</span>
                <span className='text-muted-foreground min-w-0 truncate'>
                  {targets.join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
