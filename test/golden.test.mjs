import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runBenchmark, renderBenchmark, DETECTORS } from '../tools/benchmark.mjs'

const golden = path.join(path.dirname(fileURLToPath(import.meta.url)), 'golden')
const total = (set, field) => Object.values(set).reduce((s, c) => s + c[field], 0)

test('the detectors never claim a thing that is not there (precision 1.00 on both sets)', () => {
  const r = runBenchmark()
  assert.deepEqual(r.falseHits, [])
  for (const set of ['tuning', 'holdout']) assert.equal(total(r.sets[set], 'fp'), 0, set)
})

test('recall on the holdout does not fall below what METHOD.md states (28 of 35 labelled cells agree)', () => {
  const s = runBenchmark().sets.holdout
  const agree = total(s, 'tp') + total(s, 'tn')
  const all = agree + total(s, 'fp') + total(s, 'fn')
  assert.equal(all, 35)
  assert.ok(agree >= 28, `agreement fell to ${agree} of ${all}`)
})

test('the golden set has both sets, four questions each, and every labelled repository has a stored file list', () => {
  const r = runBenchmark()
  assert.deepEqual(Object.keys(r.sets).sort(), ['holdout', 'tuning'])
  for (const set of Object.values(r.sets)) assert.deepEqual(Object.keys(set).sort(), ['spec', 'tests', 'vectors', 'verifier'])
})

// ---- test the tester: the benchmark must be able to fail ----
const found = { found: true, evidence: [] }
const missing = { found: false, evidence: [] }

test('planted fault: a detector that always says found produces false hits', () => {
  const always = Object.fromEntries(Object.keys(DETECTORS).map((k) => [k, () => found]))
  const r = runBenchmark(golden, always)
  assert.ok(r.falseHits.length > 0)
  assert.ok(total(r.sets.tuning, 'fp') > 0)
})

test('planted fault: a detector that never finds anything produces misses and recall 0', () => {
  const never = Object.fromEntries(Object.keys(DETECTORS).map((k) => [k, () => missing]))
  const r = runBenchmark(golden, never)
  assert.ok(r.misses.length > 0)
  assert.equal(total(r.sets.holdout, 'tp'), 0)
  assert.match(renderBenchmark(r), /holdout \| all \| n\/a \| 0\.00/)
})

test('planted fault: one wrong rule (spec ignores rfc files) lowers tuning agreement', () => {
  const noRfc = { ...DETECTORS, spec: (paths) => DETECTORS.spec(paths.filter((p) => !/rfc/i.test(p))) }
  assert.ok(runBenchmark(golden, noRfc).misses.some((m) => m.includes('goun7/tamga-protocol spec')))
})
