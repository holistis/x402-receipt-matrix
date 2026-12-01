import test from 'node:test'
import assert from 'node:assert/strict'
import { selectProposals, findRepo, SELECTION, countMatching } from '../src/collect.mjs'
import { determineOwnership, isAttributed } from '../src/ownership.mjs'
import { fakeClient } from './helpers.mjs'

const issue = (n, t, a, c) => ({ n, t, a, c, s: 'open', d: '2026-11-01' })

test('selectProposals keeps themed issues with enough comments, sorted by comments then number, capped', () => {
  const issues = [issue(5, 'Delivery receipt proposal', 'a', 30), issue(2, 'Dispute evidence', 'b', 30), issue(9, 'Escrow scheme', 'c', 9), issue(7, 'Unrelated feature', 'd', 99), issue(8, 'Receipt format', 'e', 3)]
  assert.deepEqual(selectProposals(issues).map((x) => x.n), [2, 5, 9])
  assert.deepEqual(selectProposals(issues, { ...SELECTION, max: 1 }).map((x) => x.n), [2])
})

test('planted fault: a bot account is excluded even with many comments, a missing comment count is zero', () => {
  const issues = [issue(1, 'Receipt drift', 'dependabot[bot]', 500), issue(2, 'Receipt thing', 'x', undefined), issue(3, 'Receipt more', 'release-bot', 400)]
  assert.deepEqual(selectProposals(issues), [])
})

test('a person whose name merely contains "bot" is not a bot account', () => {
  const issues = [issue(1, 'Receipt a', 'abbott', 20), issue(2, 'Receipt b', 'robotics-lab', 20), issue(3, 'Receipt c', 'PhilBot402', 20)]
  assert.deepEqual(selectProposals(issues).map((x) => x.n), [1, 2, 3])
})

test('the cap is a safety net, not a filter; removals on request are taken out; the count of matches is before both', () => {
  const issues = [issue(1, 'Receipt a', 'a', 20), issue(2, 'Receipt b', 'b', 30), issue(3, 'Receipt c', 'c', 25), issue(4, 'Other', 'd', 99)]
  assert.deepEqual(selectProposals(issues).map((x) => x.n), [2, 3, 1])
  assert.deepEqual(selectProposals(issues, undefined, ['issue-2']).map((x) => x.n), [3, 1])
  assert.deepEqual(selectProposals(issues, { ...SELECTION, max: 2 }).map((x) => x.n), [2, 3])
  assert.equal(countMatching(issues), 3)
})

test('the theme rule takes receipts and disputes but not a bare "trust", "reputation" or "proof"', () => {
  for (const t of ['Delivery receipt format', 'Dispute evidence layer', 'proof-of-delivery', 'Escrow scheme', 'Signed attestation']) assert.equal(SELECTION.themeRegex.test(t), true, t)
  for (const t of ['Cold-start trust for agents', 'Reputation layer', 'Payout address proofs', 'LATAM compliance via TrustBoost']) assert.equal(SELECTION.themeRegex.test(t), false, t)
})

test('findRepo reads every page of comments, so a link in comment 150 is found', async () => {
  const noise = { user: { login: 'zed' }, body: 'noise' }
  const page1 = Array.from({ length: 100 }, () => noise)
  const page2 = [...Array.from({ length: 49 }, () => noise), { user: { login: 'alice' }, body: 'code: github.com/alice/late' }]
  const client = fakeClient({
    '/repos/x402-foundation/x402/issues/30': { body: 'text only' },
    '/repos/x402-foundation/x402/issues/30/comments?per_page=100': page1,
    '/repos/x402-foundation/x402/issues/30/comments?per_page=100&page=2': page2,
  })
  assert.equal((await findRepo(client, issue(30, 't', 'alice', 150))).repo, 'alice/late')
  const odd = fakeClient({ '/repos/x402-foundation/x402/issues/31': { body: 'x' }, '/repos/x402-foundation/x402/issues/31/comments?per_page=100': { not: 'a list' } })
  assert.equal((await findRepo(odd, issue(31, 't', 'alice', 3))).repo, null)
})

test('the first page of issues being empty is an error, not an empty list', async () => {
  await assert.rejects(() => fetchAllIssues({ get: async () => [] }), /first page of issues is empty/)
})

test('findRepo takes the author\'s own repository from the text of the proposal', async () => {
  const client = fakeClient({ '/repos/x402-foundation/x402/issues/10': { body: 'Spec at https://github.com/alice/receipts and see https://github.com/bob/ref' } })
  assert.deepEqual(await findRepo(client, issue(10, 't', 'alice', 0)), { repo: 'alice/receipts', source: 'text of the proposal', links: ['alice/receipts', 'bob/ref'], gist: false })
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
  assert.deepEqual(await findRepo(client, issue(12, 't', 'alice', 0)), { repo: null, source: null, links: [], gist: false, incomplete: false })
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
  assert.equal(slimIssue(apiIssue(1, { user: null })).a, 'ghost')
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

test('findRepo reports a gist link when there is no repository, from the text or from the author\'s own comment, never from someone else\'s', async () => {
  const id = 'd8d72b19e0d2c5ef24ba8392f8dcb766'
  const inText = fakeClient({ '/repos/x402-foundation/x402/issues/20': { body: `spec: https://gist.github.com/alice/${id}` } })
  assert.deepEqual(await findRepo(inText, issue(20, 't', 'alice', 0)), { repo: null, source: null, links: [], gist: true, incomplete: false })
  const inComment = fakeClient({
    '/repos/x402-foundation/x402/issues/21': { body: 'text only' },
    '/repos/x402-foundation/x402/issues/21/comments?per_page=100': [{ user: { login: 'alice' }, body: `https://gist.github.com/alice/${id}` }],
  })
  assert.equal((await findRepo(inComment, issue(21, 't', 'alice', 1))).gist, true)
  const foreign = fakeClient({
    '/repos/x402-foundation/x402/issues/22': { body: 'text only' },
    '/repos/x402-foundation/x402/issues/22/comments?per_page=100': [{ user: { login: 'zed' }, body: `https://gist.github.com/zed/${id}` }],
  })
  assert.equal((await findRepo(foreign, issue(22, 't', 'alice', 1))).gist, false)
})

test('findRepo does not call it a gist when a repository was found next to it', async () => {
  const id = 'd8d72b19e0d2c5ef24ba8392f8dcb766'
  const client = fakeClient({ '/repos/x402-foundation/x402/issues/23': { body: `https://gist.github.com/alice/${id} and https://github.com/alice/receipts` } })
  const r = await findRepo(client, issue(23, 't', 'alice', 0))
  assert.equal(r.repo, 'alice/receipts')
  assert.equal(r.gist, false)
})

test('planted fault: an unreadable or capped comment list is "incomplete", not "no repository"', async () => {
  const base = { '/repos/x402-foundation/x402/issues/40': { body: 'text only' } }
  const blocked = fakeClient({ ...base, '/repos/x402-foundation/x402/issues/40/comments?per_page=100': null })
  assert.equal((await findRepo(blocked, issue(40, 't', 'alice', 5))).incomplete, true)
  const full = Array.from({ length: 100 }, () => ({ user: { login: 'zed' }, body: 'noise' }))
  const capped = { ...base }
  for (let p = 1; p <= 10; p++) capped['/repos/x402-foundation/x402/issues/40/comments?per_page=100' + (p > 1 ? '&page=' + p : '')] = full
  assert.equal((await findRepo(fakeClient(capped), issue(40, 't', 'alice', 1000))).incomplete, true)
  const secondPageGone = fakeClient({ ...base, '/repos/x402-foundation/x402/issues/40/comments?per_page=100': full })
  assert.equal((await findRepo(secondPageGone, issue(40, 't', 'alice', 150))).incomplete, true)
  const fine = fakeClient({ ...base, '/repos/x402-foundation/x402/issues/40/comments?per_page=100': [{ user: { login: 'zed' }, body: 'x' }] })
  assert.equal((await findRepo(fine, issue(40, 't', 'alice', 1))).incomplete, false)
})
