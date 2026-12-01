import assert from 'node:assert/strict'
import { test } from 'node:test'

import { submissionMessageToNotesHtml } from './lead-notes.ts'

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
