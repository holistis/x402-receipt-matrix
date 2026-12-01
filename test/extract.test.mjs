import test from 'node:test'
import assert from 'node:assert/strict'
import { repoLinks, pickRepo, hasGistLink } from '../src/extract.mjs'

test('a gist link is not a repository: gist.github.com/<owner>/<id> must not read as github.com/<owner>/<id>', () => {
  const id = 'd8d72b19e0d2c5ef24ba8392f8dcb766'
  assert.deepEqual(repoLinks(`spec at https://gist.github.com/alice/${id}`), [])
  assert.deepEqual(repoLinks(`https://gist.github.com/${id} and https://gist.github.com/alice/${id}/raw/spec.md`), [])
  assert.deepEqual(repoLinks(`gist: https://gist.github.com/alice/${id} code: https://github.com/alice/receipts`), ['alice/receipts'])
})

test('www.github.com still counts, and a host that merely ends in github.com does not', () => {
  assert.deepEqual(repoLinks('https://www.github.com/alice/receipts'), ['alice/receipts'])
  assert.deepEqual(repoLinks('https://notgithub.com/alice/receipts https://evil-github.com/alice/receipts https://github.com.evil.io/alice/receipts'), [])
})

test('hasGistLink sees a gist link with or without an owner, and nothing else', () => {
  const id = 'd8d72b19e0d2c5ef24ba8392f8dcb766'
  assert.equal(hasGistLink(`https://gist.github.com/alice/${id}`), true)
  assert.equal(hasGistLink(`https://gist.github.com/${id}`), true)
  assert.equal(hasGistLink('https://github.com/alice/receipts'), false)
  assert.equal(hasGistLink('https://gist.github.com/'), false)
  assert.equal(hasGistLink(null), false)
})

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

test('hostile link text cannot produce a request path that stops the run', () => {
  assert.deepEqual(repoLinks('github.com/alice/receipts...and github.com/alice/a..b github.com/../x github.com/./x'), [])
})

test('the host is matched without regard to case, the git@ form counts, and GitHub\'s own pages are not repositories', () => {
  assert.deepEqual(repoLinks('GitHub.com/alice/repo and git@github.com:bob/other.git'), ['alice/repo', 'bob/other'])
  assert.deepEqual(repoLinks('https://github.com/topics/x402 https://github.com/sponsors/alice https://github.com/marketplace/actions'), [])
})

test('a zero-width or bidi character inside a link does not cut the name in two', () => {
  const zw = String.fromCharCode(0x200b)
  const rlo = String.fromCharCode(0x202e)
  assert.deepEqual(repoLinks(`github.com/alice/re${zw}ceipts`), ['alice/receipts'])
  assert.deepEqual(repoLinks(`github.com/alice/receipts${rlo}`), ['alice/receipts'])
  assert.equal(hasGistLink(`gist.github.com/alice/d8d72b19e0d2c5ef${zw}24ba8392f8dcb766`), true)
})

test('an owner is a GitHub account name (letters, digits, dashes): a host-like or dotted name is not an owner', () => {
  assert.deepEqual(repoLinks('https://github.com/www.evil.example/x https://github.com/a.b/c'), [])
  assert.deepEqual(repoLinks('https://github.com/alice-dev/my.repo_2'), ['alice-dev/my.repo_2'])
})

test('older and other gist forms are gists too: numeric ids, the git form and the raw host', () => {
  assert.equal(hasGistLink('https://gist.github.com/alice/1234567'), true)
  assert.equal(hasGistLink('git@gist.github.com:d8d72b19e0d2c5ef24ba8392f8dcb766.git'), true)
  assert.equal(hasGistLink('https://gist.githubusercontent.com/alice/d8d72b19e0d2c5ef24ba8392f8dcb766/raw/spec.md'), true)
  assert.equal(hasGistLink('https://gist.github.com/alice'), false)
})

test('more invisible characters are stripped: bidi isolates, tag characters, soft hyphen, fillers, control characters', async () => {
  const { withoutInvisible } = await import('../src/text.mjs')
  const hidden = [0x2066, 0x2069, 0x061c, 0xe0041, 0xad, 0x3164, 0xffa0, 0x034f, 0x0007, 0x009b].map((c) => String.fromCodePoint(c)).join('')
  assert.equal(withoutInvisible(`a${hidden}b`), 'ab')
  assert.equal(withoutInvisible('a\tb\nc'), 'a\tb\nc')
})
