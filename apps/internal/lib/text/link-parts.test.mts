import assert from 'node:assert/strict'
import { test } from 'node:test'

import { linkParts } from './link-parts.ts'

test('plain text stays one run', () => {
  assert.deepEqual(linkParts('No links here.'), [{ text: 'No links here.' }])
})

test('an address becomes a link, sentence punctuation stays text', () => {
  assert.deepEqual(linkParts('See https://shop.example/cart. Then pay'), [
    { text: 'See ' },
    { text: 'https://shop.example/cart', href: 'https://shop.example/cart' },
    { text: '. Then pay' },
  ])
})

test('brackets the address opened stay in it', () => {
  const [, link] = linkParts('(https://en.example/wiki/A_(b))')
  assert.equal(link?.href, 'https://en.example/wiki/A_(b)')
})

test('only http and https become links', () => {
  assert.deepEqual(linkParts('javascript:alert(1) ftp://x.example'), [
    { text: 'javascript:alert(1) ftp://x.example' },
  ])
})
