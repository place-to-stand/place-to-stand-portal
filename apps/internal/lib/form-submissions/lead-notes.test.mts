import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  submissionLeadFields,
  submissionMessageToNotesHtml,
} from './lead-notes.ts'

test('a message becomes escaped paragraphs', () => {
  assert.equal(
    submissionMessageToNotesHtml('Hi <b>there</b> & "you"\nline two\n\nNext'),
    '<p>Hi &lt;b&gt;there&lt;/b&gt; &amp; &quot;you&quot;<br>line two</p><p>Next</p>'
  )
})

test('no message, no notes', () => {
  assert.equal(submissionMessageToNotesHtml(null), null)
  assert.equal(submissionMessageToNotesHtml('  \n '), null)
})

test('a script tag stays text', () => {
  assert.equal(
    submissionMessageToNotesHtml('<script>alert(1)</script>'),
    '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'
  )
})

const visitor = {
  contactName: 'Theo Marsh',
  contactEmail: 'theo@harborpine.example',
  contactCompany: 'Harbor & Pine',
  contactWebsite: 'https://harborpine.example',
  message: 'Hello',
}

test('a new person brings their company and website', () => {
  assert.deepEqual(
    submissionLeadFields(visitor, { knownPerson: false, staffCompany: false }),
    {
      contactName: 'Theo Marsh',
      contactEmail: 'theo@harborpine.example',
      companyName: 'Harbor & Pine',
      companyWebsite: 'https://harborpine.example',
      notes: '<p>Hello</p>',
    }
  )
})

test('a known person keeps their companies; the typed ones go to notes', () => {
  const fields = submissionLeadFields(visitor, {
    knownPerson: true,
    staffCompany: false,
  })
  assert.equal(fields.companyName, null)
  assert.equal(fields.companyWebsite, null)
  assert.equal(
    fields.notes,
    '<p>Company: Harbor &amp; Pine<br>Website: https://harborpine.example</p><p>Hello</p>'
  )
})

test('the staff company is never linked', () => {
  const fields = submissionLeadFields(visitor, {
    knownPerson: false,
    staffCompany: true,
  })
  assert.equal(fields.companyName, null)
  assert.match(fields.notes ?? '', /Company: Harbor/)
})

test('values past a lead’s limits go to notes', () => {
  const long = 'https://example.com/?' + 'x'.repeat(300)
  const fields = submissionLeadFields(
    {
      contactName: 'N'.repeat(200),
      contactEmail: 'e'.repeat(170) + '@example.com',
      contactCompany: 'C'.repeat(200),
      contactWebsite: long,
      message: null,
    },
    { knownPerson: false, staffCompany: false }
  )
  assert.equal(fields.contactName?.length, 160)
  assert.equal(fields.contactEmail, null)
  assert.equal(fields.companyName, null)
  assert.equal(fields.companyWebsite, null)
  assert.match(
    fields.notes ?? '',
    /Name: N{200}<br>Email: e+@example.com<br>Company: C{200}<br>Website: https/
  )
})

test('an email alone names the lead', () => {
  const fields = submissionLeadFields(
    { ...visitor, contactName: null },
    { knownPerson: false, staffCompany: false }
  )
  assert.equal(fields.contactName, 'theo@harborpine.example')
})
