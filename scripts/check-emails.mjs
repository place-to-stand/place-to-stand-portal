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
 *   - or supabase/config.toml leaves one of Supabase's own security notices on.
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
  if (!/export function \w+Email\(/.test(source)) continue
  if (!catalog.includes(`'${templatesDir}/${file}'`)) {
    problems.push(
      `${templatesDir}/${file}: not in Reference → Emails. Add an entry with source '${templatesDir}/${file}' to apps/internal/lib/email/catalog.ts.`
    )
  }
}

// 2–4. How code sends.
const SCAN = ['apps/internal', 'apps/client', 'packages', 'scripts', 'e2e']
const SKIP_DIRS = new Set([
  'node_modules',
  '.next',
  'dist',
  '.turbo',
  'drizzle',
])
const isSource = file =>
  /\.(ts|tsx|mts|mjs|js)$/.test(file) &&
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

/** [pattern, files allowed to match, what to do instead]. */
const RULES = [
  [
    /from ['"]resend['"]|require\(['"]resend['"]\)/,
    ['apps/internal/lib/email/resend.ts'],
    'Send with `sendEmail` (apps/internal/lib/email/send.ts).',
  ],
  [
    /\.(emails|batch)\.send\(/,
    ['apps/internal/lib/email/send.ts'],
    'Send with `sendEmail` (apps/internal/lib/email/send.ts).',
  ],
  [
    /api\.resend\.com\/emails/,
    ['packages/email/src/transport.ts'],
    'Send with `sendEmail` from @pts/email.',
  ],
  [
    /['"](nodemailer|@sendgrid\/mail|postmark|mailgun\.js)['"]/,
    [],
    'Every email goes through Resend with a template from @pts/email.',
  ],
  [
    /\b(renderEmail|renderRichEmail)\b/,
    ['packages/email/src/'],
    'Write a template in packages/email/src/templates/ and list it in Reference → Emails.',
  ],
  [
    /\b(resetPasswordForEmail|signInWithOtp|inviteUserByEmail|reauthenticate)\(|\.auth\.(resend|signUp)\(/,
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
    const args = source.slice(match.index, end)
    if (/[{,]\s*email\s*[:,}]|\.\.\.\([^)]*\{\s*email\b/.test(args)) {
      hits.push(match.index)
    }
  }
  return hits
}

/**
 * Mail Supabase still sends, each with why. Keep this short: every entry is
 * an email that isn't one of our templates.
 */
const SUPABASE_SENDS = new Map([
  [
    'apps/internal/app/(dashboard)/_actions/update-profile.ts',
    'Changing your own sign-in email in Account → Profile: Supabase mails the confirmation links. Its admin API can only mint a link that completes the change from the current address alone, so it stays with Supabase for now.',
  ],
])

const lineOf = (source, index) => source.slice(0, index).split('\n').length

/**
 * Comments blanked (newlines kept, so line numbers hold): a doc comment may
 * name what it avoids. Only block comments and whole-line `//`, so a `//`
 * inside a URL string survives.
 */
const withoutComments = source =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\n]/g, ' '))
    .replace(/^\s*\/\/.*$/gm, '')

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

// 5. Supabase's own security notices are off.
const NOTIFICATIONS = [
  'password_changed',
  'email_changed',
  'phone_changed',
  'identity_linked',
  'identity_unlinked',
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
