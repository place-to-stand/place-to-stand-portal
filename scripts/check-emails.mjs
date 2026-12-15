#!/usr/bin/env node
/**
 * Every email the portals send is one of our templates, sent through one
 * pipeline, and listed in Reference → Emails (run by `npm run lint`).
 *
 * The types do most of it: `sendEmail` (both apps) takes a `RenderedEmail`,
 * which only `packages/email/src/layout.ts` can make. This catches the ways
 * around that. It fails when:
 *   - a template in packages/email/src/templates/ has no entry in the
 *     Reference → Emails catalog (`apps/internal/lib/email/catalog*.ts`),
 *   - code builds an email outside a template (`renderEmail` /
 *     `renderRichEmail` imported outside packages/email),
 *   - code reaches a mail service other than through the two senders
 *     (the Resend SDK or HTTP API, nodemailer, SendGrid, Postmark, Mailgun),
 *   - code asks Supabase to send mail itself (`resetPasswordForEmail`,
 *     `signInWithOtp`, `inviteUserByEmail`, `signUp`, `auth.resend`,
 *     `reauthenticate`, or `updateUser` with an `email`): mint the link with
 *     `admin.generateLink` and send it with a template instead,
 *   - or supabase/config.toml leaves on a Supabase notice one of our
 *     templates replaces (password changed, authenticator app added or
 *     removed).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = path => readFileSync(join(root, path), 'utf8')
const problems = []

// 1. Every template is in the catalog.
const templatesDir = 'packages/email/src/templates'
const catalogDir = 'apps/internal/lib/email'
const catalog = readdirSync(join(root, catalogDir))
  .filter(file => /^catalog(-[\w-]+)?\.ts$/.test(file))
  .map(file => read(`${catalogDir}/${file}`))
  .join('\n')
for (const file of readdirSync(join(root, templatesDir))) {
  if (!file.endsWith('.ts') || file === 'index.ts') continue
  const source = read(`${templatesDir}/${file}`)
  // Shared helpers (audit-shared.ts, submission-shared.ts) make no email.
  if (!/\b(renderEmail|renderRichEmail)\(/.test(source)) continue
  if (!catalog.includes(`'${templatesDir}/${file}'`)) {
    problems.push(
      `${templatesDir}/${file}: not in Reference → Emails. Add an entry with source '${templatesDir}/${file}' to apps/internal/lib/email/catalog.ts.`
    )
  }
}

// 2–4. How code sends.
const SCAN = [
  'apps/internal',
  'apps/client',
  'packages',
  'scripts',
  'e2e',
  'supabase',
]
const SKIP_DIRS = new Set([
  'node_modules',
  '.next',
  'dist',
  '.turbo',
  'drizzle',
])
const isSource = file =>
  /\.(ts|tsx|mts|cts|mjs|cjs|js|jsx)$/.test(file) &&
  !/\.test\.(ts|tsx|mts|mjs)$/.test(file) &&
  !file.endsWith('.d.ts')

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) yield* walk(path)
    else if (isSource(entry)) yield path
  }
}

const SELF = 'scripts/check-emails.mjs'

/** Any quote: '…', "…" or `…`. */
const Q = '[\'"`]'

/** [pattern, files allowed to match, what to do instead]. */
const RULES = [
  [
    new RegExp(`from\\s*${Q}resend${Q}|(require|import)\\(\\s*${Q}resend${Q}`),
    ['apps/internal/lib/email/resend.ts'],
    'Send with `sendEmail` (apps/internal/lib/email/send.ts).',
  ],
  [
    // The Resend client's mail API, however it is reached.
    new RegExp(
      `\\.(emails|batch)\\b(?!\\?)|\\[\\s*${Q}(emails|batch)${Q}\\s*\\]`
    ),
    ['apps/internal/lib/email/send.ts'],
    'Send with `sendEmail` (apps/internal/lib/email/send.ts).',
  ],
  [
    // Resend's REST API: only its domains list (read-only) outside transport,
    // and managed services' read-only client for contract keys, which can't
    // send (GET on an allowlist of read paths only; its tests prove it).
    /api\.resend\.com(?!\/domains\b)/,
    [
      'packages/email/src/transport.ts',
      'apps/internal/lib/managed-services/resend-client.ts',
    ],
    'Send with `sendEmail` from @pts/email.',
  ],
  [
    new RegExp(
      `${Q}(nodemailer|@sendgrid\\/mail|postmark|mailgun\\.js|@aws-sdk\\/client-sesv?2?)${Q}`
    ),
    [],
    'Every email goes through Resend with a template from @pts/email.',
  ],
  [
    /\b(renderEmail|renderRichEmail)\b/,
    [
      'packages/email/src/layout.ts',
      'packages/email/src/blocks.ts',
      'packages/email/src/templates/',
    ],
    'Write a template in packages/email/src/templates/ and list it in Reference → Emails.',
  ],
  [
    // A cast, or forging the run-time mark: sendEmail refuses the copy
    // anyway, this says why before it ships.
    /\bas\s+(unknown\s+as\s+)?RenderedEmail\b|<RenderedEmail>|@pts\/email\/rendered|\bemail\s*:[^,}\n]*\bas\s+(any|never|unknown)\b/,
    ['packages/email/src/layout.ts'],
    'Only a template makes a RenderedEmail: write one in packages/email/src/templates/.',
  ],
  [
    new RegExp(
      `\\b(resetPasswordForEmail|signInWithOtp|inviteUserByEmail|reauthenticate)\\b|\\bauth\\s*(\\.|\\[\\s*${Q})(resend|signUp)\\b|\\/auth\\/v1\\/(recover|otp|signup|invite|magiclink|resend)\\b`
    ),
    [],
    'Supabase would send its own mail: mint the link with `admin.generateLink` and send it with a template.',
  ],
]

/** `updateUser({ …, email … })`: Supabase mails both addresses itself. */
function updatesEmail(source) {
  const hits = []
  for (const match of source.matchAll(/\bupdateUser\(/g)) {
    let depth = 0
    let end = match.index + match[0].length - 1
    for (; end < source.length; end++) {
      if (source[end] === '(') depth++
      else if (source[end] === ')' && --depth === 0) break
    }
    // `data: { … }` is user metadata, which sends nothing.
    const args = source
      .slice(match.index, end)
      .replace(/\bdata\s*:\s*\{[^{}]*\}/g, '')
    if (/[{,]\s*email\s*[:,}]|\.\.\.\([^)]*\{\s*email\b/.test(args)) {
      hits.push(match.index)
    }
  }
  return hits
}

/**
 * Mail Supabase still sends, each with why. Keep this short: every entry is
 * an email that isn't one of our templates. Keyed by the file that causes
 * it, where one does.
 */
const SUPABASE_SENDS = new Map([
  [
    'apps/internal/app/(dashboard)/_actions/update-profile.ts',
    'Changing your own sign-in email in Account → Profile: Supabase mails the confirmation links. Its admin API can only mint a link that completes the change from the current address alone (owner chose to keep it, Dec 7 2026).',
  ],
  [
    'supabase/config.toml',
    'Supabase notices with no template of ours: email or phone changed, Google linked or unlinked. Left as the hosted project sets them, rather than turned off unreplaced.',
  ],
])

/**
 * Comments blanked (newlines kept, so line numbers hold): a doc comment may
 * name what it avoids. Reads strings and template literals as strings, so a
 * `/*` or `//` inside one is left alone.
 */
function withoutComments(source) {
  let out = ''
  let i = 0
  while (i < source.length) {
    const c = source[i]
    const next = source[i + 1]
    if (c === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++
    } else if (c === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2)
      const stop = end < 0 ? source.length : end + 2
      out += source.slice(i, stop).replace(/[^\n]/g, ' ')
      i = stop
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1
      while (j < source.length && source[j] !== c) {
        if (source[j] === '\\') j++
        else if (c !== '`' && source[j] === '\n') break
        j++
      }
      out += source.slice(i, j + 1)
      i = j + 1
    } else {
      out += c
      i++
    }
  }
  return out
}

const lineOf = (source, index) => source.slice(0, index).split('\n').length

for (const dir of SCAN) {
  for (const path of walk(join(root, dir))) {
    const file = relative(root, path)
    if (file === SELF) continue
    const source = withoutComments(readFileSync(path, 'utf8'))
    for (const [pattern, allowed, fix] of RULES) {
      if (allowed.some(prefix => file.startsWith(prefix))) continue
      const match = source.match(pattern)
      if (match) {
        problems.push(
          `${file}:${lineOf(source, match.index)}: \`${match[0]}\`. ${fix}`
        )
      }
    }
    if (SUPABASE_SENDS.has(file)) continue
    for (const index of updatesEmail(source)) {
      problems.push(
        `${file}:${lineOf(source, index)}: \`updateUser\` with an email makes Supabase send its own mail.`
      )
    }
  }
}

// 5. Supabase's own notices are off where a template of ours replaces them.
// Its others (email_changed, phone_changed, identity_linked,
// identity_unlinked) have no template of ours and stay Supabase's.
const NOTIFICATIONS = [
  'password_changed',
  'mfa_factor_enrolled',
  'mfa_factor_unenrolled',
]
const config = read('supabase/config.toml')
for (const kind of NOTIFICATIONS) {
  const section = config
    .split(new RegExp(`^\\[auth\\.email\\.notification\\.${kind}\\]$`, 'm'))[1]
    ?.split(/^\[/m)[0]
  if (!section || !/^enabled\s*=\s*false\s*$/m.test(section)) {
    problems.push(
      `supabase/config.toml: [auth.email.notification.${kind}] must have enabled = false. Supabase's notice isn't one of our templates.`
    )
  }
}

if (problems.length > 0) {
  console.error(
    `Every email is a template from @pts/email, sent with \`sendEmail\` and listed in Reference → Emails:\n${problems.map(p => `  ${p}`).join('\n')}`
  )
  process.exit(1)
}
