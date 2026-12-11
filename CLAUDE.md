# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Monorepo Structure

This is a **Turborepo monorepo** using npm workspaces.

```
place-to-stand-portal/
├── apps/
│   ├── internal/          # Internal portal (Next.js, deployed to Vercel, port 3000)
│   │   ├── app/           # Next.js App Router routes
│   │   ├── components/    # React components
│   │   ├── hooks/         # Custom React hooks
│   │   ├── lib/           # Business logic, data layer, utilities
│   │   ├── styles/        # Global CSS
│   │   └── public/        # Static assets
│   └── client/            # Client portal (Next.js, deployed to Vercel, port 3001)
│       ├── app/           # Next.js App Router routes
│       ├── components/    # React components
│       ├── lib/           # Auth, data fetching, utilities
│       └── styles/        # Global CSS
├── packages/
│   ├── db/                # Shared database schema and migrations (@pts/db)
│   ├── github/            # GitHub App auth and API utilities (@pts/github)
│   ├── ui/                # Components + Tailwind theme, published to npm as @placetostand/ui
│   ├── portal-ui/         # Our portals' own UI layer: brand, sign-in shell, status/entity colours (@pts/portal-ui)
│   └── cli/               # `pts` admin CLI, consumes /api/cli/v1 (@pts/cli, not published)
├── supabase/              # Supabase config (stays at root)
├── turbo.json             # Build orchestration
├── tsconfig.base.json     # Shared TypeScript config
└── package.json           # Workspace root
```

The two main apps are `apps/internal/` (internal portal) and `apps/client/` (client portal). Unqualified paths like `lib/`, `app/`, `components/` refer to directories inside `apps/internal/` unless stated otherwise. Shared database schema, GitHub utilities, and the admin CLI live in `packages/`.

## Commands

### Development (from repo root)

- `npm run dev` - Start all apps via Turbo
- `npm run build` - Build all apps via Turbo
- `npm run lint` - Lint all apps via Turbo
- `npm run type-check` - Type-check all apps via Turbo
- `npm run cli:link` - Build the `pts` CLI and link it onto your PATH (see `packages/cli/README.md`)
- `npm run knip` - Find unused files, exports and dependencies (config in `knip.json`)
- `npm run test:e2e:seed` - Wipe the LOCAL database and load made-up data (`e2e/seed/`); the browser tests (`E2E_WRITES=1 npm run test:e2e`) run on it
- `npx changeset` - Describe a change to a published package (`@placetostand/*`); releases go out through `.github/workflows/release.yml` (see `docs/packages.md`)
- `npm run design-tokens` - Regenerate `docs/design-system/tokens.json` from the theme sources (`npm run lint` checks it)

### CI and pre-commit

- **CI** (`.github/workflows/ci.yml`) runs three jobs side by side on every pull request and on pushes to `main`, on the Node version in `.nvmrc`: **lint** (`npm run format:check`, oxfmt on the whole repo in under a second, `npm run format` fixes it; then `npm run lint`), **types** (`npm run type-check`, `npm run test`) and **build** (`npm run build`). Each restores `node_modules` from the cache (`.github/actions/setup`, keyed on `package-lock.json` and `.nvmrc`; `npm ci` only on a miss) and Turborepo's cache, so a workspace whose files haven't changed replays its last result; the build job restores Next's `.next/cache`, and skips Next's own type-check pass (`CI_SKIP_BUILD_TYPECHECK`) because the types job runs it. Turborepo's remote cache switches on once the repo has a `TURBO_TOKEN` secret and `TURBO_TEAM` variable. CI needs no other secrets: the build gets placeholder env that satisfies both apps' `lib/env.server.ts` schemas. A new required env var must get a placeholder there too.
- **PR checks** (`.github/workflows/pr-checks.yml`, scripts in `scripts/pr-checks/`; their own workflow so editing a PR description re-runs only them): **Changelog**, a PR that changes `apps/`, `packages/ui` or `packages/portal-ui` adds a new `- **Area:** change` line to `apps/internal/CHANGELOG.md` or has a line `Changelog: none` in its description (the usual case: only changes to how people use the portal get a line, see **What's new** below); **Prod migration**, a PR that adds or changes a migration fails until its description has a line `Prod migration: done`, added after `db:migrate:prod` exits 0; **Changeset**, a PR that changes a published package (`scripts/published-packages.mjs`) adds a changeset naming it (`npx changeset`) or has a line `Changeset: none`, and the "Release packages" PR is exempt; **Made-up data**, every tracked text file is checked against the `REAL_NAMES` repo secret (one real client, person, email or domain per line, kept out of the repo so it isn't published), printing only the file, line and entry number. Use full names on that list: a bare first name also matches an old migration comment, and migrations are never edited.
- **Pre-commit** (lefthook → `lefthook.yml`, installed by `npm install` through the `prepare` script, `scripts/install-git-hooks.mjs`) runs `pts-lint --fix` and `oxfmt` on the staged files only, so it stays fast; type-check and build are left to CI.
- **Lint is Oxlint**, configured in one shared place: `packages/lint-config` (`base.mjs` for packages, `next.mjs` for both apps, custom `pts/*` rules in `rules/`). Change rules there, not in an app. The configs are written in ESLint's flat format and `to-oxlint.mjs` turns them into each workspace's `oxlint.config.mjs`. Rules Oxlint implements identically run natively (type-aware ones on TypeScript 7 through `oxlint-tsgolint`); the rest run from their original ESLint plugins as Oxlint JS plugins under an alias: `ts-js/` (typescript-eslint), `react-compiler/` (eslint-plugin-react-hooks' React Compiler rules), `react-js/`, `next-js/`, `jsx-a11y-js/`. A disable comment names the rule as lint prints it: `// oxlint-disable-next-line ts-js/no-explicit-any -- why`. A stale or misnamed one fails lint. ESLint itself is not run.
- **Lint fails on any problem** (`pts-lint` in every workspace; warnings count as errors). Existing problems are grandfathered in each workspace's `lint-suppressions.json` (ESLint's bulk suppression format, by Oxlint rule id): files already over 300 lines, and old hits of the type-aware rules (`typed()` in `base.mjs`: unawaited or misused promises, deprecated APIs, a switch missing a union member). A new problem fails, and so does a suppression that no longer occurs: after fixing one, run `npm run lint -- --prune-suppressions` in that workspace. Pre-commit runs pts-lint per workspace (`scripts/pre-commit-lint.mjs`) so those lists apply.
- **Formatting is oxfmt** (`.oxfmtrc.json`, migrated from the old Prettier config: same options, Tailwind class sorting through `sortTailwindcss`, ignore list in `ignorePatterns`). Prettier is not installed.
- **Type-check is TypeScript 7** (`tsc7 --noEmit`, from `packages/lint-config/bin/tsc7.mjs`). TypeScript 6 stays installed as `typescript`, because Next.js and typescript-eslint load its JavaScript API; TypeScript 7 is the `typescript-7` package. Both ship a `tsc` binary, so run `tsc7`, never `npx tsc`.

### Development (from `apps/internal/` or `apps/client/`)

- `npm run dev` - Start app with Turbopack (internal: port 3000, client: port 3001)
- `npm run build` - Build app with Turbopack
- `npm start` - Start production server
- `npm run lint` - Run Oxlint (`pts-lint`)
- `npm run type-check` - Run TypeScript compiler checks (no emit)

### Database (Drizzle ORM)

Run these from `apps/internal/`. Ensure `DATABASE_URL` is set in your environment.

- `npm run db:pull` - Introspect database schema into schema file (use sparingly, only when DB is source of truth)
- `npm run db:generate -- --name <change>` - Generate SQL migration from schema edits
- `npm run db:migrate` - Apply migrations to database

**Migration workflow:**

1. Update the schema in `packages/db/src/schema.ts`
2. Run `npm run db:generate -- --name descriptive_label` from `packages/db/`
3. Review generated SQL in `packages/db/drizzle/migrations/`
4. Apply locally with `npm run db:migrate`, then in staging/production
5. **Production: migrate before merging.** A merge to `main` deploys both apps to production immediately (Vercel auto-promotes), so new code must never land before its migration. Run `npm run db:migrate:prod` from `packages/db/` first (it reads `apps/internal/.env.prod`, runs the batch in one transaction and prints the real error on failure), confirm `exit 0`, add the line `Prod migration: done` to the PR description (the Prod migration check fails until it's there), then merge. Migrations must therefore keep the current production code working (additive first, removals in a later release)

The baseline migration (`packages/db/drizzle/migrations/0000_supabase_baseline.sql`) captures existing Supabase schema. Run `npm run db:migrate` once after configuring `DATABASE_URL` to register existing state.

### Turbo Environment Variables

Turbo v2 uses strict mode by default — only env vars listed in `turbo.json` are passed to build tasks. When adding a new server-side env var:

1. Add it to the appropriate app's `lib/env.server.ts` schema (`apps/internal/` or `apps/client/`)
2. Add it to `turbo.json` → `tasks.build.passThroughEnv` (secrets that shouldn't bust cache) or `tasks.build.env` (vars that should invalidate cache)

## Architecture Overview

### Tech Stack

- **Monorepo**: Turborepo with npm workspaces
- **Framework**: Next.js 16 (App Router) with Turbopack
- **Database**: PostgreSQL via Supabase with Drizzle ORM (schema in `packages/db`)
- **Auth**: Supabase Auth with session-based authentication
- **Storage**: Supabase Storage (buckets: `user-avatars`, `task-attachments`)
- **State**: React Server Components + TanStack React Query
- **Styling**: Tailwind CSS v4, Base UI (`@base-ui/react`) wrapped in `@placetostand/ui`, shadcn-style components
- **Analytics**: PostHog (client and server-side)
- **Email**: Resend
- **GitHub Integration**: GitHub App for repo linking (`packages/github`)
- **Vercel / Supabase linking**: staff personal access tokens stored encrypted in `oauth_connections`; provider adapters in `apps/internal/lib/integrations/`, routes under `api/integrations/[provider]/`
- **Mercury**: one company-wide read-only token (`MERCURY_API_TOKEN`, not per person) for the monthly close profit share — month-end balance in `lib/integrations/mercury/`, the split math in `lib/billing/profit-share.ts`; start month, minimum balance and partners are set on Settings → Billing (`business_settings.profit_share_*`, off until set); frozen beside the report in each close snapshot

### Route Organization

**Internal portal** (`apps/internal/app/`):

```
├── (auth)/           # Sign-in, forgot/force-reset password (unauthenticated)
├── (dashboard)/      # Protected routes
│   ├── companies/    # Companies and their billing (archive, activity); /clients/* redirects here
│   ├── people/       # People and their sign-ins (archive, activity); /contacts/* redirects here
│   ├── hour-blocks/  # Prepaid hour block management (archive, activity)
│   ├── invoices/     # Invoicing (archive, activity); products and tax rates are Settings → Billing
│   ├── leads/        # Lead kanban board (board, archive, activity)
│   ├── my/           # Current user's pages (home, tasks)
│   ├── projects/     # Project workspace (tabbed, see below; archive, activity)
│   ├── reports/      # Reports (monthly-close)
│   ├── reference/    # Sidebar Admin → "Reference": one page with tabs (`lib/navigation/reference-tabs.ts`): system health (first), roles & permissions, notifications, emails, PDFs, chat messages (templates, each its own tab), design system. Shows how the portal is set up and whether its queues drain; admin only today. Add a topic as a tab, never a new sidebar item
│   ├── settings/     # Sidebar "Admin": Settings (tabs: business, billing (products, tax rates, profit share), integrations (the agency's services)). A person's own settings are the Account sheet, not here
│   └── submissions/  # Website form submissions
├── (public)/         # Publicly shared pages (e.g. share/invoices/[token])
├── api/              # API routes: v1/, cli/v1/, tasks/, task-comments/, my-tasks/,
│                     #   projects/, contacts/, leads/, invoices/, dashboard/,
│                     #   activity/, uploads/, storage/, public/, auth/,
│                     #   github/, google/,
│                     #   integrations/ (audit-responses, contact-submissions, subscribe-submissions, stripe, github, google, ...)
├── auth/             # Supabase auth callback
└── unauthorized/     # Access denied page
```

**CLI API (`api/cli/v1/`)** — the machine surface consumed by `packages/cli`. Unlike the
cookie-authenticated routes above it authenticates by bearer JWT, so `/api/cli/` is on the
`proxy.ts` allowlist and every route **must** wrap itself in `withCliAuth` (`lib/cli/handler.ts`);
there is no edge-level fallback. Responses are always enveloped (`{ ok, data }`) and camelCase —
do not follow the bare-envelope, snake_case precedent set by `api/v1/`. Adding a resource means a
serializer in `lib/cli/serializers/` plus a thin route; the serializers are the contract agents
hardcode against, so adding a field is safe and renaming one is breaking.

The project workspace is tabbed: `/projects/[clientSlug]/[projectSlug]/{tasks,time-logs,feedback,archive,activity}`, all loaded by `renderProjectTabRoute` (`[projectSlug]/_lib/project-tab-route.tsx`); `/overview` redirects to `tasks` and `/review` (the old name of Archive) to `archive`. The task board lives on the `tasks` tab, and the task sheet opens over it via the `?task=<uuid>` query param — never a route segment (see **Sheet deep links** below). Board links come from `buildBoardPath`, which keeps the board mounted across task selection instead of remounting it the way the retired trailing-segment URLs did.

**Client portal** (`apps/client/app/`):

```
├── (auth)/           # Sign-in, forgot/force-reset password (unauthenticated)
├── (portal)/         # Protected routes (force-dynamic)
│   ├── projects/     # Project detail with GitHub integration ([projectId])
│   └── github/       # GitHub App setup and management
├── api/github/       # GitHub App install, callback, webhook, repos, link
├── onboarding/       # First-time setup wizard
└── unauthorized/     # Access denied page
```

Portal access is read from the `client_portal_access` view: a contact's membership at the client's company with `portal_access` on, a portal user (`contacts.user_id`), and that user not disabled or archived. A sign-in is made in one place: the person sheet's User section ("Can sign in" switch, then Role), saved with the sheet; switching it off disables the sign-in (`users.disabled_at`). Portal access is then switched on per company, by admins, on the company sheet's People section or the person sheet's company cards (same data, same Save rules), and only for someone who can already sign in: neither creates a sign-in.

### Database Schema

**Core tables** (`packages/db/src/schema.ts`):

- `contacts` - People (UI: "People"). The person's name lives here; `contacts.user_id` links their sign-in
- `users` - A person's sign-in: auth id, sign-in email, role (ADMIN, SALES, CLIENT), disabled/archived, onboarding. No name or photo: read them from the person with `personNameSql` / `personAvatarSql` (`@pts/db/names`). Every live user has exactly one live contact; staff are at the "Place To Stand" company
- `companies` - Every business (UI: "Companies"). A company you bill is a client: when it is billed lives in `client_billing_periods` (one row per stretch, by month), read only through the SQL functions behind `@pts/db/client-state` (`isClientCompany()`, `wasClientCompany()`, `billedInMonth()`); `slug` and `state` serve its projects and invoices; `is_staff` marks the agency's own company. Everything billed keys on `company_id`
- `client_billing_periods` - When each company is billed (start and last month). The monthly close counts a client in every month a period covers
- `user_role_terms` - A sign-in's role by month; `users.role` is the role in force today. Payroll uses the role in force for the month (`user_role_as_of`)
- `memberships` - Contact-to-company (title, primary contact, portal access); a contact can be at several companies
- `client_portal_access` - View: who can see which client company in the client portal (`company_id`, `contact_id`, `user_id`)
- `commission_terms` + `commission_term_closers` - The one place commission (origination, closers) is stored, by effective month
- `billing_terms` - The one place a client's billing type (prepaid / net 30) is stored, by effective month; screens show the newest term (`currentBillingTypeSql`), reports the one in force for the period. Read terms only through `@pts/db/terms` (SQL functions `billing_type_as_of`, `commission_term_as_of`; the one default is `DEFAULT_BILLING_TYPE`)
- `projects` - Projects with types: CLIENT (tied to a client company), PERSONAL (individual), INTERNAL (team); status: ONBOARDING → ACTIVE → ON_HOLD → COMPLETED
- `tasks` - Tasks with workflow: ON_DECK → IN_PROGRESS → BLOCKED → DONE, then archived (soft delete via `deletedAt`, not a status value)
- `leads` - Lead pipeline: NEW_OPPORTUNITIES → ACTIVE_OPPORTUNITIES → PROPOSAL_SENT → ON_ICE → CLOSED_WON/CLOSED_LOST/UNQUALIFIED
- `lead_stage_history` - Lead stage transition history
- `time_logs` + `time_log_tasks` - Time tracking linked to tasks/projects
- `hour_blocks` - Prepaid hour contracts
- `task_comments` - Task discussions
- `task_attachments` - File attachments
- `task_assignees` + `task_assignee_metadata` - Task assignments with custom sort order
- `task_deployments` - Unused since the pts-worker dispatch was removed (Dec 2026); kept for a later dispatch tool
- `invoices` + `invoice_line_items` - Invoicing
- `product_catalog_items` + `tax_rates` - Invoice line-item catalog and tax configuration
- `planning_sessions` + `plan_threads` + `plan_revisions` + `plan_messages` - Unused since task planning was removed (Dec 2026); kept for a later dispatch tool
- `form_submissions` - Website form submissions
- `oauth_connections` - Google/GitHub OAuth connections
- `github_app_installations` - GitHub App installs per client company
- `github_repo_links` - Repository links per project
- `project_integration_links` - Vercel/Supabase projects linked to projects (external ids only; access resolved per viewer from their own token in `oauth_connections`)
- `activity_logs` + `activity_overview_cache` - Activity audit trail

**Key patterns:**

- UUIDs for primary keys
- Soft deletes via `deletedAt` timestamps on all core tables
- `createdAt`/`updatedAt` on all records
- PostgreSQL enums for status fields
- No Drizzle relations: queries join explicitly (the db client is created without a schema, so `db.query.*` is unavailable)
- Both apps import schema via `@pts/db/schema`
- **NO Row Level Security** - access control is handled in the application layer (see below)

### Data Layer Architecture

**Two-layer approach:**

1. **Queries layer** (`apps/internal/lib/queries/`) - Low-level database operations
   - Direct Drizzle queries
   - Minimal business logic
   - Organized by domain: tasks, projects, clients, time-logs, etc.

2. **Data layer** (`apps/internal/lib/data/`) - Business logic assembly
   - Combines multiple queries
   - Enforces permissions
   - Example: `fetchProjectsForLanding()` calls `fetchBaseProjects()`, then parallel fetches relations, then assembles final structure
   - Uses React `cache()` for automatic deduplication

**Access control:**

- **Every check names a capability** from `lib/auth/capabilities.ts` (what each role may do; Reference → Roles & permissions shows it). Pages call `requirePage('<capability>')`, which redirects (SALES without it to `/my/home`, CLIENT to `CLIENT_PORTAL_URL`). API routes call `authorizeRoute('<capability>')` (`lib/auth/guard.ts`), which answers 401/403 JSON, never a redirect; only OAuth navigations under `app/api/auth/**` keep the redirecting guards. Code below them uses `assertCan(user, '<capability>')` (throws ForbiddenError) or `roleCan(user.role, '<capability>')` for a branch. CLIENT-role users are rejected at sign-in. Shared rules (nav, activity types, sheet entities) live in `lib/auth/roles.ts`
- Never compare the signed-in user's role to a literal (`user.role === 'ADMIN'`): add or use a capability. Comparing another person's role (a list of people) is data and fine. Lint enforces both (`pts/no-role-literal`, and a `no-restricted-syntax` ban on redirecting guards in API routes)
- What Sales may see of billing is an allowlist: activity verbs are classified in `lib/activity/verb-audience.ts` (type-check fails on an unclassified verb), and project payloads pick the client fields members see (`lib/projects/viewer-scope.ts`)
- `scripts/permissions-manifest.mjs` (`npm run lint`) reads each endpoint's guard from code, comments stripped, and fails on a capability that doesn't exist. Where the guard runs in code an export calls, put `// permission: <capability> — <why>` on the export
- `ensure*Access` helpers verify the target entity exists (NotFound) before mutations
- Client-scoped access lives exclusively in `apps/client/` (via the `client_portal_access` view)

**CRITICAL: No Row Level Security (RLS)**

This project does NOT use PostgreSQL Row Level Security. All access control is handled in the application layer via:

- Permission helpers in `apps/internal/lib/auth/permissions.ts`
- Query functions in `apps/internal/lib/queries/` that enforce scoping
- Data layer in `apps/internal/lib/data/` that assembles and filters results

**NEVER:**

- Add `ENABLE ROW LEVEL SECURITY` to any table
- Create `CREATE POLICY` statements in migrations
- Use `pgPolicy()` in Drizzle schema definitions
- Import `pgPolicy` from `drizzle-orm/pg-core`
- Create helper functions like `is_admin()` for RLS

**Why:**

- Application-layer access control is easier to test and debug
- RLS policies create hidden complexity and hard-to-trace permission issues
- Supabase RLS requires `auth.uid()` which couples DB to auth provider
- All data access already flows through permission-checked functions

### Authentication & Permissions

**Session management** (`apps/internal/lib/auth/session.ts`):

- `getSession()` - Retrieve Supabase session
- `getCurrentUser()` - Combine Supabase auth with database user record
- `requirePage(capability)` - Page and server-action guard; redirects signed-out users to sign in, CLIENT sessions to the client portal and other staff without the capability to `/my/home`. `requireUser()` is `requirePage('portal.admin')`, `requireCrmUser()` is `requirePage('portal.sign_in')`
- `authorizeRoute(capability)` (`lib/auth/guard.ts`) - API route guard; returns `{ user, denied }`, where `denied` is a 401/403 JSON response

**Permission helpers** (`apps/internal/lib/auth/permissions.ts`) — all take the `AppUser` object, not a bare user id:

- `assertCan(user, capability)` - Throws ForbiddenError without the capability
- `assertAdmin(user)` - `assertCan(user, 'portal.admin')`
- `ensure{Project,Task,TimeLog}Access(user, id)` - Assert admin + verify the entity exists and is not soft-deleted (NotFoundError)

**Roles:**

- `ADMIN` - Full access to the internal portal
- `SALES` - The CRM (leads) and the directory: creates and edits companies and people, client companies included (their name, notes, people and titles), and puts people at any company from any sheet. Making a company a client and anything billing (start, stop, terms, commission), a client's primary contact, portal access, people who can sign in and the staff company stay admin-only. A membership Sales creates always starts without portal access (`setPortalAccess` refuses anyone without `clients.manage`)
- `CLIENT` - Client-portal users only; blocked from the internal portal at sign-in (redirected to `CLIENT_PORTAL_URL`). The role still exists so the internal portal can create/manage portal users.

### State Management

**Server-first pattern:**

- React Server Components for initial render
- Server Actions in `_actions/` directories (marked with `'use server'`)
- Use TanStack React Query only for client-side mutations and polling

**Providers** (`apps/internal/components/providers/`):

- `ReactQueryProvider` - Client-side cache
- `PostHogProvider` - Analytics
- `ThemeProvider` - Dark/light mode
- `SupabaseListener` - Real-time session sync

### Error Handling

Use standardized error classes from `apps/internal/lib/errors/http.ts`:

- `UnauthorizedError` - 401, user not authenticated
- `ForbiddenError` - 403, user lacks permission
- `NotFoundError` - 404, resource not found

API responses follow `{ ok: boolean, data?: T, error?: string }` pattern.

### UI Components

**Design system:** `docs/design-system/` (README, `tokens.json`, `components/*.md`) documents colors, type, components, copy voice and house UI rules; the `design-system` skill loads it for UI work. Read it before any visual change, and update it when you change what it describes. `tokens.json` values are generated: run `npm run design-tokens` after changing `packages/ui/src/styles/theme.css`, `packages/portal-ui/src/styles/portal.css`, `BRAND` or `EMAIL_COLORS`.

**Design system rule:** before any UI work, read `docs/design-system/` and open Reference → Design system (`/reference/design-system`) in the internal portal. Any change to a shared component, a token or an entity updates `docs/design-system/` and that page in the same commit. Entities (each record type's name, icon and colour) live only in the registry, `apps/internal/lib/entity-accents.ts`: use `ENTITY_ICONS` / `ENTITY_ACCENTS`, never import an entity icon from `lucide-react` or write an `*-entity-*` class elsewhere. `npm run lint` enforces it (lint, plus `scripts/check-entities.mjs` for missing icons or colours, shared icons and 3:1 contrast in both themes). A sheet's list of related records (heading, +, clickable empty state, preview cards) is always `EntityList` (`apps/internal/components/sheets/entity-list.tsx`); lint blocks importing `SectionAddButton` anywhere else.

**Rules name their guard:** every house rule and component rule in `docs/design-system/` ends with what enforces it, `(guard: lint \`pts/…\`)`, `(guard: types)`, `(guard: scripts/<check>.mjs)`or`(guard: review)`, and `scripts/check-rule-guards.mjs`(in`npm run lint`) fails on one that doesn't. A new preference lands with its guard. Prefer, in order: a type on the shared component, a built-in lint setting (`no-restricted-imports`/`-properties`, or `no-restricted-syntax`, which runs as `pts/restricted-syntax`in`base.mjs`/`next.mjs`), a check added to an existing rule (`pts/class-names`for classes,`pts/copy`for text people read,`pts/sheets`for sheet links), and only then a new rule in`packages/lint-config/rules/`; the README's "Which check guards which rule" table lists them all.

**Sheet save rule:** every sheet saves in one server action and one database transaction, and only when Save is clicked: controls inside a sheet change the form and nothing else. Instant actions are their own records or act outside the app (comments, lead updates, logging time, invoice send/void, submission acknowledge and spam / not spam, password reset) and save on their own click. Create and edit show the same sheet: data that needs the new record's id is collected in the form and written in the same transaction. See `docs/design-system/components/sheet.md`.

**Component library:**

- Base UI primitives wrapped in `packages/ui` (`@placetostand/ui/*`, published to npm for client products: nothing about Place To Stand or the portals goes in it, see `docs/packages.md`); our brand, sign-in shell and status tints in `packages/portal-ui` (`@pts/portal-ui/*`); app-only ones in `apps/internal/components/ui/`
- Custom business components in `apps/internal/components/` organized by feature
- Rich text editor: TipTap with extensions (highlight, link, image, typography, etc.)
- Drag-and-drop: `@dnd-kit` for kanban boards and task ordering

**Form handling:**

- React Hook Form for state
- Zod for validation (schemas alongside forms)
- Custom hook: `useSheetFormControls()` for modal/drawer forms with history

### File Storage

**Supabase Storage setup:**

- **Bucket: `user-avatars`** - Private bucket with authenticated access (must be created manually); paths are stored on `contacts.avatar_url`
- **Bucket: `task-attachments`** - Task files

**Storage utilities:**

- `apps/internal/lib/storage/avatar.ts` - Upload/delete user avatars
- `apps/internal/lib/storage/task-attachments.ts` - Upload/delete task files
- Signed URLs generated for secure access

### Activity System

**Event tracking** (`apps/internal/lib/activity/events/`):

- Domain-specific event handlers: `tasks.ts`, `projects.ts`, `clients.ts`, `contacts.ts`, `leads.ts`, `invoices.ts`, `time-logs.ts`, `users.ts`, `hour-blocks.ts`
- Centralized in `apps/internal/lib/activity/events.ts`
- Activity feed with highlights computation
- Overview cache for performance (`activity_overview_cache` table)

**Usage:**

```typescript
import { logTaskCreated } from '@/lib/activity/events/tasks'
await logTaskCreated(taskId, userId)
```

### PostHog Analytics

**Configuration:**

- Never hallucinate API keys; use keys from `.env` file
- Event tracking via `apps/internal/lib/posthog/client.ts` (client-side) and `apps/internal/lib/posthog/server.ts` (server-side)
- Feature flags stored in enums/const objects with UPPERCASE_WITH_UNDERSCORE naming
- Gate flag-dependent code on value validation checks

**Error tracking (both apps):**

- `capture_exceptions` only sees _uncaught_ errors. Anything an explicit error boundary renders (`global-error.tsx`, any `error.tsx`) counts as handled and is only `console.error`ed in production, so every boundary must call `posthog.captureException(error, { digest: error.digest })` itself
- Server render/route/action errors go through `onRequestError` in each app's `instrumentation.ts`; the `digest` joins them to the browser-side capture

**Rules:**

- Use each feature flag in as few places as possible
- For custom properties referenced in 2+ files/callsites, use enum or const object
- Consult developer before creating new event/property names (naming consistency is essential)
- Changes to existing event/property names may break reporting

### Marketing Form Intake

The marketing site's forms land in `form_submissions` and surface at `/submissions`. Nothing
creates a lead from one: someone reads the submission and adds the lead by hand.

**Endpoints:**

- `POST /api/integrations/contact-submissions` — one-shot contact form; token `CONTACT_INTAKE_TOKEN`
- `POST /api/integrations/audit-responses` — Opportunity Audit progress beacons, upserted on `sessionId`; token `AUDIT_INTAKE_TOKEN`
- `POST /api/integrations/subscribe-submissions` — one-shot blog/mailing-list signup (email only, consent implied, added to the Resend audience on first insert, no emails sent); token `CONTACT_INTAKE_TOKEN` (shared with the contact form)

**Authentication:** Bearer token checked by `verifyIntakeToken` (`lib/integrations/verify-intake-token.ts`). All three paths are on the `proxy.ts` allowlist, so each route must verify its own token.

**Setup:**

1. Generate a token per endpoint (subscribe reuses the contact token): `openssl rand -hex 32`
2. Store the same values under the same names in this app and in the marketing site, which also needs `PORTAL_API_BASE_URL`

**Email (PRD 008):** the marketing site sends no email. A payload with `deliver: true` makes the
portal send the team notification and the visitor's confirmation _after_ recording the row
(`lib/form-submissions/delivery/`). Each send takes an expiring lease (`*_email_claimed_at`),
sends with a Resend idempotency key, and stamps `team_notified_at` / `confirmation_sent_at` only on
acceptance, so neither a crash nor a replay can double-send or fake a send; failed sends are retried
by `/api/cron/retry-submission-emails` for 72h, and rows with `delivery_requested_at IS NULL`
(everything before the cutover) are never mailed. An audit that gains a name, company or note after
its team notification went out gets a one-off follow-up (`deliverAddedDetails`, not retried) and
re-flags unread. Only a
`captured` audit can deliver, and only the site's BotID-gated server action may set the flag —
never its unauthenticated progress beacon. Templates live in `packages/email` and are registered in
`lib/email/catalog-forms.ts`. Optional env: `RESEND_FORMS_FROM_EMAIL`, `FORMS_NOTIFY_EMAIL`,
`RESEND_AUDIENCE_ID`. The source line shared by the email, the Submissions table, and the sheet is
`describeAttribution` (`lib/form-submissions/attribution.ts`).

Every payload carries a shared `analytics` / `attribution` / `client` envelope (PostHog ids, UTMs,
gclid, referrer, landing path, device). The full wire contract lives in
`docs/integrations/marketing-form-submissions.md`. The older `leads-intake` webhook was retired in
Sep 2026.

### Key Patterns & Conventions

**Soft deletes:**

- All core entities use `deletedAt` timestamps
- Active records: `WHERE deletedAt IS NULL`
- Archive/restore via setting/clearing `deletedAt`
- Never hard delete records (preserve historical data): there is no "Delete forever" anywhere (UI, server actions, API, CLI, MCP), only archive and restore

**Email:** every email is a template in `packages/email/src/templates/`, listed in Reference → Emails (`apps/internal/lib/email/catalog.ts`), and sent with `sendEmail`, which takes only a `RenderedEmail` a template made. Supabase sends no mail outside the exceptions listed in `SUPABASE_SENDS`: mint links with `admin.generateLink`. The security notices we replace (password changed; authenticator app added or removed, recorded by a trigger on `auth.mfa_factors` into `security_notices` and mailed by `/api/cron/security-notices`) stay off in `supabase/config.toml` and the hosted project. `scripts/check-emails.mjs` (in `npm run lint`) enforces it.

**Slug-based URLs:**

- Projects: `[clientSlug]/[projectSlug]`
- Slugs generated from names with uniqueness constraints
- Redirect logic ensures canonical URLs

**Sheet deep links (`lib/sheets/`):**

Every entity sheet is addressed by one query param — `?company=<uuid>`, `?task=new`, `?lead=<uuid>&task=new` — never by a route segment. The stack may hold several sheets of one entity (`?company=A&contact=…&company=B`), but never the same record twice: opening a record already in the stack goes back to it, closing the sheets above (`lib/sheets/stack.ts`). A page that renders its own sheet for an entity shows it only at the bottom of the stack (wrapped in `PageSheetEntry`; servers read it with `pageSheetParam`); the `SheetHost` shows every sheet above, so opening one never reloads the page or loses the stack. A param opens its sheet on _any_ dashboard route: canonical list pages render their own instance (instant open), and the global `SheetHost` in `(dashboard)/layout.tsx` covers every other route by fetching `GET /api/sheets/init`. Param order in the URL is the sheet stack order, so a sheet can open another sheet (`?lead=<id>&task=new`).

Conventions, all enforced by `useSheetParams`/`useSheetParamSelection` — never hand-roll sheet URL writes:

- Value is a UUID or `new` (create sheet). UUID-guard before any DB cast.
- Open pushes a history entry, close replaces one, never scrolling, unrelated params preserved.
- Writes skip the server (`window.history`, `lib/sheets/shallow-url.ts`), so opening and closing a sheet never reloads the page. The one exception is `open` of a sheet the current page renders itself without `{ shallow: true }`: that goes through `router.push`, because the page may have to resolve a record it doesn't hold. Page code must therefore read the open sheet from the URL (`useSheetParams`), never from a server prop, and wrap a server "not found" flag in `useDeepLinkNotFound`.
- Sheets, pickers and other reads load through GET routes (`getJson`, `lib/http/get-json.ts`), not server actions: Next runs server actions one at a time per tab. Keep server actions for writes.
- **Two saves**: Save and close (⌘S) clears the entity param, for create _and_ edit; Save (⇧⌘S) keeps the sheet open through `useSaveAndStay` (`lib/sheets/use-save-and-stay.ts`), which re-baselines an edit sheet and turns a create sheet into the new record's sheet by swapping `new` for the id in the URL. Never transition a create sheet into edit mode any other way (see `task-sheet-closes-on-save`).
- Paginated/filtered list pages resolve the param server-side with `resolveSheetDeepLink()` so a link to a row on page 3 still opens, and cross-redirect between active/archive tabs.
- Generate links with the builders in `lib/sheets/hrefs.ts` (board task links come from `buildBoardPath`), never string-concatenated inline.

**Account sheet:** the signed-in person's own settings (profile, their Google/GitHub/Vercel/Supabase connections and connected apps, preferences) are one sheet over any page, `?account=<profile|security|integrations|preferences>` (`lib/account/use-account-sheet.ts`, `components/account/`), opened from the user menu, Ctrl K and "Connect in Account" buttons. It is not a record, so it sits outside the sheet stack and layers on top (`SheetContent aboveStack`). Every staff role gets all of it (`integrations.personal`); the agency's own services stay on Settings → Integrations (`integrations.manage`). OAuth callbacks return to `/my/home?account=integrations`.

**Two-factor sign-in:** Supabase TOTP (`[auth.mfa.totp]` in `supabase/config.toml`; prod needs Authentication → Multi-Factor → TOTP enabled). The rule is `@pts/db/two-factor`: anyone with an app must reach `aal2`, and ADMIN/SALES must set one up (`twoFactorStep`). Both apps' `getCurrentUser` return null while a step is owed and pages send it to `/two-factor`; nothing is owed when the app's own `NEXT_PUBLIC_SUPABASE_URL` host is `localhost` or `127.0.0.1` (local development, `isLocalSupabaseUrl`, no setting); the CLI token check (`lib/cli/auth.ts`) refuses `aal1` tokens. OAuth (MCP connector) tokens are always `aal1`, so the consent page records each approval it makes (`lib/mcp/two-factor-approvals.ts`, in `app_metadata`) and the first session of that app after it claims it, once; later sessions need a new approval on the page. Apps are managed in Account → Security (internal) and `/security` (client); admins reset a person's apps from the person sheet, which also signs them out everywhere. No recovery codes (Supabase's are experimental): a lost phone is an admin reset, or the Supabase dashboard when no admin is left.

**Get help:** who built the portal and how to reach them (`PTS_CONTACT`, fixed on every install) is a dialog, not a page: user menu → Get help, or Ctrl K (`components/help/get-help-dialog.tsx`). **What's new** sits beside it (user menu, Ctrl K): a dialog listing `apps/internal/CHANGELOG.md` (one `## Week of …` heading per week, `- **Area:** change` lines in plain words for staff, newest first), read on the server by `lib/help/changelog.ts` and shipped with the build, so each install lists the changes it has. A dot on the user menu marks a week this browser hasn't opened (localStorage, no table). Add a line to CHANGELOG.md only when a PR changes how people use the portal (something new to do, a step gone or changed, or something found in a new place); looks, layout, wording, bug fixes, speed, dependencies, migrations, tests and lint get `Changelog: none` in the PR description instead. One short line (200 characters at most, checked by `changelog-utils.test.mts`) per change. The Changelog check (`scripts/pr-checks/changelog.mjs`) fails a PR that changes `apps/`, `packages/ui` or `packages/portal-ui` with neither. Feedback will sit beside it.

**Retired routes and params:** static redirects live in `apps/internal/next.config.ts` `redirects()`; only routes that need a lookup stay as redirect pages (`/clients/[clientSlug]`, `/settings/users`). Old `?client=`/`?user=` sheet params are mapped in `proxy.ts`.

**Adding a deep-linkable entity:** add the param to `lib/sheets/entities.ts` (with `claimsPathname` for its host pages), a payload type + resolver in `lib/sheets/init/`, a wrapper in `lib/sheets/wrappers/`, and its line in `LOADERS` and `WRAPPERS` in `lib/sheets/registry.tsx`.

**Sort order tracking:**

- `task_assignee_metadata` table preserves assignee order
- `rank` field on tasks for custom board ordering
- Separate from database-native ordering

**Type safety:**

- TypeScript strict mode
- Zod schemas for runtime validation
- Type generation from Drizzle schema
- Server-only imports: Mark with `'server-only'` to prevent client-side execution

**Performance:**

- React Compiler enabled (`apps/internal/next.config.ts`)
- Parallel data loading with `Promise.all()`
- TanStack Virtual for long lists
- Strategic indexes on foreign keys and filtered columns

## Common Workflows

### Adding a new task status

1. Update `taskStatus` enum in `packages/db/src/schema.ts`
2. Run `npm run db:generate -- --name add_task_status` from `packages/db/`
3. Review generated migration
4. Apply: `npm run db:migrate`
5. Update UI components that reference task statuses
6. Update `apps/internal/lib/projects/task-status.ts` if status logic changes

### Creating a new protected route

1. Add page under `apps/internal/app/(dashboard)/your-route/page.tsx`
2. Call `requirePage('<capability>')` in the Server Component
3. Fetch data using functions from `apps/internal/lib/data/`
4. Add navigation link if needed

### Adding a new API endpoint

1. Create route in `apps/internal/app/api/your-endpoint/route.ts`
2. Export handler: `export async function POST(req: Request) { ... }`
3. Start with `const { user, denied } = await authorizeRoute('<capability>'); if (denied) return denied`
4. Check narrower permissions with `assertCan()` / `roleCan()` (plus `ensure*Access()` for entity existence)
5. Return standardized responses: `{ ok: true, data }` or `{ ok: false, error }`

### Creating a new table

1. Define schema in `packages/db/src/schema.ts`
2. Generate migration: `npm run db:generate -- --name table_name` from `packages/db/`
3. Review SQL in `packages/db/drizzle/migrations/`
4. Apply: `npm run db:migrate`
5. Add query functions in `apps/internal/lib/queries/`
6. Add data layer functions in `apps/internal/lib/data/`

### Adding a new server-side env var

1. Add Zod validation to the appropriate app's `lib/env.server.ts`
2. Add to `turbo.json` → `tasks.build.passThroughEnv` (or `env` if it should bust cache)
3. Add to the correct Vercel project settings for all required environments
4. Add to the app's `.env.example`

**Cross-app env vars:**

- `CLIENT_PORTAL_URL` (internal app) — full URL of the client portal (e.g. `https://clients.placetostandagency.com`)
- `GITHUB_APP_*` (client app) — GitHub App credentials for repo integration

### Logging activity events

1. Create event handler in `apps/internal/lib/activity/events/domain.ts`
2. Export handler from `apps/internal/lib/activity/events.ts`
3. Call handler after mutations: `await logTaskUpdated(taskId, userId, changes)`
4. Activity appears in feeds automatically

## Development Standards

See `AGENTS.md` for comprehensive development practices including:

- LLM implementation workflow (read first, clarify scope, design before code)
- Development practices (modular architecture, SRP, DRY, git hygiene)
- Non-functional requirements (accessibility, performance, security)
- Observability and operations guidelines

**Key guardrails from AGENTS.md:**

- Do not hand-edit dependencies, lockfiles, or migrations — use the CLIs so `package-lock.json` and the schema stay in sync. Other `package.json` config (scripts, workspace fields) is fine to edit.
- Always run `npm run build`, `npm run lint`, `npm run type-check` from the repo root (runs via Turbo) for touched surfaces
- Prefer existing modules, utilities, and shadcn components before building new
- Files approaching 300 lines should be split by responsibility

## Review Skills

Custom skills available for code quality reviews. Invoke with `/skill-name`:

### Code Quality Reviews

| Skill                   | Purpose                                | When to Use                                   |
| ----------------------- | -------------------------------------- | --------------------------------------------- |
| `/security-review`      | OWASP Top 10, auth/authz audit         | Before merging security-sensitive changes     |
| `/performance-review`   | Core Web Vitals, React patterns        | After adding components or data fetching      |
| `/db-review`            | Schema normalization, indexing         | After schema changes or new tables            |
| `/accessibility-review` | WCAG 2.1 AA compliance                 | After UI changes                              |
| `/refactor`             | Dead code, duplication, complexity     | During cleanup sprints                        |
| `/bug-hunt`             | Logic errors, async issues, edge cases | Investigating bugs or reviewing complex logic |

### System Health Reviews

| Skill                   | Purpose                                   | When to Use                             |
| ----------------------- | ----------------------------------------- | --------------------------------------- |
| `/architecture-review`  | Module boundaries, coupling, data flow    | Planning features, system feels tangled |
| `/dependency-audit`     | npm security, outdated packages, licenses | Before releases, security hygiene       |
| `/observability-review` | Logging, error tracking, monitoring       | After incidents, debugging is hard      |
| `/tech-debt-inventory`  | Catalog and prioritize technical debt     | Planning cycles, quarterly reviews      |

### Documentation & Release

| Skill                | Purpose                                | When to Use                           |
| -------------------- | -------------------------------------- | ------------------------------------- |
| `/test-plan`         | Manual test case generation            | Before releases or feature completion |
| `/docs`              | API/component documentation            | After adding public interfaces        |
| `/release-checklist` | Pre-deploy verification, rollback plan | Before production deployments         |

**Built-in PR review** (via plugins):

- `/review-pr` - Comprehensive PR review using multiple specialized agents
- `/code-review` - Single-pass code review

### Running Reviews

```bash
# Review staged changes
/security-review  # then describe: "Review staged changes"

# Review specific files
/performance-review  # then describe: "Review components/dashboard/"

# Review a PR
/review-pr 123  # Reviews PR #123 using Greptile

# System-level reviews
/architecture-review  # then describe: "Review the data layer"
/dependency-audit     # runs npm audit and analyzes results
/release-checklist    # pre-deployment verification
```

## Subagents

The following specialized agents are available via the Task tool:

| Agent                                     | Purpose                                                      |
| ----------------------------------------- | ------------------------------------------------------------ |
| `feature-dev:code-reviewer`               | Reviews for bugs, security, code quality                     |
| `feature-dev:code-explorer`               | Deep codebase analysis and architecture mapping              |
| `feature-dev:code-architect`              | Designs feature architectures with implementation blueprints |
| `pr-review-toolkit:code-reviewer`         | Reviews against project guidelines                           |
| `pr-review-toolkit:silent-failure-hunter` | Finds inadequate error handling                              |
| `pr-review-toolkit:code-simplifier`       | Simplifies code while preserving functionality               |
| `pr-review-toolkit:pr-test-analyzer`      | Reviews test coverage quality                                |
| `Explore`                                 | Fast codebase exploration (files, patterns, architecture)    |
| `Plan`                                    | Software architect for implementation planning               |
