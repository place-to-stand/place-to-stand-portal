// Run: npx tsx --test apps/internal/lib/form-submissions/spam.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { detectContactSpam, looksLikeSalesPitch, MIN_FILL_MS } from './spam.ts'

// Made-up messages shaped like the pitches the contact form gets.
const PITCHES: Record<string, string> = {
  leadList: `Hi There,

Would information on companies using Acme CRM be relevant to your team?

I can share a few sample records for your review.

Regards,
Pat`,
  leadListTwo: `Hello,

We help businesses connect with companies using Widget Ledger, Widget Ledger Pro and Widget Cloud, based on their target market.

Happy to provide a few examples.

Best regards,
Sam Example`,
  pricedReport: `Hello team,

Your process mixes AI tools with human review. Our Example Guide report provides a reference for documenting what changed.

The $49 Release v2.1 package, plus applicable tax, includes 40 pages.

Advertisement. To stop marketing from Example Publishing LLC, email info@example.com with "stop".`,
  servicesPitch: `I hope you’re doing well.

I’m reaching out to briefly connect regarding billing support for your practice.

We help healthcare providers streamline their paperwork.

We also offer website development and SEO/marketing services to help strengthen your presence.

A quick reply with “Yes, interested” or “Not at this time” works perfectly.`,
  seo: `Hello dear, I noticed your website is not on the first page of Google. We offer SEO and link building services at low prices.`,
  paidAward: `Hi Team,

I'm Pat from Example Tech Review. Your agency has been selected for our spring edition, "Top Software Builders to Watch".

We'd love to showcase your work through dedicated editorial coverage and global promotion, with a one-time participation fee.`,
  paidProfile: `Hi team,

We'd like to publish an editorial profile about why you built your agency. Your interview page is ready here and you can answer at your own pace.

It's free: the feature normally costs $499 but we are running it for free for shortlisted technology companies.`,
  whiteLabel: `Hi,
Here's an easy way to win more SEO work: send me any prospect, and Example Pixel will build a free SEO and AI visibility audit under your name within 48 hours.

Present it as your own work and use it to close the deal. If they sign, we handle delivery white-label.

Who should we audit first?`,
  jobAsk: `Hi, I'm Sam, a senior software engineer from a big cloud company. I'm interested in working at a small agency like yours, building tools for clients end to end. Are you hiring, or open to bringing on another engineer? Happy to send resume / short call.`,
  freeTool: `Hi team!

You might be looking for inspiration for the campaigns you run for clients. This site is like Instagram for marketers, you can get funnel ideas for your clients: https://example.com

I thought you'd find this INCREDIBLY valuable, that's why I'm reaching out.
(this is not a paid service)`,
  jobSeeker: `Hi team, sorry to use the contact form; I couldn't find a careers address. I'm a Senior QA Engineer (8+ years) and I'd love to help you ship with fewer bugs as a remote contractor, part-time or full-time. Could you pass this to the right person? My CV is available on request.`,
}

// Made-up messages shaped like real enquiries, including cold-email
// politeness that must not flag on its own.
const ENQUIRIES: Record<string, string> = {
  maintenance:
    "I'm looking for a technical partner to provide ongoing maintenance for our member app. It uses Next.js, React, TypeScript, Vercel, Supabase and Resend. I want a service that will work with me to take over maintenance and help with new features.",
  politeClient:
    "I hope you're doing well. I'm reaching out because we help small clinics with scheduling and we need a booking app our patients can use. Would you be open to a quick call next week?",
  shopOwner:
    'We run a hot sauce shop on Shopify. We offer wholesale and subscriptions, and our current theme is slow. Can you rebuild it? Budget is around $8,000.',
  agency:
    'We are a marketing agency and we offer SEO services to our clients. We need a developer to build a reporting dashboard for them.',
  short: 'new project',
  question: 'Do you build mobile apps as well as websites?',
  ambassador:
    'Hey! Looking to get in touch with one of the founders about a meetup we are planning. Would love to chat.',
  whiteLabelClient:
    "We're a design agency looking for a white-label development partner. We hand over Figma files and need someone to build them in Next.js. Please pass this to the right person.",
  accelerator:
    "We've been selected for an accelerator and need an MVP of our booking app in eight weeks. We have $40,000. Can you help?",
  pressSite:
    'We run a trade magazine and need a new site where readers can browse each edition and editors can publish interviews. Our current CMS is painful.',
  hiringClient:
    'We are hiring our first engineer and want a careers page on our site, plus a way to post jobs. Could you quote that?',
  contractorClient:
    'I was hired as a remote contractor to run ops for a nonprofit. They need a volunteer scheduling app. My resume is attached if you want background, but mainly I want a quote.',
  resellerClient:
    "We sell SEO services white-label to other agencies and need a client dashboard built. We've shortlisted three dev shops and you're one.",
  agencyIdeas:
    "We're a small marketing agency. We need a dashboard where we can save campaign ideas for our clients and share them. Are you hiring out for this kind of build?",
  staffingQuote:
    'We are a staffing agency. Candidates send their resume through email today; we want an upload form and a job board. Can you send a quote?',
  auditFollowUp:
    'I took your free website audit last week and the results matched what we see. Can we book a call about rebuilding our ordering system?',
}

for (const [name, message] of Object.entries(PITCHES)) {
  test(`flags pitch: ${name}`, () => {
    assert.equal(
      looksLikeSalesPitch({ subject: 'General question', message }),
      true
    )
  })
}

for (const [name, message] of Object.entries(ENQUIRIES)) {
  test(`keeps enquiry: ${name}`, () => {
    assert.equal(
      looksLikeSalesPitch({ subject: 'New project', message }),
      false
    )
  })
}

test('the subject counts too', () => {
  assert.equal(
    looksLikeSalesPitch({
      subject: 'Report offer: the $49 package',
      message:
        'Our Example report provides a checklist for your team.\n\nAdvertisement. To stop marketing from us, reply stop.',
    }),
    true
  )
})

test('a "Job inquiry" subject alone is not a pitch', () => {
  assert.equal(
    looksLikeSalesPitch({
      subject: 'Job inquiry',
      message:
        'Our HR app needs a job inquiry form where people can click "Not interested". Can you build it?',
    }),
    false
  )
})

test('empty text is not a pitch', () => {
  assert.equal(looksLikeSalesPitch({ subject: null, message: null }), false)
})

test('honeypot wins over everything', () => {
  assert.equal(
    detectContactSpam({
      message: ENQUIRIES.maintenance,
      bot: { honeypot: true, elapsedMs: 60_000 },
    }),
    'honeypot'
  )
})

test('too fast flags under the minimum, not at it', () => {
  assert.equal(
    detectContactSpam({
      message: ENQUIRIES.question,
      bot: { honeypot: false, elapsedMs: MIN_FILL_MS - 1 },
    }),
    'too_fast'
  )
  assert.equal(
    detectContactSpam({
      message: ENQUIRIES.question,
      bot: { honeypot: false, elapsedMs: MIN_FILL_MS },
    }),
    null
  )
})

test('unknown timing is not too fast', () => {
  assert.equal(
    detectContactSpam({
      message: ENQUIRIES.question,
      bot: { honeypot: false, elapsedMs: null },
    }),
    null
  )
})

test('no bot signals (older site deploy) falls back to wording', () => {
  assert.equal(detectContactSpam({ message: ENQUIRIES.question }), null)
  assert.equal(detectContactSpam({ message: PITCHES.leadList }), 'sales_pitch')
})
