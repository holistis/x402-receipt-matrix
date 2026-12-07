import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMatrix } from '../src/build.mjs'
import { toMarkdown, toHtml, disclosure, headline, CAVEAT, LEGEND } from '../src/render.mjs'
import { measureRepo } from '../src/detect.mjs'
import { applyCorrections, measureProposalRepo, NOT_REACHABLE } from '../src/measure.mjs'
import { fakeClient, meta, tree } from './helpers.mjs'

const NOW = Date.parse('2026-11-30T00:00:00Z')
const measured = (paths, over = {}) => ({ repo: 'a/b', found: true, treeReadable: true, truncated: false, fork: false, ...measureRepo(paths, meta(), NOW), ...over })
const proposal = (over = {}) => ({ n: 1, t: 'A format', a: 'alice', c: 10, s: 'open', d: '2026-11-01', repo: 'alice/b', repoLinked: 'alice/b', repoOwnership: 'same account', repoSource: 'text of the proposal', ...over })
const build = (parts = {}) => buildMatrix({ proposals: [proposal()], extra: [], measurements: { 'issue-1': measured(['SPEC.md', 'vectors/a.json']) }, readings: [], measuredOn: '2026-11-30', ...parts })
const confirmation = { format: 'issue-1', by: 'alice', date: '2026-12-01', what: 'Said the row is accurate and asked us to keep it.', link: 'https://x.test/c', where: 'members-only channel' }

test('a confirmation by the maker is attached to its row and counted; one by anyone else stops the build', () => {
  assert.equal(build().rows[0].confirmations.length, 0)
  assert.equal(build().summary.withConfirmationByMaker, 0)
  const m = build({ confirmations: [confirmation] })
  assert.equal(m.rows[0].confirmations.length, 1)
  assert.equal(m.summary.withConfirmationByMaker, 1)
  assert.equal(build({ confirmations: [{ ...confirmation, by: 'Alice' }] }).summary.withConfirmationByMaker, 1)
  assert.throws(() => build({ confirmations: [{ ...confirmation, by: 'mallory' }] }), /only the maker/)
  assert.equal(build({ confirmations: [{ ...confirmation, format: 'issue-2' }] }).summary.withConfirmationByMaker, 0)
})

test('the owner of the measured repository counts as the maker, an owner of another repository does not', () => {
  const other = proposal({ a: 'carol', repo: 'alice/b' })
  const asOwner = buildMatrix({ proposals: [other], extra: [], measurements: { 'issue-1': measured(['SPEC.md']) }, readings: [], confirmations: [confirmation], measuredOn: '2026-11-30' })
  assert.equal(asOwner.summary.withConfirmationByMaker, 1)
  assert.throws(() => buildMatrix({ proposals: [other], extra: [], measurements: { 'issue-1': measured(['SPEC.md']) }, readings: [], confirmations: [{ ...confirmation, by: 'bob' }], measuredOn: '2026-11-30' }), /only the maker/)
})

test('determinism with a confirmation: the same input gives the same bytes', () => {
  assert.equal(JSON.stringify(build({ confirmations: [confirmation] })), JSON.stringify(build({ confirmations: [confirmation] })))
})

test('a measured row has found and no match cells, and the summary carries no found counts', () => {
  const m = build()
  const r = m.rows[0]
  assert.equal(r.cells.spec.value, 'found')
  assert.equal(r.cells.vectors.value, 'found')
  assert.equal(r.cells.verifier.value, 'no match')
  assert.deepEqual(Object.keys(m.summary).sort(), ['readable', 'rows', 'unknown', 'withConfirmationByMaker', 'withIndependentReading', 'withIndependentReadingNotByUs'])
})

test('no measurement, an unreadable tree, an unattributed repository and a fork are all unknown, each with a reason', () => {
  const none = build({ measurements: {} }).rows[0].cells.spec
  assert.equal(none.value, 'unknown'); assert.match(none.reason, /no repository found/)
  const unreadable = build({ measurements: { 'issue-1': { repo: 'a/b', found: true, treeReadable: false, reason: 'file tree not readable' } } }).rows[0].cells.spec
  assert.equal(unreadable.value, 'unknown'); assert.match(unreadable.reason, /not readable/)
  const notAttributed = build({ measurements: { 'issue-1': { repo: 'x/y', found: false, reason: 'belongs to another account' } } }).rows[0].cells.spec
  assert.equal(notAttributed.value, 'unknown'); assert.match(notAttributed.reason, /another account/)
  const fork = build({ measurements: { 'issue-1': measured(['SPEC.md'], { fork: true }) } }).rows[0].cells.spec
  assert.equal(fork.value, 'unknown'); assert.match(fork.reason, /fork/)
})

test('determinism: the same input gives byte-for-byte the same matrix, Markdown and page', () => {
  const a = build(); const b = build()
  assert.equal(JSON.stringify(a), JSON.stringify(b))
  assert.equal(toMarkdown(a), toMarkdown(b))
  assert.equal(toHtml(a), toHtml(b))
})

test('rows are in issue order whatever their comment count or author; independent readings counted only when the reader is not the author', () => {
  const m = buildMatrix({
    proposals: [proposal({ n: 1, c: 5 }), proposal({ n: 2, c: 50, a: 'bob', repo: 'bob/b' }), proposal({ n: 3, c: 5, a: 'holistis', repo: 'holistis/b' })],
    extra: [], measurements: {}, measuredOn: '2026-11-30',
    readings: [{ format: 'issue-1', reader: 'alice', ours: false, date: '2026-11', what: 'self', link: 'https://x.test/a' }, { format: 'issue-2', reader: 'holistis', ours: true, date: '2026-11', what: 'ours', link: 'https://x.test/b' }],
  })
  assert.deepEqual(m.rows.map((r) => r.id), ['issue-1', 'issue-2', 'issue-3'])
  assert.equal(m.rows[0].readings[0].independent, false)
  assert.equal(m.rows[1].readings[0].independent, true)
  assert.equal(m.summary.withIndependentReading, 1)
  assert.equal(m.summary.withIndependentReadingNotByUs, 0)
})

test('hostile text from outside cannot break the page or the table', () => {
  const evil = '<script>alert(1)</script> "quoted" | pipe `tick` *star* [link](javascript:alert(1))'
  const m = build({ proposals: [proposal({ t: evil, a: evil })] })
  const html = toHtml(m)
  assert.equal(html.includes('<script>alert'), false)
  assert.ok(html.includes('&lt;script&gt;'))
  const md = toMarkdown(m)
  assert.equal(md.split('\n').filter((l) => l.startsWith('| ') && l.includes('script')).every((l) => !/[^\\]\|[^|]*pipe/.test(l)), true)
  assert.equal(/(?<!\\)\]\(javascript:/.test(md), false) // an escaped bracket is text, not a link
})

test('a link that is not https is not rendered as a link', () => {
  const m = build({ readings: [{ format: 'issue-1', reader: 'bob', ours: false, date: '2026', what: 'x', link: 'javascript:alert(1)' }] })
  assert.equal(toHtml(m).includes('href="javascript:'), false)
  assert.equal(toMarkdown(m).includes('(javascript:'), false)
})

test('a correction shows in the cell and in the hover text; a correction whose path is not in the tree stops the run', () => {
  const m = measured(['README.md'])
  assert.throws(() => applyCorrections(m, ['README.md'], [{ id: 'x', column: 'spec', evidencePath: 'SPEC-nope.md', reason: 'r' }]), /not in the file tree/)
  const ok = applyCorrections(measured(['action-receipt.md']), ['action-receipt.md'], [{ id: 'x', column: 'spec', evidencePath: 'action-receipt.md', reason: 'the spec has another name' }])
  const row = buildMatrix({ proposals: [proposal()], extra: [], measurements: { 'issue-1': ok }, readings: [], measuredOn: '2026-11-30' }).rows[0]
  assert.equal(row.cells.spec.value, 'found')
  assert.equal(row.cells.spec.correction, 'the spec has another name')
  assert.ok(toHtml(buildMatrix({ proposals: [proposal()], extra: [], measurements: { 'issue-1': ok }, readings: [], measuredOn: '2026-11-30' })).includes('corrected manually'))
})

test('measureProposalRepo: not found, unreadable tree, notMeasured reason, and a path prefix for a monorepo', async () => {
  assert.deepEqual(await measureProposalRepo(fakeClient({}), 'a/b', NOW), { repo: 'a/b', found: false, reason: NOT_REACHABLE })
  assert.match(NOT_REACHABLE, /without login/)
  const empty = await measureProposalRepo(fakeClient({ '/repos/a/b': meta() }), 'a/b', NOW)
  assert.equal(empty.treeReadable, false)
  assert.equal((await measureProposalRepo(fakeClient({}), 'a/b', NOW, { notMeasured: 'lives in a draft pull request' })).reason, 'lives in a draft pull request')
  const client = fakeClient({ '/repos/a/b': meta(), '/repos/a/b/git/trees/main?recursive=1': tree('packages/p/SPEC.md', 'other/vectors/a.json') })
  const r = await measureProposalRepo(client, 'a/b', NOW, { path: 'packages/p' })
  assert.equal(r.spec.found, true)
  assert.equal(r.vectors.found, false)
})

// babyblueviper1/invinoveritas, x402-receipt-matrix issue 2: without a path, the whole repository is read, so a sibling
// example format's SPEC.md and verifier are found for a row that owns neither. The fix is a path in extra-formats.json.
test('measureProposalRepo without a path can find a sibling format in the same repository; a path scoped to the proposal\'s own folder excludes it', async () => {
  const client = fakeClient({
    '/repos/a/b': meta(),
    '/repos/a/b/git/trees/main?recursive=1': tree(
      'examples/payment-receipt/delivered-resource/terms.json',
      'examples/decision-receipt/SPEC.md',
      'examples/ag2-preflight-verification/preflight_verifier.py',
    ),
  })
  const whole = await measureProposalRepo(client, 'a/b', NOW)
  assert.equal(whole.spec.found, true, 'whole-repository mode finds the sibling folder\'s SPEC.md')
  assert.equal(whole.verifier.found, true, 'whole-repository mode finds the sibling folder\'s verifier')
  const scoped = await measureProposalRepo(client, 'a/b', NOW, { path: 'examples/payment-receipt/delivered-resource' })
  assert.equal(scoped.spec.found, false, 'scoped to its own folder, the sibling SPEC.md no longer counts')
  assert.equal(scoped.verifier.found, false, 'scoped to its own folder, the sibling verifier no longer counts')
})

test('a reader who only ran the author\'s own example is shown but does not count as independent; the author never counts', () => {
  const readings = [
    { format: 'issue-1', reader: 'bob', ours: false, kind: 'ran-authors-code', date: '2026-09', what: 'ran the example of the author', link: 'https://x.test/a' },
    { format: 'issue-1', reader: 'Alice', ours: false, kind: 'reimplementation', date: '2026-09', what: 'the author checking own work', link: 'https://x.test/b' },
  ]
  const m = build({ readings })
  const [ran, self] = m.rows[0].readings
  assert.deepEqual([ran.byAuthor, ran.independent, self.byAuthor, self.independent], [false, false, true, false])
  assert.equal(m.summary.withIndependentReading, 0)
  assert.ok(toMarkdown(m).includes('ran the format\'s own example'))
  const real = build({ readings: [{ ...readings[0], kind: 'reimplementation' }] })
  assert.equal(real.summary.withIndependentReading, 1)
})

test('a truncated file list keeps a manual correction, a readable row is one where at least one question was answered, and the owner of the repository counts as the author', () => {
  const truncatedWithRetraction = applyCorrections(measured(['README.md'], { truncated: true }), ['README.md'], [{ id: 'x', column: 'spec', result: 'no match', reason: 'a long enough reason', date: '2026-12-01' }])
  const row = build({ measurements: { 'issue-1': truncatedWithRetraction } }).rows[0]
  assert.equal(row.cells.spec.value, 'no match')
  assert.equal(row.cells.spec.correctedOn, '2026-12-01')
  assert.equal(row.cells.vectors.value, 'unknown')
  const m = build({ measurements: { 'issue-1': measured(['SPEC.md'], { truncated: true }) } })
  assert.equal(m.summary.readable, 1)
  const owner = build({ readings: [{ format: 'issue-1', reader: 'Alice', ours: false, kind: 'reimplementation', date: '2026-11', what: 'the owner of the repository', link: 'https://x.test/a' }], proposals: [proposal({ a: 'someone', repo: 'alice/b' })] })
  assert.equal(owner.rows[0].readings[0].byAuthor, true)
})

test('rows come out in the same order whatever the language of the machine, and the output carries no comment count', () => {
  const handChosen = (id) => ({ id, name: id, author: id, repo: id + '/' + id, sourceUrl: 'https://x.test', sourceName: 'x', ours: false, why: 'a reason that is long enough' })
  const m = build({ proposals: [proposal({ n: 11 }), proposal({ n: 2 })], extra: [handChosen('b-extra'), handChosen('a-extra')] })
  assert.deepEqual(m.rows.map((r) => r.id), ['issue-2', 'issue-11', 'a-extra', 'b-extra'])
  assert.equal(JSON.stringify(m).includes('"comments"'), false, 'no comment count as a field')
})
