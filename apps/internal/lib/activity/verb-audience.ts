import { ActivityVerbs, type ActivityVerb } from './types'

/**
 * Who may read each verb, on targets they can already read.
 *
 * - `billing`: billing and portal-access events. Only viewers who can manage
 *   clients see them (Sales never does).
 * - `any`: anyone who can read the target.
 *
 * The record is typed over every verb, so adding a verb to `ActivityVerbs`
 * fails type-check until it is classified here. Feeds then show a viewer
 * without `clients.manage` only the `any` verbs: an allowlist, so a new
 * billing event can't leak by default.
 */
const ACTIVITY_VERB_AUDIENCE = {
  TASK_CREATED: 'any',
  TASK_UPDATED: 'any',
  TASK_STATUS_CHANGED: 'any',
  TASK_ARCHIVED: 'any',
  TASK_RESTORED: 'any',
  TASK_DELETED: 'any',
  TASK_COMMENT_CREATED: 'any',
  TASK_COMMENT_UPDATED: 'any',
  TASK_COMMENT_DELETED: 'any',
  TASK_ATTACHMENT_ADDED: 'any',
  TASK_ATTACHMENT_REMOVED: 'any',
  TASK_WORKER_STATUS_CHANGED: 'any',
  WORKER_PLAN_REQUESTED: 'any',
  WORKER_CANCELLED: 'any',
  PLANNING_SESSION_CREATED: 'any',
  PLAN_REVISION_CREATED: 'any',
  TIME_LOG_CREATED: 'any',
  TIME_LOG_UPDATED: 'any',
  TIME_LOG_DELETED: 'any',
  TIME_LOG_RESTORED: 'any',
  CLIENT_CREATED: 'billing',
  CLIENT_UPDATED: 'billing',
  CLIENT_ARCHIVED: 'billing',
  CLIENT_RESTORED: 'billing',
  CLIENT_DELETED: 'billing',
  CONTACT_CREATED: 'any',
  CONTACT_UPDATED: 'any',
  CONTACT_ARCHIVED: 'any',
  CONTACT_RESTORED: 'any',
  CONTACT_DELETED: 'any',
  CONTACT_INVITED_TO_PORTAL: 'billing',
  CONTACT_CLIENT_LINKED: 'billing',
  CONTACT_CLIENT_UNLINKED: 'billing',
  COMPANY_CREATED: 'any',
  COMPANY_UPDATED: 'any',
  COMPANY_ARCHIVED: 'any',
  COMPANY_RESTORED: 'any',
  COMPANY_PRIMARY_CONTACT_SET: 'any',
  PROJECT_CREATED: 'any',
  PROJECT_UPDATED: 'any',
  PROJECT_ARCHIVED: 'any',
  PROJECT_RESTORED: 'any',
  PROJECT_DELETED: 'any',
  GITHUB_REPO_LINKED: 'any',
  GITHUB_REPO_UNLINKED: 'any',
  INTEGRATION_PROJECT_LINKED: 'any',
  INTEGRATION_PROJECT_UNLINKED: 'any',
  HOUR_BLOCK_CREATED: 'any',
  HOUR_BLOCK_UPDATED: 'any',
  HOUR_BLOCK_ARCHIVED: 'any',
  HOUR_BLOCK_RESTORED: 'any',
  HOUR_BLOCK_DELETED: 'any',
  USER_CREATED: 'any',
  USER_UPDATED: 'any',
  USER_ARCHIVED: 'any',
  USER_RESTORED: 'any',
  USER_DELETED: 'any',
  USER_PASSWORD_CHANGED: 'any',
  OAUTH_CONNECTED: 'any',
  OAUTH_DISCONNECTED: 'any',
  INVOICE_CREATED: 'any',
  INVOICE_UPDATED: 'any',
  INVOICE_SENT: 'any',
  INVOICE_EMAILED: 'any',
  INVOICE_UNSENT: 'any',
  INVOICE_VIEWED: 'any',
  INVOICE_PAID: 'any',
  INVOICE_VOIDED: 'any',
  INVOICE_SHARED: 'any',
  INVOICE_UNSHARED: 'any',
  INVOICE_ARCHIVED: 'any',
  INVOICE_RESTORED: 'any',
  INVOICE_DELETED: 'any',
  PRODUCT_CATALOG_ITEM_CREATED: 'any',
  PRODUCT_CATALOG_ITEM_UPDATED: 'any',
  TAX_RATE_CREATED: 'any',
  TAX_RATE_UPDATED: 'any',
  BUSINESS_SETTINGS_UPDATED: 'any',
  LEAD_CREATED: 'any',
  LEAD_UPDATED: 'any',
  LEAD_STATUS_CHANGED: 'any',
  LEAD_CONVERTED: 'any',
  LEAD_ARCHIVED: 'any',
  LEAD_RESTORED: 'any',
  LEAD_DELETED: 'any',
  LEAD_UPDATE_LOGGED: 'any',
  LEAD_UPDATE_EDITED: 'any',
  LEAD_UPDATE_DELETED: 'any',
  SUBMISSION_RECEIVED: 'any',
  SUBMISSION_ACKNOWLEDGED: 'any',
  SUBMISSION_UNACKNOWLEDGED: 'any',
  SUBMISSION_TURNED_INTO_LEAD: 'any',
  SUBMISSION_ARCHIVED: 'any',
  SUBMISSION_RESTORED: 'any',
  SUBMISSION_MARKED_SPAM: 'any',
  SUBMISSION_MARKED_NOT_SPAM: 'any',
  SUBMISSION_DESTROYED: 'any',
  SUBMISSIONS_ABANDONED: 'any',
  FEEDBACK_CLOSED: 'any',
  FEEDBACK_REOPENED: 'any',
  FEEDBACK_MARKED_SPAM: 'any',
  FEEDBACK_MARKED_NOT_SPAM: 'any',
  FEEDBACK_ARCHIVED: 'any',
  FEEDBACK_RESTORED: 'any',
  FEEDBACK_TURNED_INTO_TASK: 'any',
  PROJECT_FEEDBACK_SETTINGS_UPDATED: 'any',
  MONTHLY_CLOSE_CLOSED: 'any',
  MONTHLY_CLOSE_RECLOSED: 'any',
  MONTHLY_CLOSE_REOPENED: 'any',
} as const satisfies Record<ActivityVerb, 'billing' | 'any'>

/**
 * Verbs nothing writes, whose old rows still sit on task and lead feeds
 * (task and lead suggestions, task acceptance). None is about billing, so
 * they stay readable.
 */
const RETIRED_NON_BILLING_VERBS = [
  'TASK_ACCEPTED',
  'TASK_ACCEPTANCE_REVERTED',
  'TASKS_ACCEPTED',
  'TASK_SUGGESTION_REJECTED',
  'TASK_CREATED_FROM_SUGGESTION',
  'LEAD_SUGGESTION_APPROVED',
] as const

/** Verbs a viewer without `clients.manage` may read. */
export const NON_BILLING_VERBS: readonly string[] = [
  ...(Object.keys(ActivityVerbs) as ActivityVerb[]).filter(
    verb => ACTIVITY_VERB_AUDIENCE[verb] === 'any'
  ),
  ...RETIRED_NON_BILLING_VERBS,
]
