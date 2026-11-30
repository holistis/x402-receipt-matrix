import test from 'node:test'
import assert from 'node:assert/strict'
import { runPipeline } from '../src/pipeline.mjs'
import { fakeClient, meta, tree } from './helpers.mjs'

const NOW = '2026-11-30T12:00:00Z'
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
  '/repos/ours/pkg': meta(), '/repos/ours/pkg/git/trees/main?recursive=1': tree('packages/p/SPEC.md', 'other/verify.mjs'),
})

test('end to end with a fake GitHub: attributed repo measured, foreign repo not attributed, no link unknown, extra formats measured with a path', async () => {
  const client = world()
  const { matrix, measurements } = await runPipeline({
    client, now: NOW, issues, readings: [], corrections: [],
    extra: [{ id: 'ours-fmt', name: 'Ours', author: 'ours', repo: 'ours/pkg', sourceUrl: 'https://example.test/x', sourceName: 'x', ours: true, path: 'packages/p' }],
  })
  const row = (id) => matrix.rows.find((r) => r.id === id)
  assert.equal(row('issue-1').cells.spec.value, 'found')
  assert.equal(row('issue-1').cells.verifier.value, 'found')
  assert.equal(row('issue-2').cells.spec.value, 'unknown')
  assert.match(row('issue-2').cells.spec.reason, /belongs to another account/)
  assert.equal(row('issue-2').repo, null)
  assert.equal(row('issue-2').repoLinked, 'standards/ref')
  assert.equal(row('issue-3').cells.spec.value, 'unknown')
  assert.equal(matrix.rows.some((r) => r.id === 'issue-4'), false)
  assert.equal(row('ours-fmt').cells.spec.value, 'found')
  assert.equal(row('ours-fmt').cells.verifier.value, 'not found') // verify.mjs is outside the path
  assert.equal(measurements['issue-1'].repo, 'alice/fmt')
})

test('a stale correction (its row has no readable repository) stops the pipeline', async () => {
  await assert.rejects(() => runPipeline({ client: world(), now: NOW, issues, readings: [], extra: [], corrections: [{ id: 'issue-3', column: 'spec', evidencePath: 'SPEC.md', reason: 'r' }] }), /was not applied/)
})

test('a correction pointing at a file that is not in the tree stops the pipeline', async () => {
  await assert.rejects(() => runPipeline({ client: world(), now: NOW, issues, readings: [], extra: [], corrections: [{ id: 'issue-1', column: 'spec', evidencePath: 'gone.md', reason: 'r' }] }), /not in the file tree/)
})

test('a correction on an attributed repository turns not found into found', async () => {
  const { matrix } = await runPipeline({ client: world(), now: NOW, issues, readings: [], extra: [], corrections: [{ id: 'issue-1', column: 'tests', evidencePath: 'SPEC.md', reason: 'hand check' }] })
  assert.equal(matrix.rows.find((r) => r.id === 'issue-1').cells.tests.correction, 'hand check')
})

test('the pipeline asks GitHub for each thing once: no repeated requests for the same path', async () => {
  const client = world()
  await runPipeline({ client, now: NOW, issues, readings: [], corrections: [], extra: [] })
  assert.equal(new Set(client.asked).size, client.asked.length)
})
