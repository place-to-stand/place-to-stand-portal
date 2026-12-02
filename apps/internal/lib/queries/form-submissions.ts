import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'

import { db, type DbTx } from '@/lib/db'
import {
  companies,
  contacts,
  formSubmissions,
  leads,
  users,
} from '@/lib/db/schema'
import { personAvatarSql, personNameSql } from '@pts/db/names'
import {
  DEFAULT_SUBMISSIONS_SORT,
  type SubmissionSortField,
} from '@/lib/form-submissions/filters'
import {
  ATTRIBUTION_CHANNEL_LABELS,
  describeAttribution,
} from '@/lib/form-submissions/attribution'
import type { SubmissionRowState } from '@/lib/form-submissions/state'
import { RETRY_MAX_AGE_HOURS } from '@/lib/form-submissions/delivery/constants'
import { createSearchPattern } from '@/lib/pagination/cursor'
import { sortRows } from '@/lib/table/sort-rows'
import type { ParsedSort } from '@/lib/pagination/sort'
import type { FormSubmission, NewFormSubmission } from '@pts/db/types'
import type { SubmissionLeadSummary } from '@/lib/form-submissions/types'

type FormSubmissionFilters = {
  kind?: FormSubmission['kind']
  status?: FormSubmission['status']
  /** New rows only (`newPredicate`), for the MCP tool's `unread`. */
  unacknowledgedOnly?: boolean
  /** Complement of the quick filter: rows an admin has already cleared. */
  acknowledgedOnly?: boolean
  /** false/undefined: active rows (deleted_at IS NULL). true: archived rows. */
  archived?: boolean
  /** Fuzzy identity search: name, email, company, subject. */
  search?: string
  /**
   * true: rows that identify someone (a name or an email).
   * false: anonymous rows only. Anonymous in-progress/abandoned audits are
   * most of the list at ad volume, so this is the "show me people" switch.
   */
  hasContact?: boolean
  /** true: spam only. false: everything but spam. */
  spam?: boolean
  /** The list's State filter (`submissionRowState`). */
  state?: SubmissionRowState
}

/**
 * New: asks for attention and nobody has closed it, made its lead or marked
 * it as spam. MUST stay in sync with `submissionRowState` in
 * apps/internal/lib/form-submissions/state.ts.
 */
const newPredicate = and(
  isNull(formSubmissions.acknowledgedAt),
  isNull(formSubmissions.spamReason),
  isNull(formSubmissions.leadId),
  or(
    eq(formSubmissions.kind, 'contact'),
    inArray(formSubmissions.status, ['completed', 'captured'])
  )
)

function buildFilters({
  kind,
  status,
  unacknowledgedOnly,
  acknowledgedOnly,
  archived,
  search,
  hasContact,
  spam,
  state,
}: FormSubmissionFilters) {
  const searchQuery = search?.trim() ?? ''
  const searchPattern = searchQuery ? createSearchPattern(searchQuery) : null

  return and(
    archived
      ? isNotNull(formSubmissions.deletedAt)
      : isNull(formSubmissions.deletedAt),
    // Tombstones never appear anywhere, including the archive.
    isNull(formSubmissions.destroyedAt),
    kind ? eq(formSubmissions.kind, kind) : undefined,
    status ? eq(formSubmissions.status, status) : undefined,
    unacknowledgedOnly || state === 'new' ? newPredicate : undefined,
    state === 'lead'
      ? and(
          isNotNull(formSubmissions.leadId),
          isNull(formSubmissions.spamReason)
        )
      : undefined,
    state === 'closed'
      ? and(
          isNotNull(formSubmissions.acknowledgedAt),
          isNull(formSubmissions.leadId),
          isNull(formSubmissions.spamReason)
        )
      : undefined,
    state === 'spam' ? isNotNull(formSubmissions.spamReason) : undefined,
    acknowledgedOnly ? isNotNull(formSubmissions.acknowledgedAt) : undefined,
    spam === true
      ? isNotNull(formSubmissions.spamReason)
      : spam === false
        ? isNull(formSubmissions.spamReason)
        : undefined,
    hasContact === true
      ? or(
          isNotNull(formSubmissions.contactName),
          isNotNull(formSubmissions.contactEmail)
        )
      : hasContact === false
        ? and(
            isNull(formSubmissions.contactName),
            isNull(formSubmissions.contactEmail)
          )
        : undefined,
    searchPattern
      ? or(
          ilike(formSubmissions.contactName, searchPattern),
          ilike(formSubmissions.contactEmail, searchPattern),
          ilike(formSubmissions.contactCompany, searchPattern),
          ilike(formSubmissions.subject, searchPattern)
        )
      : undefined
  )
}

/**
 * Idempotent write for both marketing intake routes.
 *
 * Audit beacons race — `sendBeacon` on `pagehide` has no delivery-ordering
 * guarantee, so a stale `abandoned` beacon routinely lands after `captured`.
 * All four ordering rules from the integration contract are enforced here in a
 * single statement; a read-then-write would race exactly the way the beacons
 * do.
 *
 *   1. Upsert on `session_key`.
 *   2. Stale beacons are discarded  -> the `setWhere` gate below.
 *   3. Status only advances         -> GREATEST over the status enum, whose
 *                                      DECLARATION ORDER in packages/db is the
 *                                      rank order. Postgres compares enums by
 *                                      that order, so no CASE ladder is needed.
 *   4. Non-null values are never
 *      overwritten with null        -> COALESCE(excluded.x, existing.x).
 *
 * Field-by-field policy:
 *   - GREATEST for monotonic values (status, furthest step, counters, duration)
 *     — they only ever move one way, and this is immune to a beacon that
 *     reports zeros.
 *   - COALESCE for everything nullable and irreplaceable: the scored result,
 *     the contact block, and the analytics/attribution/client envelope. Losing
 *     UTM attribution because one late beacon omitted it would be silent and
 *     unrecoverable.
 *   - Wholesale from `excluded` for values that describe the newest beacon
 *     itself (`last_trigger`, `last_activity_at`) or the current snapshot
 *     (`steps_total`, `questions_total`).
 *   - `responses` takes the newer array UNLESS that would replace a populated
 *     transcript with an empty one. The contract says every beacon carries the
 *     full question set; this guards the one violation that would destroy the
 *     most valuable data on the row.
 *
 * Note: because `answered_count` uses GREATEST while `responses` takes the
 * newer array, a visitor who clears an answer leaves the count one higher than
 * the array. That is a cosmetic edge case, and preferable to a zeroing beacon
 * wiping real progress.
 *
 * Acknowledgement: `acknowledged_at`/`acknowledged_by` reset to NULL when
 * status advances, when results-page feedback lands, or when the contact
 * gains details. A reviewed row that gains new signal (completed -> captured,
 * a vote/comment on the result, a name or company) must re-flag as unread;
 * any other beacon leaves the acknowledgement alone.
 *
 * Feedback columns use COALESCE like the lead block, so a later beacon that
 * omits feedback never wipes it. A re-vote or re-sent comment carries a
 * non-null value and replaces the earlier one.
 *
 * Contact submissions run through the same path. They are one-shot with a
 * unique `submissionId`, so they never conflict and every rule above is a
 * no-op for them.
 */
type UpsertFormSubmissionResult = {
  id: string
  kind: 'audit' | 'contact' | 'subscribe'
  status: string
  /** True on first insert; false when an existing row was updated. */
  inserted: boolean
}

/**
 * Returns null when the upsert was a no-op (a stale beacon rejected by
 * `setWhere`, or a tombstoned session). `inserted` distinguishes the first
 * beacon of a session from a later update via Postgres's `xmax = 0`
 * (a freshly inserted tuple has no updating transaction id).
 */
/**
 * True when the incoming row brings a name, company or note that is new or
 * different. The marketing audit captures an email alone and sends these in a
 * later push; progress beacons carry no contact, so they never match. Blank
 * and whitespace count as absent on both sides.
 */
const gainedContactDetails = sql.join(
  [
    [sql`excluded.contact_name`, formSubmissions.contactName],
    [sql`excluded.contact_company`, formSubmissions.contactCompany],
    [sql`excluded.message`, formSubmissions.message],
  ].map(
    ([incoming, stored]) =>
      sql`(NULLIF(btrim(${incoming}), '') IS NOT NULL AND NULLIF(btrim(${incoming}), '') IS DISTINCT FROM NULLIF(btrim(${stored}), ''))`
  ),
  sql` OR `
)

export async function upsertFormSubmission(
  row: NewFormSubmission
): Promise<UpsertFormSubmissionResult | null> {
  const [result] = await db
    .insert(formSubmissions)
    .values(row)
    .onConflictDoUpdate({
      target: formSubmissions.sessionKey,
      set: {
        status: sql`GREATEST(${formSubmissions.status}, excluded.status)`,
        lastTrigger: sql`excluded.last_trigger`,
        // GREATEST rather than wholesale: the gate below lets an older
        // payload through when it advances status, and that must not wind
        // the activity clock back.
        lastActivityAt: sql`GREATEST(${formSubmissions.lastActivityAt}, excluded.last_activity_at)`,
        completedAt: sql`COALESCE(${formSubmissions.completedAt}, excluded.completed_at)`,
        capturedAt: sql`COALESCE(${formSubmissions.capturedAt}, excluded.captured_at)`,
        durationMs: sql`GREATEST(${formSubmissions.durationMs}, excluded.duration_ms)`,

        furthestStepIndex: sql`GREATEST(${formSubmissions.furthestStepIndex}, excluded.furthest_step_index)`,
        stepsTotal: sql`excluded.steps_total`,
        answeredCount: sql`GREATEST(${formSubmissions.answeredCount}, excluded.answered_count)`,
        questionsTotal: sql`excluded.questions_total`,
        percentComplete: sql`GREATEST(${formSubmissions.percentComplete}, excluded.percent_complete)`,

        responses: sql`
          CASE
            WHEN jsonb_array_length(COALESCE(excluded.responses, '[]'::jsonb)) > 0
              THEN excluded.responses
            ELSE ${formSubmissions.responses}
          END
        `,
        result: sql`COALESCE(excluded.result, ${formSubmissions.result})`,
        phaseId: sql`COALESCE(excluded.phase_id, ${formSubmissions.phaseId})`,
        topServiceId: sql`COALESCE(excluded.top_service_id, ${formSubmissions.topServiceId})`,

        contactName: sql`COALESCE(excluded.contact_name, ${formSubmissions.contactName})`,
        contactEmail: sql`COALESCE(excluded.contact_email, ${formSubmissions.contactEmail})`,
        contactCompany: sql`COALESCE(excluded.contact_company, ${formSubmissions.contactCompany})`,
        contactWebsite: sql`COALESCE(excluded.contact_website, ${formSubmissions.contactWebsite})`,
        subject: sql`COALESCE(excluded.subject, ${formSubmissions.subject})`,
        message: sql`COALESCE(excluded.message, ${formSubmissions.message})`,
        marketingConsent: sql`COALESCE(excluded.marketing_consent, ${formSubmissions.marketingConsent})`,
        heardFrom: sql`COALESCE(excluded.heard_from, ${formSubmissions.heardFrom})`,

        feedbackHelpful: sql`COALESCE(excluded.feedback_helpful, ${formSubmissions.feedbackHelpful})`,
        feedbackComment: sql`COALESCE(excluded.feedback_comment, ${formSubmissions.feedbackComment})`,
        feedbackAt: sql`COALESCE(excluded.feedback_at, ${formSubmissions.feedbackAt})`,

        // Acknowledgement resets when status advances, feedback lands, or the
        // contact gains details: a reviewed row that gains new signal must
        // re-flag as unread. Status can only advance (GREATEST above), so a
        // strict > comparison is exactly "advanced". Feedback is "new" when
        // the beacon's submit time is later than what is stored (or nothing
        // is stored yet).
        acknowledgedAt: sql`
          CASE
            -- A Lead stays a Lead, and spam someone marked stays theirs:
            -- the acknowledgement names who made the call.
            WHEN ${formSubmissions.leadId} IS NOT NULL
              OR ${formSubmissions.spamReason} = 'marked'
              THEN ${formSubmissions.acknowledgedAt}
            WHEN excluded.status > ${formSubmissions.status}
              OR excluded.feedback_at > COALESCE(${formSubmissions.feedbackAt}, '-infinity'::timestamptz)
              OR ${gainedContactDetails}
              THEN NULL
            ELSE ${formSubmissions.acknowledgedAt}
          END
        `,
        acknowledgedBy: sql`
          CASE
            -- A Lead stays a Lead, and spam someone marked stays theirs:
            -- the acknowledgement names who made the call.
            WHEN ${formSubmissions.leadId} IS NOT NULL
              OR ${formSubmissions.spamReason} = 'marked'
              THEN ${formSubmissions.acknowledgedBy}
            WHEN excluded.status > ${formSubmissions.status}
              OR excluded.feedback_at > COALESCE(${formSubmissions.feedbackAt}, '-infinity'::timestamptz)
              OR ${gainedContactDetails}
              THEN NULL
            ELSE ${formSubmissions.acknowledgedBy}
          END
        `,

        posthogDistinctId: sql`COALESCE(excluded.posthog_distinct_id, ${formSubmissions.posthogDistinctId})`,
        posthogSessionId: sql`COALESCE(excluded.posthog_session_id, ${formSubmissions.posthogSessionId})`,
        posthogReplayUrl: sql`COALESCE(excluded.posthog_replay_url, ${formSubmissions.posthogReplayUrl})`,

        utmSource: sql`COALESCE(excluded.utm_source, ${formSubmissions.utmSource})`,
        utmMedium: sql`COALESCE(excluded.utm_medium, ${formSubmissions.utmMedium})`,
        utmCampaign: sql`COALESCE(excluded.utm_campaign, ${formSubmissions.utmCampaign})`,
        utmTerm: sql`COALESCE(excluded.utm_term, ${formSubmissions.utmTerm})`,
        utmContent: sql`COALESCE(excluded.utm_content, ${formSubmissions.utmContent})`,
        gclid: sql`COALESCE(excluded.gclid, ${formSubmissions.gclid})`,
        referrer: sql`COALESCE(excluded.referrer, ${formSubmissions.referrer})`,
        landingPath: sql`COALESCE(excluded.landing_path, ${formSubmissions.landingPath})`,

        viewport: sql`COALESCE(excluded.viewport, ${formSubmissions.viewport})`,
        screenWidth: sql`COALESCE(excluded.screen_width, ${formSubmissions.screenWidth})`,
        timezone: sql`COALESCE(excluded.timezone, ${formSubmissions.timezone})`,
        language: sql`COALESCE(excluded.language, ${formSubmissions.language})`,
        userAgent: sql`COALESCE(excluded.user_agent, ${formSubmissions.userAgent})`,

        // The latest push decides. Only a contact submission carries a
        // verdict, and a replay of one is the visitor resending it (often
        // edited), so the flag follows the message that is now stored. The
        // email claim refuses a flagged row, so the two always agree. A
        // person's call stands, though: a Lead is never spam, and a row
        // someone marked as spam stays spam.
        spamReason: sql`
          CASE
            WHEN ${formSubmissions.leadId} IS NOT NULL
              OR ${formSubmissions.spamReason} = 'marked'
              THEN ${formSubmissions.spamReason}
            ELSE excluded.spam_reason
          END
        `,

        // First request wins and is never cleared: a later beacon without
        // `deliver` must not cancel an email the retry sweep still owes.
        deliveryRequestedAt: sql`COALESCE(${formSubmissions.deliveryRequestedAt}, excluded.delivery_requested_at)`,

        updatedAt: sql`timezone('utc'::text, now())`,
      },
      // Rule 2: a beacon older than what we already stored is a no-op. The
      // route still returns 200 — discarding it is the expected outcome.
      // A status ADVANCE is never stale, whatever its timestamp: the captured
      // push carries the lead and the delivery request, and a progress beacon
      // that happened to be stamped later must not be able to discard it.
      // Tombstones (destroyed_at set) additionally reject EVERY beacon: the
      // PII-stripped row keeps the session_key occupied precisely so a late
      // beacon can't repopulate or resurrect a permanently deleted session.
      setWhere: sql`(excluded.last_activity_at >= ${formSubmissions.lastActivityAt} OR excluded.status > ${formSubmissions.status}) AND ${formSubmissions.destroyedAt} IS NULL`,
    })
    .returning({
      id: formSubmissions.id,
      kind: formSubmissions.kind,
      status: formSubmissions.status,
      inserted: sql<boolean>`(xmax = 0)`,
    })

  return result ?? null
}

// Each allowlisted sort field maps to its ORDER BY expressions — offset
// pagination needs no cursor descriptors. Empty values
// (no name, no company, not archived) sort last either way; the newest
// activity breaks ties. `source` is sorted in memory (see below).
type SqlSortField = Exclude<SubmissionSortField, 'source'>
const SORT_EXPRESSIONS: Record<SqlSortField, (dir: 'asc' | 'desc') => SQL[]> = {
  received: dir => [sql`${formSubmissions.lastActivityAt} ${sqlDir(dir)}`],
  form: dir => [sql`${formSubmissions.kind} ${sqlDir(dir)}`],
  contact: dir => [
    sql`lower(coalesce(nullif(trim(${formSubmissions.contactName}), ''), nullif(trim(${formSubmissions.contactEmail}), ''))) ${sqlDir(dir)} nulls last`,
  ],
  company: dir => [
    sql`lower(nullif(trim(${formSubmissions.contactCompany}), '')) ${sqlDir(dir)} nulls last`,
  ],
  // The badge (status, in its workflow order), then the detail beside it:
  // a contact form's subject, an audit's phase, then how far it got.
  outcome: dir => [
    sql`${formSubmissions.status} ${sqlDir(dir)}`,
    sql`lower(coalesce(nullif(trim(${formSubmissions.subject}), ''), nullif(${formSubmissions.result}->>'phaseName', ''), nullif(${formSubmissions.phaseId}, ''))) ${sqlDir(dir)} nulls last`,
    sql`${formSubmissions.percentComplete} ${sqlDir(dir)} nulls last`,
  ],
  // The State column's order (New, Lead, Closed, Spam), the same rules as
  // `submissionRowState`; a row with no state sorts last either way.
  state: dir => [
    sql`CASE
      WHEN ${formSubmissions.spamReason} IS NOT NULL THEN 3
      WHEN ${formSubmissions.leadId} IS NOT NULL THEN 1
      WHEN ${formSubmissions.acknowledgedAt} IS NOT NULL THEN 2
      WHEN ${newPredicate} THEN 0
    END ${sqlDir(dir)} nulls last`,
  ],
  archived: dir => [
    sql`${formSubmissions.deletedAt} ${sqlDir(dir)} nulls last`,
  ],
}

function sqlDir(dir: 'asc' | 'desc') {
  return dir === 'asc' ? sql.raw('asc') : sql.raw('desc')
}

export async function listFormSubmissions({
  offset,
  limit,
  sort = DEFAULT_SUBMISSIONS_SORT,
  ...filters
}: FormSubmissionFilters & {
  offset: number
  limit: number
  sort?: ParsedSort<SubmissionSortField>
}): Promise<FormSubmission[]> {
  if (sort.field === 'source') {
    return listBySource({ offset, limit, direction: sort.direction, filters })
  }
  const direction = sort.direction === 'asc' ? asc : desc

  return (
    db
      .select()
      .from(formSubmissions)
      .where(buildFilters(filters))
      // The newest activity, then the id, break ties, so offset pages stay
      // stable when values collide.
      .orderBy(
        ...SORT_EXPRESSIONS[sort.field](sort.direction),
        desc(formSubmissions.lastActivityAt),
        direction(formSubmissions.id)
      )
      .limit(limit)
      .offset(offset)
  )
}

/**
 * The Source column is worked out in code (describeAttribution, shared with
 * the email and the sheet), so it can't be sorted in SQL. Reads the
 * matching rows' attribution fields only, sorts them by the channel badge
 * then its detail, and loads the one page it lands on.
 */
async function listBySource({
  offset,
  limit,
  direction,
  filters,
}: {
  offset: number
  limit: number
  direction: 'asc' | 'desc'
  filters: FormSubmissionFilters
}): Promise<FormSubmission[]> {
  const rows = await db
    .select({
      id: formSubmissions.id,
      utmSource: formSubmissions.utmSource,
      utmMedium: formSubmissions.utmMedium,
      utmCampaign: formSubmissions.utmCampaign,
      utmTerm: formSubmissions.utmTerm,
      gclid: formSubmissions.gclid,
      referrer: formSubmissions.referrer,
    })
    .from(formSubmissions)
    .where(buildFilters(filters))
    // Arrival order breaks ties: newest activity first.
    .orderBy(desc(formSubmissions.lastActivityAt), desc(formSubmissions.id))
  const ids = sortRows(
    rows,
    row => {
      const source = describeAttribution(row)
      return `${ATTRIBUTION_CHANNEL_LABELS[source.channel]} ${source.detail ?? ''}`
    },
    direction
  )
    .slice(offset, offset + limit)
    .map(row => row.id)
  if (!ids.length) return []
  const page = await db
    .select()
    .from(formSubmissions)
    .where(inArray(formSubmissions.id, ids))
  const byId = new Map(page.map(row => [row.id, row]))
  return ids.flatMap(id => byId.get(id) ?? [])
}

/**
 * The New count in the sidebar (`newPredicate`). Served by the partial
 * index idx_form_submissions_unread (deleted_at IS NULL AND
 * acknowledged_at IS NULL), which covers the kind/status residual filter.
 */
export async function countUnacknowledgedFormSubmissions() {
  const [row] = await db
    .select({ value: count() })
    .from(formSubmissions)
    .where(and(isNull(formSubmissions.deletedAt), newPredicate))

  return row?.value ?? 0
}

export async function countFormSubmissions(filters: FormSubmissionFilters) {
  const [row] = await db
    .select({ value: count() })
    .from(formSubmissions)
    .where(buildFilters(filters))

  return row?.value ?? 0
}

/**
 * Cron sweep (/api/cron/abandon-stale-submissions): audits stuck at
 * `in_progress` whose last beacon is older than the cutoff flip to
 * `abandoned`. The client-side abandoned beacon rides `pagehide` and is
 * inherently lossy (killed tabs, mobile backgrounding, network loss), so
 * stale rows are expected, not exceptional.
 *
 * Race-free against late beacons by the same enum-rank rules as
 * `upsertFormSubmission`: `abandoned` outranks `in_progress` but sits below
 * `completed`/`captured`, so a delayed genuine beacon still advances the row
 * past this sweep, and a stale `in_progress` beacon can't regress it.
 *
 * `last_trigger: 'timeout'` distinguishes swept rows from beacon-reported
 * abandons in diagnostics. Deliberately does NOT touch `last_activity_at`
 * (the client-side beacon ordering key) or acknowledgement (in_progress rows
 * never flag).
 */
export async function abandonStaleFormSubmissions(cutoffHours: number) {
  const rows = await db
    .update(formSubmissions)
    .set({
      status: 'abandoned',
      lastTrigger: 'timeout',
      updatedAt: sql`timezone('utc'::text, now())`,
    })
    .where(
      and(
        eq(formSubmissions.kind, 'audit'),
        eq(formSubmissions.status, 'in_progress'),
        isNull(formSubmissions.deletedAt),
        isNull(formSubmissions.destroyedAt),
        sql`${formSubmissions.lastActivityAt} < timezone('utc'::text, now()) - make_interval(hours => ${cutoffHours})`
      )
    )
    .returning({ id: formSubmissions.id })

  return rows.length
}

/**
 * Idempotent: only sets acknowledgement if not already acknowledged, so a
 * double-click or two admins racing never overwrites the first reviewer.
 *
 * `expectedLastActivityAt` is the version token the admin actually SAW: if
 * a beacon advanced the row between render and click (the re-flag case),
 * the UPDATE misses and the caller surfaces "changed since you viewed it"
 * instead of marking never-reviewed data as acknowledged.
 *
 * Returns the updated row, or null when nothing changed — callers
 * distinguish already-acknowledged from stale-version by re-fetching.
 */
export async function acknowledgeFormSubmission(
  id: string,
  userId: string,
  expectedLastActivityAt: string
) {
  const [row] = await db
    .update(formSubmissions)
    .set({
      acknowledgedAt: sql`timezone('utc'::text, now())`,
      acknowledgedBy: userId,
      updatedAt: sql`timezone('utc'::text, now())`,
    })
    .where(
      and(
        eq(formSubmissions.id, id),
        isNull(formSubmissions.deletedAt),
        isNull(formSubmissions.acknowledgedAt),
        eq(formSubmissions.lastActivityAt, expectedLastActivityAt)
      )
    )
    .returning()

  return row ?? null
}

/**
 * Direction-guarded and idempotent like `acknowledgeFormSubmission`: archive
 * only touches active rows, restore only archived rows, so double-clicks and
 * racing admins produce exactly one state change. Returns the updated row or
 * null when nothing changed.
 */
export async function setFormSubmissionArchived(id: string, archived: boolean) {
  const [row] = await db
    .update(formSubmissions)
    .set({
      deletedAt: archived ? sql`timezone('utc'::text, now())` : null,
      updatedAt: sql`timezone('utc'::text, now())`,
    })
    .where(
      and(
        eq(formSubmissions.id, id),
        // Tombstones are terminal — they can be neither archived nor
        // restored.
        isNull(formSubmissions.destroyedAt),
        archived
          ? isNull(formSubmissions.deletedAt)
          : isNotNull(formSubmissions.deletedAt)
      )
    )
    .returning()

  return row ?? null
}

/**
 * Reverse of `acknowledgeFormSubmission`, same idempotency contract: only
 * clears acknowledgement when one exists on an active row.
 */
export async function unacknowledgeFormSubmission(id: string) {
  const [row] = await db
    .update(formSubmissions)
    .set({
      acknowledgedAt: null,
      acknowledgedBy: null,
      updatedAt: sql`timezone('utc'::text, now())`,
    })
    .where(
      and(
        eq(formSubmissions.id, id),
        isNull(formSubmissions.deletedAt),
        isNotNull(formSubmissions.acknowledgedAt),
        // A Lead or a spam row has no Reopen.
        isNull(formSubmissions.leadId),
        isNull(formSubmissions.spamReason)
      )
    )
    .returning()

  return row ?? null
}

export async function getFormSubmissionById(
  id: string,
  { includeArchived = false }: { includeArchived?: boolean } = {}
) {
  const [row] = await db
    .select()
    .from(formSubmissions)
    .where(
      and(
        eq(formSubmissions.id, id),
        includeArchived ? undefined : isNull(formSubmissions.deletedAt)
      )
    )
    .limit(1)

  return row ?? null
}

/**
 * Mark an active row as spam by hand, or clear the flag ("Not spam").
 * Direction-guarded like `setFormSubmissionArchived`: marking only touches a
 * row that isn't spam, clearing only one that is, so double-clicks change
 * state once. Clearing also clears acknowledgement, so a real lead the
 * checks caught flags as unacknowledged like any new submission, and asks
 * for the emails it never got (contact rows still inside the retry window
 * only: a notification days late is not worth sending, the same rule as the
 * retry sweep). Returns the updated row, or null when nothing changed.
 */
export async function setFormSubmissionSpam(
  id: string,
  spam: boolean,
  userId: string
) {
  const [row] = await db
    .update(formSubmissions)
    .set(
      spam
        ? {
            spamReason: 'marked',
            // Who marked it, shown beside the Spam state.
            acknowledgedAt: sql`timezone('utc'::text, now())`,
            acknowledgedBy: userId,
            updatedAt: sql`timezone('utc'::text, now())`,
          }
        : {
            spamReason: null,
            acknowledgedAt: null,
            acknowledgedBy: null,
            deliveryRequestedAt: sql`COALESCE(${formSubmissions.deliveryRequestedAt}, CASE WHEN ${formSubmissions.kind} = 'contact' AND ${formSubmissions.createdAt} > timezone('utc'::text, now()) - make_interval(hours => ${RETRY_MAX_AGE_HOURS}) THEN timezone('utc'::text, now()) END)`,
            updatedAt: sql`timezone('utc'::text, now())`,
          }
    )
    .where(
      and(
        eq(formSubmissions.id, id),
        isNull(formSubmissions.deletedAt),
        isNull(formSubmissions.destroyedAt),
        spam
          ? and(
              isNull(formSubmissions.spamReason),
              // A Lead is past spam.
              isNull(formSubmissions.leadId)
            )
          : isNotNull(formSubmissions.spamReason)
      )
    )
    .returning()

  return row ?? null
}

/**
 * Turn into lead: links the new lead and records who made it, in the lead's
 * own transaction. Only a live submission that is not spam and not already a
 * lead is linked; returns false otherwise, so the caller rolls the lead back.
 */
export async function linkFormSubmissionLead(
  tx: DbTx,
  { id, leadId, userId }: { id: string; leadId: string; userId: string }
): Promise<boolean> {
  const rows = await tx
    .update(formSubmissions)
    .set({
      leadId,
      acknowledgedAt: sql`timezone('utc'::text, now())`,
      acknowledgedBy: userId,
      updatedAt: sql`timezone('utc'::text, now())`,
    })
    .where(
      and(
        eq(formSubmissions.id, id),
        isNull(formSubmissions.deletedAt),
        isNull(formSubmissions.destroyedAt),
        isNull(formSubmissions.spamReason),
        isNull(formSubmissions.leadId)
      )
    )
    .returning({ id: formSubmissions.id })
  return rows.length > 0
}

/**
 * Who handled each submission (closed it, made its lead, marked it as spam)
 * and the leads they turned into, archived ones included, for a page of rows.
 */
export async function getFormSubmissionHandlers(
  userIds: string[],
  leadIds: string[]
): Promise<{
  people: Map<string, { name: string | null; hasPhoto: boolean }>
  leads: Map<string, SubmissionLeadSummary>
}> {
  const [people, leadRows] = await Promise.all([
    userIds.length
      ? db
          .select({
            id: users.id,
            name: personNameSql,
            hasPhoto: sql<boolean>`${personAvatarSql} is not null`,
          })
          .from(users)
          .where(inArray(users.id, userIds))
      : [],
    leadIds.length
      ? db
          .select({
            id: leads.id,
            contactName: contacts.name,
            contactEmail: contacts.email,
            status: leads.status,
            deletedAt: leads.deletedAt,
            assigneeName: personNameSql,
          })
          .from(leads)
          .innerJoin(contacts, eq(contacts.id, leads.contactId))
          .leftJoin(users, eq(users.id, leads.assigneeId))
          .where(inArray(leads.id, leadIds))
      : [],
  ])
  return {
    people: new Map(
      people.map(row => [row.id, { name: row.name, hasPhoto: row.hasPhoto }])
    ),
    leads: new Map(
      leadRows.map(row => [
        row.id,
        {
          id: row.id,
          contactName: row.contactName?.trim() || row.contactEmail || 'Lead',
          status: row.status,
          assigneeName: row.assigneeName,
          archived: row.deletedAt !== null,
        },
      ])
    ),
  }
}

/**
 * What Turn into lead must know before it trusts a visitor's details: is
 * the email already a person (archived ones too, as the lead save matches
 * them), and does the typed company name the staff company.
 */
export async function findSubmissionLeadMatches(
  email: string | null,
  company: string | null
): Promise<{ knownPerson: boolean; staffCompany: boolean }> {
  const [person] = email
    ? await db
        .select({ id: contacts.id })
        .from(contacts)
        .where(sql`lower(${contacts.email}) = lower(${email})`)
        .limit(1)
    : []
  const [staff] = company
    ? await db
        .select({ id: companies.id })
        .from(companies)
        .where(
          and(
            eq(companies.isStaff, true),
            sql`lower(${companies.name}) = lower(${company})`
          )
        )
        .limit(1)
    : []
  return { knownPerson: Boolean(person), staffCompany: Boolean(staff) }
}

/** The submissions a lead was made from, for its record cards. */
export async function listFormSubmissionsForLead(leadId: string) {
  return db
    .select({
      id: formSubmissions.id,
      kind: formSubmissions.kind,
      subject: formSubmissions.subject,
      receivedAt: formSubmissions.lastActivityAt,
      archived: sql<boolean>`${formSubmissions.deletedAt} is not null`,
    })
    .from(formSubmissions)
    .where(eq(formSubmissions.leadId, leadId))
    .orderBy(desc(formSubmissions.lastActivityAt))
}
