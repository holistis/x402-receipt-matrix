import test from 'node:test'
import assert from 'node:assert/strict'
import { repoLinks, pickRepo } from '../src/extract.mjs'

test('repoLinks takes repository links and content links, once each', () => {
  const text = 'Code: https://github.com/alice/receipts and again github.com/alice/receipts/blob/main/SPEC.md, plus https://github.com/bob/other.git.'
  assert.deepEqual(repoLinks(text), ['alice/receipts', 'bob/other'])
})

test('repoLinks ignores issues, pull requests, discussions, user profiles and the foundation organisations', () => {
  const text = [
    'https://github.com/alice/receipts/issues/12', 'https://github.com/alice/receipts/pull/3', 'https://github.com/alice/receipts/discussions/1',
    'https://github.com/alice', 'https://github.com/x402-foundation/x402/pull/3776', 'https://github.com/coinbase/x402',
  ].join(' ')
  assert.deepEqual(repoLinks(text), [])
})

test('repoLinks strips trailing punctuation and .git, and survives empty or missing text', () => {
  assert.deepEqual(repoLinks('see github.com/alice/receipts.'), ['alice/receipts'])
  assert.deepEqual(repoLinks('(github.com/alice/receipts.git)'), ['alice/receipts'])
  assert.deepEqual(repoLinks(''), [])
  assert.deepEqual(repoLinks(null), [])
  assert.deepEqual(repoLinks(undefined), [])
})

test('repoLinks is case-insensitive for duplicates but keeps the first spelling', () => {
  assert.deepEqual(repoLinks('github.com/Alice/Receipts github.com/alice/receipts'), ['Alice/Receipts'])
})

test('pickRepo prefers the author\'s own repository, otherwise the first link, otherwise null', () => {
  assert.equal(pickRepo(['bob/x', 'Alice/y'], 'alice'), 'Alice/y')
  assert.equal(pickRepo(['bob/x', 'carol/y'], 'alice'), 'bob/x')
  assert.equal(pickRepo([], 'alice'), null)
})
