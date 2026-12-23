# Managed services: report review flow

Built on `feat/ms-carry-forward` (uncommitted). Migration `0149_ms_review_flow`.

Note: the live grade uses every Open and Fixed in production finding on the contract, not only the latest report's. Scans can be incremental and don't report unchanged files again, so the latest report alone under-grades.

## Problem

- A decision on a finding only changes reports from the next run on. Accepting every red finding leaves the contract red until another run, so the landing page can't show which contracts are red right now.
- Marking something Resolved is a claim, not a fact. Nothing shows that a fix is in progress but not yet confirmed in production.
- The findings list is the only place to work, and it's daunting: every finding ever seen, in one list.

## Decisions

1. **Reports have a state.** Only full reports have one; runs over fewer areas stay as they are.

   | State     | Meaning                                                               |
   | --------- | --------------------------------------------------------------------- |
   | Running   | The run is in progress.                                               |
   | New       | The latest report, with findings to review, before anyone started.    |
   | In review | The latest report, with open findings that have no decision yet.      |
   | Reviewed  | The latest report, with every open finding decided or in remediation. |
   | Stale     | A newer report exists. Grade and findings frozen as a record.         |

   (Failed stays as it is.)

2. **The latest report's grade is live.** It's recalculated from findings' current statuses, so a decision changes it immediately. Stale reports keep the grade they had.

3. **Two kinds of decision.**

   | Kind        | Statuses                           | Who closes it                                          | In the grade?                     |
   | ----------- | ---------------------------------- | ------------------------------------------------------ | --------------------------------- |
   | Judged      | Accepted risk, False positive      | A person, final                                        | No, from the moment it's decided  |
   | Remediation | Fixed in production, then Resolved | A person sets Fixed in production; a run sets Resolved | Yes, until a run confirms the fix |
   - New status **Fixed in production**: being fixed, not yet confirmed.
   - **Resolved** is normally set by a run that covers the finding (its area and source) and no longer finds it: verified in production. A person can't choose it.
   - The contract shows remediation at a glance, e.g. "Red, 2 fixes pending".

4. **The review queue is every open, undecided finding on the contract**, not just the latest report's. A finding the latest run didn't see is marked "Not in latest report", so nothing falls through.

5. **Flagged (unconfirmed) items count** toward Reviewed, the same as confirmed findings. Triage and memories should make them rarer over time.

6. **Start review.** A New report has a Start review button that moves it to In review and records who picked it up. A person deciding any finding after the report finished does the same, so nobody has to remember the button.

## How it works

### Report state (derived, not stored)

- Running / Failed: from the run's status.
- Stale: a newer completed full report exists for the contract.
- New / In review / Reviewed: the latest report. Reviewed when the contract has no finding with status Open. Otherwise New until a review starts (`managed_service_runs.review_started_at`, set by Start review, or a person's decision on any finding after the report completed), then In review.

### Live grade

- Per area (Code, Intrusion, Health), as `msAreaSummaries` (`lib/managed-services/areas.ts`) does today, but skipping findings whose current status is Accepted risk, False positive, Not reproduced or Resolved. Fixed in production still counts.
- One severity rule (`msSeverityRating`): red, critical and high are Red, low is Green, anything else Yellow. An area that couldn't reach a service is Yellow.
- Applies to the latest report's page and the landing page. Each report saves its grade per area when its results land (`managed_service_runs.area_grades`, `lib/queries/managed-services/run-grades.ts`): the live grade at that moment, the findings that counted, and the runner's own rating for reference. The reports list and stale reports show the saved grade and never regrade; reports from before it were backfilled by `apps/internal/scripts/backfill-ms-area-grades.ts`.

### Remediation

- Fixed in production: chosen by a person in the finding sheet. A PR link is optional; a note is optional.
- Resolved by runs: on ingest, a Fixed in production finding not found by the next run covering it becomes Resolved, with the note "Confirmed fixed: the next scan didn't find it."
- Seen again while Fixed in production: stays Fixed in production, with a note that the fix isn't live yet.
- No Verify now button (removed Dec 2026): a fix is confirmed by the next scheduled report.

### Review queue

- The latest report shows its review queue: open, undecided findings, newest first, with "Not in latest report" where it applies.
- The Findings tab stays as the full history and search.

## Changes

**Database**

- Add `FIXED_IN_PRODUCTION` to `managed_service_finding_status`. Additive migration.

**Portal**

- Report state helper (pure, tested) and badge on the Reports list and run sheet.
- Live grade: a variant of `msAreaSummaries` that takes finding statuses; used on the landing page and the latest report.
- Finding sheet: decision options are Open, Fixed in production, Accepted risk, False positive. Resolved and Not reproduced appear only when a scan set them.
- Ingest (`run-ingest.ts`, `finding-carry.ts`): Fixed in production becomes Resolved when a covering run doesn't find it.
- Review queue on the latest report.
- Landing page: live grade, "N fixes pending", "N to review".

**Runner**

- None required. Fixed in production isn't sent as decided, so runs keep checking it.

## Settled

- Only scans set Resolved. Fixed in production is the person's action.
- "Supabase couldn't be reached" is a fact about a run, not a memory. Show it only when it happens ("Code: yellow, Supabase couldn't be reached"). Check whether the run's stored result already says so; if not, the runner adds it.
- Resolved means fixed. Existing Resolved findings stay as they are.
- Fixed in production becomes Resolved after the next run covering it doesn't find it.

## Out of scope

- Client weekly or monthly report.
- Memory MCP route and agent-proposed memories.

## Later changes

- Accepted risk expiry is per contract (`managed_service_configs.accepted_risk_days`, default 90), set in Setup → Findings. A finding can override it with its own review date (Review on, in the finding sheet when Accepted risk is picked; `managed_service_findings.risk_expires_on`, migration `0151_ms_risk_expires_on`). Empty uses the contract's days; reopening the finding clears it.
- Reports page: State filter, and a ? on the State column explaining each state.

## Areas (migration `0150_ms_areas`)

Runs and schedules pick **areas**, not runner jobs: Code (code scan, GitHub activity, deploy and access changes), Intrusion and Health. All three is a full report, with the coordinator's combined report. The runner (`pts-managed-services`) runs one workflow over the areas asked for and collects the logs once for the areas that read them.

- **Code scan depth.** Each schedule, and each one-off run, picks Changed files (only files changed since the last scan are reviewed; checks and advisories still cover everything) or Full codebase. The portal sends the last run's `head_shas` as `since`.
- **Stored values.** A run's `kind` is `full_report` or its areas joined with `+` (`code`, `health+intrusion`); `areas` and `code_scan` hold the rest. Schedules store areas in `kinds` and the depth in `code_scan`. Rows from before areas keep job names; `lib/managed-services/run-areas.ts` maps them on read (a status-only schedule becomes a changed-files code check, so it doesn't turn into a daily full scan).
- **Coverage.** A run covers a finding when it ran the finding's area and read its source (the runner lists each area's `sources`). A changed-files scan doesn't cover judged scan findings in files it didn't re-read, so they don't count a miss.
- **Findings** show their source (Code scan, GitHub activity, Vercel, Supabase, PostHog) instead of the job that found them.
