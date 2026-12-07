// The rows a reader could be wronged by, and the inputs that must stop the run instead of making a wrong row without a sound.
import test from 'node:test'
import assert from 'node:assert/strict'
import { runPipeline, GIST_REASON, INCOMPLETE_REASON } from '../src/pipeline.mjs'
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
const confirmation = { format: 'issue-1', by: 'alice', date: '2026-12-01', what: 'Said the row is accurate and asked us to keep it.', link: 'https://x.test/c', where: 'members-only channel' }

test('a confirmation by the maker reaches the row, and a bad one stops the run instead of making a wrong row', async () => {
  const run = (confirmations) => runPipeline({ ...base, client: world(), issues, confirmations })
  const { matrix } = await run([confirmation])
  assert.equal(matrix.rows.find((r) => r.id === 'issue-1').confirmations.length, 1)
  assert.equal(matrix.summary.withConfirmationByMaker, 1)
  assert.equal((await run([])).matrix.summary.withConfirmationByMaker, 0)
  const faults = [
    ['an unknown row', { ...confirmation, format: 'issue-999' }, /does not match a row/],
    ['a reader name that is not a plain account name', { ...confirmation, by: 'a b' }, /plain account name/],
    ['someone who is not the maker', { ...confirmation, by: 'bob' }, /only the maker/],
    ['a link that is not https', { ...confirmation, link: 'http://x.test/c' }, /https/],
    ['no place where it was said', { ...confirmation, where: ' ' }, /say where/],
    ['a date that does not exist', { ...confirmation, date: '2026-02-31' }, /calendar date/],
    ['a date with a time in it', { ...confirmation, date: '2026-12-01T10:00:00Z' }, /calendar date/],
  ]
  for (const [name, bad, pattern] of faults) await assert.rejects(run([bad]), pattern, name)
  await assert.rejects(run([confirmation, confirmation]), /listed twice/)
})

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

// A statement of the author in public, as the fake GitHub answers it.
const statement = (id, login, body) => ({ [`/repos/x402-foundation/x402/issues/comments/${id}`]: { user: { login }, body } })
const claim = { id: 'issue-2', repo: 'alice/fmt', evidenceUrl: 'https://github.com/x402-foundation/x402/issues/2#issuecomment-11', date: '2026-12-01', by: 'the author, in a public comment' }
const withStatement = (login, body) => {
  const c = world()
  const answers = statement(11, login, body)
  const get = c.get.bind(c)
  c.get = async (p) => (p in answers ? answers[p] : get(p))
  return c
}

test('an attribution backed by the author\'s own public comment makes a foreign repository the proposal\'s own, and says where that came from', async () => {
  const client = withStatement('bob', 'my code lives at https://github.com/alice/fmt')
  const { matrix } = await runPipeline({ ...base, client, issues, attributions: [claim] })
  const row = matrix.rows.find((r) => r.id === 'issue-2')
  assert.equal(row.repo, 'alice/fmt')
  assert.equal(row.cells.spec.value, 'found')
  assert.match(row.repoSource, /confirmed in public: https:\/\/github.com\/x402-foundation/)
  assert.equal(row.repoOwnership, 'confirmed in public')
})

test('planted fault: a forged attribution is refused: someone else wrote it, it does not mention the repository, the link is not a GitHub statement, or the comment is gone', async () => {
  const forged = [
    [withStatement('mallory', 'my code lives at alice/fmt'), claim, /written by mallory, not by bob/],
    [withStatement('bob', 'nothing about a repository'), claim, /does not mention alice\/fmt/],
    [withStatement('bob', 'alice/fmt'), { ...claim, evidenceUrl: 'https://example.com/anything' }, /not a GitHub issue, pull request or comment/],
    [world(), claim, /could not be read/],
  ]
  for (const [client, attribution, message] of forged) await assert.rejects(() => runPipeline({ ...base, client, issues, attributions: [attribution] }), message)
})

test('a lenient run ignores an attribution it cannot verify and says so in the warnings; a strict run stops', async () => {
  const { matrix } = await runPipeline({ ...base, client: world(), issues, attributions: [claim], lenient: true })
  assert.equal(matrix.rows.find((r) => r.id === 'issue-2').repo, null)
  assert.ok(matrix.warnings.some((w) => /attribution issue-2 ignored/.test(w)), matrix.warnings.join('\n'))
})

test('planted fault: an attribution to a standards account, a malformed one, two for one row, or one for no row all stop the run', async () => {
  const client = withStatement('bob', 'alice/fmt')
  await assert.rejects(() => runPipeline({ ...base, client, issues, attributions: [{ ...claim, repo: 'x402-foundation/x402' }] }), /standards or platform account/)
  await assert.rejects(() => runPipeline({ ...base, client, issues, attributions: [{ id: 'issue-2' }] }), /needs a repo like owner\/name/)
  await assert.rejects(() => runPipeline({ ...base, client, issues, attributions: [claim, { ...claim, repo: 'carol/other' }] }), /two attribution entries for issue-2/)
  await assert.rejects(() => runPipeline({ ...base, client, issues, attributions: [{ ...claim, id: 'issue-99' }] }), /attribution issue-99 does not match/)
})

test('a removal on request needs the author\'s public statement and is counted; a removal because the issue is no format is listed with its reason', async () => {
  const request = { id: 'issue-3', kind: 'request', reason: 'asked to be removed', evidenceUrl: 'https://github.com/x402-foundation/x402/issues/3#issuecomment-11', date: '2026-12-01', by: 'the author' }
  const notFormat = { id: 'issue-2', kind: 'not-a-format', reason: 'a question, not a format proposal', date: '2026-12-01', by: 'the maker' }
  const { matrix } = await runPipeline({ ...base, client: withStatement('carol', 'please remove my row'), issues, exclusions: [request, notFormat] })
  assert.deepEqual(matrix.rows.map((r) => r.id), ['issue-1'])
  assert.deepEqual([matrix.selection.matched, matrix.selection.shown, matrix.selection.removedOnRequest], [3, 1, 1])
  assert.deepEqual(matrix.selection.notFormats, [{ id: 'issue-2', title: 'Dispute evidence layer', author: 'bob', url: 'https://github.com/x402-foundation/x402/issues/2', reason: 'a question, not a format proposal' }])
  await assert.rejects(() => runPipeline({ ...base, client: withStatement('mallory', 'remove carol'), issues, exclusions: [request] }), /written by mallory, not by carol/)
  const lenient = await runPipeline({ ...base, client: withStatement('mallory', 'remove carol'), issues, exclusions: [request], lenient: true })
  assert.equal(lenient.matrix.rows.some((r) => r.id === 'issue-3'), true) // not removed by a stranger
  assert.ok(lenient.matrix.warnings.some((w) => /exclusion issue-3 not applied/.test(w)))
})

test('planted fault: an exclusion for no row, two for one row, or without a kind stops the run; a hand-chosen format can be removed too, with its readings', async () => {
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, exclusions: [{ id: 'issue-4', kind: 'not-a-format', reason: 'x', date: '2026-12-01', by: 'x' }] }), /does not match a row/)
  const nf = { id: 'issue-3', kind: 'not-a-format', reason: 'not a format', date: '2026-12-01', by: 'x' }
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, exclusions: [nf, nf] }), /two exclusion entries for issue-3/)
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, exclusions: [{ id: 'issue-3', reason: 'x' }] }), /needs a kind/)
  const extra = [{ ...extraFormat, id: 'handpicked', author: 'dave', repo: 'ours/pkg' }]
  const reading = { format: 'handpicked', reader: 'erin', ours: false, kind: 'reimplementation', date: '2026-11', what: 'something that was read', link: 'https://x.test/a' }
  const request = { id: 'handpicked', kind: 'request', reason: 'asked to be removed', evidenceUrl: 'https://github.com/x402-foundation/x402/issues/2#issuecomment-11', date: '2026-12-01', by: 'the author' }
  const { matrix } = await runPipeline({ ...base, client: withStatement('dave', 'remove my row'), issues, extra, readings: [reading], exclusions: [request] })
  assert.equal(matrix.rows.some((r) => r.id === 'handpicked'), false)
})

test('the ours flag of a reading must match the reader, and the same reading twice is refused', async () => {
  const reading = { format: 'issue-1', reader: 'holistis', ours: false, kind: 'reimplementation', date: '2026-11', what: 'something that was read', link: 'https://x.test/a' }
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, readings: [reading] }), /ours must be true exactly when the reader is the maker/)
  const ok = { ...reading, ours: true }
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, readings: [ok, ok] }), /the same reading is listed twice/)
})

test('a lenient run turns a correction whose file is gone into a warning and keeps the rule\'s value; a strict run stops', async () => {
  const gone = [{ id: 'issue-1', column: 'spec', evidencePath: 'gone.md', reason: 'a long enough reason', date: '2026-12-01' }]
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, corrections: gone }), /not in the file tree/)
  const { matrix } = await runPipeline({ ...base, client: world(), issues, corrections: gone, lenient: true })
  assert.equal(matrix.rows.find((r) => r.id === 'issue-1').cells.spec.value, 'found') // SPEC.md is still there by the rule
  assert.ok(matrix.warnings.some((w) => /gone\.md is not in the file tree/.test(w)))
})

test('planted fault: two corrections for one cell stop the run', async () => {
  const c = { id: 'issue-1', column: 'tests', evidencePath: 'SPEC.md', reason: 'a long enough reason', date: '2026-12-01' }
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, corrections: [c, { ...c, result: 'no match' }] }), /two correction entries for issue-1 tests/)
})

test('comments that cannot be read in full leave the row unknown with that reason, never "no repository found"', async () => {
  const client = fakeClient({ '/repos/x402-foundation/x402/issues/1': { body: 'text only' } })
  const { matrix } = await runPipeline({ ...base, client, issues: [{ ...issues[0], c: 25 }] })
  assert.equal(matrix.rows[0].cells.spec.reason, INCOMPLETE_REASON)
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

test('a lenient run turns an extra path that no longer matches a file into one unknown row and a warning, not a crash of the whole run; a strict run still stops', async () => {
  const extra = [{ ...extraFormat, id: 'ours-fmt', path: 'packages/q' }]
  await assert.rejects(() => runPipeline({ ...base, client: world(), issues, extra }), /matches no file/)
  const { matrix } = await runPipeline({ ...base, client: world(), issues, extra, lenient: true })
  const row = matrix.rows.find((r) => r.id === 'ours-fmt')
  for (const column of ['spec', 'vectors', 'verifier', 'tests']) assert.equal(row.cells[column].value, 'unknown')
  assert.match(row.cells.spec.reason, /matches no file/)
  assert.ok(matrix.warnings.some((w) => /matches no file/.test(w)), matrix.warnings.join('\n'))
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
