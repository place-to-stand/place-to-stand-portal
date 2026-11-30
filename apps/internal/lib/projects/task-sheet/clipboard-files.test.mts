import assert from 'node:assert/strict'
import { test } from 'node:test'

import { filesFromClipboard } from './clipboard-files.ts'

const file = (name: string) => ({ name }) as unknown as File

function clip(files: File[], types: string[]) {
  return { files: files as unknown as FileList, types }
}

test('a screenshot pastes as a file', () => {
  const shot = file('Screenshot.png')
  assert.deepEqual(filesFromClipboard(clip([shot], ['Files'])), [shot])
})

test('a file copied in Finder pastes as a file, despite its name as text', () => {
  const doc = file('brief.pdf')
  assert.deepEqual(filesFromClipboard(clip([doc], ['text/plain', 'Files'])), [
    doc,
  ])
})

test('copied web or spreadsheet content stays a text paste', () => {
  assert.deepEqual(
    filesFromClipboard(
      clip([file('image.png')], ['text/plain', 'text/html', 'Files'])
    ),
    []
  )
})

test('plain text and an empty clipboard paste no files', () => {
  assert.deepEqual(filesFromClipboard(clip([], ['text/plain'])), [])
  assert.deepEqual(filesFromClipboard(null), [])
})
