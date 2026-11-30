import test from 'node:test'
import assert from 'node:assert/strict'
import { selectProposals, findRepo, SELECTION } from '../src/collect.mjs'
import { determineOwnership, isAttributed } from '../src/ownership.mjs'
import { fakeClient } from './helpers.mjs'

const issue = (n, t, a, c) => ({ n, t, a, c, s: 'open', d: '2026-11-01' })

test('selectProposals keeps themed issues with enough comments, sorted by comments then number, capped', () => {
  const issues = [issue(5, 'Delivery receipt proposal', 'a', 30), issue(2, 'Dispute evidence', 'b', 30), issue(9, 'Escrow scheme', 'c', 9), issue(7, 'Unrelated feature', 'd', 99), issue(8, 'Receipt format', 'e', 3)]
  assert.deepEqual(selectProposals(issues).map((x) => x.n), [2, 5, 9])
  assert.deepEqual(selectProposals(issues, { ...SELECTION, max: 1 }).map((x) => x.n), [2])
})

test('planted fault: a bot author is excluded even with many comments, and a missing comment count is zero', () => {
  const issues = [issue(1, 'Receipt drift', 'PhilBot402', 500), issue(2, 'Receipt thing', 'x', undefined)]
  assert.deepEqual(selectProposals(issues), [])
})

test('findRepo takes the author\'s own repository from the text of the proposal', async () => {
  const client = fakeClient({ '/repos/x402-foundation/x402/issues/10': { body: 'Spec at https://github.com/alice/receipts and see https://github.com/bob/ref' } })
  assert.deepEqual(await findRepo(client, issue(10, 't', 'alice', 0)), { repo: 'alice/receipts', source: 'text of the proposal', links: ['alice/receipts', 'bob/ref'] })
})

test('findRepo falls back to the author\'s own comment, and says so', async () => {
  const client = fakeClient({
    '/repos/x402-foundation/x402/issues/11': { body: 'no link here' },
    '/repos/x402-foundation/x402/issues/11/comments?per_page=100': [{ user: { login: 'Alice' }, body: 'code: github.com/alice/impl' }, { user: { login: 'zed' }, body: 'github.com/zed/other' }],
  })
  const r = await findRepo(client, issue(11, 't', 'alice', 2))
  assert.equal(r.repo, 'alice/impl')
  assert.equal(r.source, "author's own comment")
  assert.deepEqual(r.links, ['alice/impl'])
})

test('findRepo returns null when there is no link at all, and does not ask for comments of an issue without comments', async () => {
  const client = fakeClient({ '/repos/x402-foundation/x402/issues/12': { body: 'text only' } })
  assert.deepEqual(await findRepo(client, issue(12, 't', 'alice', 0)), { repo: null, source: null, links: [] })
  assert.equal(client.asked.some((p) => p.includes('/comments')), false)
})

test('findRepo prefers a foreign link from the text over nothing, but marks the source', async () => {
  const client = fakeClient({ '/repos/x402-foundation/x402/issues/13': { body: 'based on github.com/bob/ref' } })
  const r = await findRepo(client, issue(13, 't', 'alice', 0))
  assert.equal(r.repo, 'bob/ref')
  assert.equal(r.source, 'text of the proposal')
})

test('determineOwnership: same account, organisation with a public member, or another account', async () => {
  const client = fakeClient({}, { '/orgs/acme/public_members/alice': 204, '/orgs/other/public_members/alice': 404 })
  assert.deepEqual(await determineOwnership(client, 'Alice/x', 'alice'), { kind: 'same account' })
  assert.deepEqual(await determineOwnership(client, 'acme/x', 'alice'), { kind: 'organisation where the author is a public member' })
  assert.deepEqual(await determineOwnership(client, 'other/x', 'alice'), { kind: 'another account' })
  assert.equal(isAttributed('same account'), true)
  assert.equal(isAttributed('organisation where the author is a public member'), true)
  assert.equal(isAttributed('another account'), false)
  assert.equal(isAttributed(null), false)
})

// ---- reading the issue list ----
import { slimIssue, fetchAllIssues } from '../src/collect.mjs'

const apiIssue = (n, extra = {}) => ({ number: n, title: `t${n}`, state: 'open', user: { login: 'alice' }, created_at: '2026-11-0' + (n % 9 + 1) + 'T10:00:00Z', comments: n, ...extra })
const pagePath = (p) => `/repos/x402-foundation/x402/issues?state=all&per_page=100&sort=created&direction=asc&page=${p}`

test('slimIssue keeps number, title, state, author, date and comment count, and survives a missing user', () => {
  assert.deepEqual(slimIssue(apiIssue(3)), { n: 3, t: 't3', s: 'open', a: 'alice', d: '2026-11-04', c: 3 })
  assert.equal(slimIssue(apiIssue(1, { user: null })).a, '')
  assert.equal(slimIssue(apiIssue(1, { comments: undefined })).c, 0)
})

test('fetchAllIssues reads pages until an empty page, and leaves pull requests out', async () => {
  const client = fakeClient({ [pagePath(1)]: [apiIssue(1), apiIssue(2, { pull_request: {} })], [pagePath(2)]: [apiIssue(3)], [pagePath(3)]: [] })
  assert.deepEqual((await fetchAllIssues(client)).map((i) => i.n), [1, 3])
})

test('planted fault: an unreadable page stops the run, and so does a list that never ends', async () => {
  await assert.rejects(() => fetchAllIssues(fakeClient({ [pagePath(1)]: [apiIssue(1)] })), /page 2 could not be read/)
  const endless = fakeClient(Object.fromEntries([1, 2, 3].map((p) => [pagePath(p), [apiIssue(p)]])))
  await assert.rejects(() => fetchAllIssues(endless, { maxPages: 3 }), /refusing to work from a partial list/)
})
