// The rows a reader could be wronged by, and the inputs that must stop the run instead of making a wrong row without a sound.
import test from 'node:test'
import assert from 'node:assert/strict'
import { runPipeline, GIST_REASON } from '../src/pipeline.mjs'
import { fakeClient, meta, tree } from './helpers.mjs'

const NOW = '2026-11-30T12:00:00Z'
const GIST = 'd8d72b19e0d2c5ef24ba8392f8dcb766'
const issues = [
  { n: 1, t: 'Delivery receipt format', a: 'alice', c: 20, s: 'open', d: '2026-10-01' },
  { n: 2, t: 'Dispute evidence layer', a: 'bob', c: 15, s: 'open', d: '2026-10-02' },
  { n: 3, t: 'Escrow scheme', a: 'carol', c: 9, s: 'closed', d: '2026-10-03' },
  { n: 4, t: 'Unrelated', a: 'dave', c: 99, s: 'open', d: '2026-10-04' },
]
const world = () => fakeClient({
  '/repos/x402-foundation/x402/issues/1': { body: 'code: https://github.com/alice/fmt' },
  '/repos/x402-foundation/x402/issues/2': { body: 'based on https://github.com/standards/ref' },
  '/repos/x402-foundation/x402/issues/3': { body: 'no link' },
  '/repos/alice/fmt': meta(), '/repos/alice/fmt/git/trees/main?recursive=1': tree('SPEC.md', 'vectors/a.json', 'verify.mjs', 'test/a.test.mjs'),
  '/repos/ours/pkg': meta(), '/repos/ours/pkg/git/trees/main?recursive=1': tree('packages/p/SPEC.md'),
})
const base = { now: NOW, readings: [], corrections: [], extra: [] }
const extraFormat = { name: 'X', author: 'x', repo: 'ours/pkg', sourceUrl: 'https://example.test/x', sourceName: 'x', ours: false, why: 'a reason long enough' }

test('planted fault: a gist is reported as a gist, never as a deleted or private repository, and its id is not kept', async () => {
  const client = fakeClient({ '/repos/x402-foundation/x402/issues/1': { body: `spec: https://gist.github.com/alice/${GIST}` } })
  const { matrix } = await runPipeline({ ...base, client, issues: [issues[0]] })
  const row = matrix.rows[0]
  assert.equal(row.linkedGist, true)
  assert.equal(row.repoLinked, null)
  assert.equal(row.cells.spec.value, 'unknown')
  assert.equal(row.cells.spec.reason, GIST_REASON)
  assert.equal(JSON.stringify(matrix).includes(GIST), false)
  assert.equal(client.asked.some((p) => p.includes(GIST)), false)
})

test('a repository that answers 404 says it is not reachable without login, and does not claim it was deleted', async () => {
  const client = fakeClient({ '/repos/x402-foundation/x402/issues/1': { body: 'code: https://github.com/alice/gone' } })
  const { matrix } = await runPipeline({ ...base, client, issues: [issues[0]] })
  const reason = matrix.rows[0].cells.spec.reason
  assert.match(reason, /not reachable without login/)
  assert.doesNotMatch(reason, /not found/)
})

test('an attribution with a public link makes a foreign repository the proposal\'s own, and says where that came from', async () => {
  const attributions = [{ id: 'issue-2', repo: 'alice/fmt', evidenceUrl: 'https://github.com/x402-foundation/x402/issues/2#issuecomment-1', date: '2026-12-01', by: 'the author, in a public comment' }]
  const { matrix } = await runPipeline({ ...base, client: world(), issues, attributions })
  const row = matrix.rows.find((r) => r.id === 'issue-2')
  assert.equal(row.repo, 'alice/fmt')
  assert.equal(row.cells.spec.value, 'found')
  assert.match(row.repoSource, /confirmed in public: https:\/\/github.com\/x402-foundation/)
  assert.equal(row.repoOwnership, 'confirmed in public')
})

test('planted fault: an attribution or an exclusion that matches no row stops the run', async () => {
  const stale = { id: 'issue-99', repo: 'a/b', evidenceUrl: 'https://example.test/x', date: '2026-12-01', by: 'someone' }
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, attributions: [stale] }), /attribution issue-99 does not match/)
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, exclusions: [{ id: 'issue-4', reason: 'not a format', date: '2026-12-01', by: 'x' }] }), /exclusion issue-4 does not match/)
})

test('a row removed on request is gone from the table and counted, and the count of matches stays honest', async () => {
  const { matrix } = await runPipeline({ ...base, client: world(), issues, exclusions: [{ id: 'issue-3', reason: 'asked to be removed', date: '2026-12-01', by: 'the author' }] })
  assert.equal(matrix.rows.some((r) => r.id === 'issue-3'), false)
  assert.deepEqual([matrix.selection.matched, matrix.selection.shown, matrix.selection.removedOnRequest], [3, 2, 1])
})

test('planted fault: duplicate row ids, an extra that uses an issue id, an orphan reading and a reader that is not a plain name all stop the run', async () => {
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, extra: [{ ...extraFormat, id: 'dup' }, { ...extraFormat, id: 'dup' }] }), /two rows have the id dup/)
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, extra: [{ ...extraFormat, id: 'issue-1' }] }), /two rows have the id issue-1/)
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, extra: [{ ...extraFormat, id: 'issue-77' }] }), /may not use the issue id/)
  const reading = { format: 'issue-999', reader: 'bob', ours: false, date: '2026-11', what: 'something that was read', link: 'https://x.test/a' }
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, readings: [reading] }), /does not match a row/)
  for (const reader of ['', 'alice ', 'bob' + String.fromCharCode(0x200b), null]) {
    await assert.rejects(() => runPipeline({ ...base, client: world(), issues, readings: [{ ...reading, format: 'issue-1', reader }] }), /plain account name/)
  }
})

test('planted fault: an empty selection, or an extra path that matches no file, stops the run instead of writing an empty or all-"no match" table', async () => {
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues: [issues[3]] }), /no issue was selected/)
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, extra: [{ ...extraFormat, id: 'ours-fmt', path: 'packages/q' }] }), /matches no file/)
})

test('planted fault: a correction for a column that does not exist stops the run, a retraction turns a found into "no match"', async () => {
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, corrections: [{ id: 'issue-1', column: 'specs', evidencePath: 'SPEC.md', reason: 'a long enough reason' }] }), /unknown column specs/)
  const retract = [{ id: 'issue-1', column: 'spec', result: 'no match', reason: 'SPEC.md is a placeholder, there is no specification', by: 'a reader' }]
  const { matrix } = await runPipeline({ ...base, client: world(), issues, corrections: retract })
  const spec = matrix.rows.find((r) => r.id === 'issue-1').cells.spec
  assert.equal(spec.value, 'no match')
  assert.match(spec.correction, /placeholder/)
})

test('a truncated file list never says "no match": a file that is missing cannot be told from a file that was not listed', async () => {
  const client = fakeClient({
    '/repos/x402-foundation/x402/issues/1': { body: 'code: https://github.com/alice/fmt' },
    '/repos/alice/fmt': meta(), '/repos/alice/fmt/git/trees/main?recursive=1': { ...tree('SPEC.md'), truncated: true },
  })
  const { matrix } = await runPipeline({ ...base, client, issues: [issues[0]] })
  const cells = matrix.rows[0].cells
  assert.equal(cells.spec.value, 'found')
  assert.equal(cells.vectors.value, 'unknown')
  assert.match(cells.vectors.reason, /truncated/)
})

test('a blocked repository (the client answers null for it) is one unknown row, and the other rows are still measured', async () => {
  const client = fakeClient({
    '/repos/x402-foundation/x402/issues/1': { body: 'code: https://github.com/alice/fmt' },
    '/repos/x402-foundation/x402/issues/2': { body: 'code: https://github.com/bob/blocked' },
    '/repos/alice/fmt': meta(), '/repos/alice/fmt/git/trees/main?recursive=1': tree('SPEC.md'),
  }, { '/orgs/bob/public_members/bob': 404 })
  const { matrix } = await runPipeline({ ...base, client, issues: issues.slice(0, 2) })
  assert.equal(matrix.rows.find((r) => r.id === 'issue-1').cells.spec.value, 'found')
  assert.equal(matrix.rows.find((r) => r.id === 'issue-2').cells.spec.value, 'unknown')
})
