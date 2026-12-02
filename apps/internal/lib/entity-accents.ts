/**
 * The entity registry: the one place each kind of record gets its name, its
 * icon and its colour. The sidebar, sheets, badges, list cells, the activity
 * feed and the design system page all read from here; nothing else imports an entity icon
 * from lucide-react or writes an entity colour (lint and
 * scripts/check-entities.mjs enforce it). Documented in
 * docs/design-system/README.md and components/sheet.md.
 *
 * Colours are theme tokens (`--entity-*` in packages/ui/src/styles/theme.css,
 * light and dark), grouped by job: sales warm, work blue, money green, admin
 * neutral. Every icon clears 3:1 on a card in both themes. Class strings are
 * written out literally (never interpolated) so Tailwind's scanner sees them,
 * in entity-accent-classes.ts (the only other file lint lets write them).
 */

/* oxlint-disable no-restricted-imports -- the registry owns these icons */
import {
  Brain,
  Building2,
  Clock,
  ContactRound,
  Flag,
  FolderKanban,
  Handshake,
  Hourglass,
  Inbox,
  LayoutTemplate,
  ListTodo,
  MessageSquareMore,
  Radar,
  Receipt,
  type LucideIcon,
} from 'lucide-react'
/* oxlint-enable no-restricted-imports -- closes the registry-owned icon import above */

import { ENTITY_ACCENT_CLASSES } from './entity-accent-classes'
import type {
  AccentEntity,
  EntityAccent,
  EntityDefinition,
  EntityGroup,
} from './entity-accents-types'
import { withStateMark } from './entity-state-icon'

/*
 * States, not records: a client is a company you bill and a sign-in is a
 * person who can sign in. Each keeps its record's icon and colour and adds a
 * dot in the state's colour, so the same company or person looks the same
 * everywhere and the dot says the state. Where there's room the dot grows
 * into a badge with words (ClientBadge, RoleBadge).
 */
const ClientIcon = withStateMark(Building2, 'fill-entity-client', 'ClientIcon')
const SignInIcon = withStateMark(
  ContactRound,
  'fill-entity-sign-in',
  'SignInIcon'
)

/** The state dot as a plain fill, for marks drawn outside an icon (avatars). */
export const STATE_DOT_CLASS = {
  client: 'bg-entity-client',
  user: 'bg-entity-sign-in',
} as const

export type { AccentEntity, EntityGroup } from './entity-accents-types'

export const ENTITY_GROUP_LABELS: Record<EntityGroup, string> = {
  sales: 'Sales',
  work: 'Work',
  money: 'Money',
  admin: 'Admin',
}

export const ENTITIES: Record<AccentEntity, EntityDefinition> = {
  lead: {
    label: 'Lead',
    group: 'sales',
    icon: Handshake,
    iconName: 'Handshake',
    token: 'lead',
    example: 'Northwind redesign',
    accent: ENTITY_ACCENT_CLASSES.lead,
  },
  company: {
    label: 'Company',
    group: 'sales',
    icon: Building2,
    iconName: 'Building2',
    token: 'company',
    example: 'Acme Industries',
    accent: ENTITY_ACCENT_CLASSES.company,
  },
  contact: {
    label: 'Person',
    group: 'sales',
    icon: ContactRound,
    iconName: 'ContactRound',
    token: 'person',
    example: 'Ada Lovelace',
    accent: ENTITY_ACCENT_CLASSES.contact,
  },
  user: {
    label: 'Sign-in',
    stateOf: 'contact',
    group: 'sales',
    icon: SignInIcon,
    iconName: 'ContactRound',
    retiredIcon: 'UserRound',
    token: 'sign-in',
    example: 'ada@acme.com',
    accent: ENTITY_ACCENT_CLASSES.user,
  },
  project: {
    label: 'Project',
    group: 'work',
    icon: FolderKanban,
    iconName: 'FolderKanban',
    token: 'project',
    example: 'Website rebuild',
    accent: ENTITY_ACCENT_CLASSES.project,
  },
  task: {
    label: 'Task',
    group: 'work',
    icon: ListTodo,
    iconName: 'ListTodo',
    token: 'task',
    example: 'Ship pricing page',
    accent: ENTITY_ACCENT_CLASSES.task,
  },
  timeLog: {
    label: 'Time log',
    group: 'work',
    icon: Clock,
    iconName: 'Clock',
    token: 'time-log',
    example: '2.5 hrs on pricing page',
    accent: ENTITY_ACCENT_CLASSES.timeLog,
  },
  feedback: {
    label: 'Feedback',
    group: 'work',
    icon: MessageSquareMore,
    iconName: 'MessageSquareMore',
    token: 'feedback',
    example: 'Bug: cart total is wrong',
    accent: ENTITY_ACCENT_CLASSES.feedback,
  },
  run: {
    label: 'Run',
    group: 'work',
    icon: Radar,
    iconName: 'Radar',
    token: 'run',
    example: 'Full report, Nov 25',
    accent: ENTITY_ACCENT_CLASSES.run,
  },
  finding: {
    label: 'Finding',
    group: 'work',
    icon: Flag,
    iconName: 'Flag',
    token: 'finding',
    example: 'RLS disabled on a table',
    accent: ENTITY_ACCENT_CLASSES.finding,
  },
  memory: {
    label: 'Memory',
    group: 'work',
    icon: Brain,
    iconName: 'Brain',
    token: 'memory',
    example: 'projects.manage is admin-only',
    accent: ENTITY_ACCENT_CLASSES.memory,
  },
  client: {
    label: 'Client',
    stateOf: 'company',
    group: 'money',
    icon: ClientIcon,
    iconName: 'Building2',
    retiredIcon: 'Briefcase',
    token: 'client',
    example: 'Acme Industries',
    accent: ENTITY_ACCENT_CLASSES.client,
  },
  invoice: {
    label: 'Invoice',
    group: 'money',
    icon: Receipt,
    iconName: 'Receipt',
    token: 'invoice',
    example: 'INV-0142',
    accent: ENTITY_ACCENT_CLASSES.invoice,
  },
  hourBlock: {
    label: 'Hour block',
    group: 'money',
    icon: Hourglass,
    iconName: 'Hourglass',
    token: 'hour-block',
    example: '40 hours, prepaid',
    accent: ENTITY_ACCENT_CLASSES.hourBlock,
  },
  submission: {
    label: 'Submission',
    group: 'admin',
    icon: Inbox,
    iconName: 'Inbox',
    token: 'submission',
    example: 'Contact form',
    accent: ENTITY_ACCENT_CLASSES.submission,
  },
  template: {
    label: 'Template',
    group: 'admin',
    icon: LayoutTemplate,
    iconName: 'LayoutTemplate',
    token: 'template',
    example: 'Invoice email',
    accent: ENTITY_ACCENT_CLASSES.template,
  },
}

/** Registry order: grouped by job, as the design system page and the docs list them. */
export const ENTITY_KEYS = Object.keys(ENTITIES) as AccentEntity[]

/** Each entity's accent classes. */
export const ENTITY_ACCENTS = Object.fromEntries(
  ENTITY_KEYS.map(key => [key, ENTITIES[key].accent])
) as Record<AccentEntity, EntityAccent>

/** Each entity's icon: use these instead of importing from lucide-react. */
export const ENTITY_ICONS = Object.fromEntries(
  ENTITY_KEYS.map(key => [key, ENTITIES[key].icon])
) as Record<AccentEntity, LucideIcon>

const ENTITY_BY_ICON = new Map<unknown, AccentEntity>(
  ENTITY_KEYS.map(key => [ENTITIES[key].icon, key])
)

/** The accent icon class for an entity's icon, or null for other icons. */
export function entityIconAccent(icon: unknown): string | null {
  const entity = ENTITY_BY_ICON.get(icon)
  return entity ? ENTITIES[entity].accent.icon : null
}
