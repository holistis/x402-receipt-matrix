import test from 'node:test'
import assert from 'node:assert/strict'
import { detectVectors, detectVerifier, detectTests, detectSpec, detectCI, detectLicense, cleanPaths, underPath, measureRepo } from '../src/detect.mjs'

// ---- what must be found ----
test('vectors: a data file in a vectors, test-vectors, conformance, known-answer or golden folder, or named so', () => {
  for (const p of ['vectors/a.json', 'test-vectors/v1/b.json', 'conformance/real-world/vectors/c.jsonl', 'known-answers/x.yaml', 'golden/y.txt', 'examples/metered-claim-testvector.json', 'src/known_answers.csv']) {
    assert.equal(detectVectors([p]).found, true, p)
  }
})

test('verifier: a code file with verif in its name, or code in a verif folder, that is not a test', () => {
  for (const p of ['verify.mjs', 'src/verify.ts', 'verifier/main.py', 'tools/verify-receipt.js', 'verifier/verify.html']) assert.equal(detectVerifier([p]).found, true, p)
})

test('tests: a test folder, test.* file, *.test.* file, *_test.go or test_*.py', () => {
  for (const p of ['test/a.mjs', 'tests/b.ts', '__tests__/c.js', 'src/a.test.ts', 'x/b_test.go', 'tools/test_x.py', 'audit/test.mjs']) assert.equal(detectTests([p]).found, true, p)
})

test('spec: SPEC.md, a file in spec or specs or rfc, spec in the name, or rfc-numbered markdown', () => {
  for (const p of ['SPEC.md', 'spec/a.md', 'specs/b.md', 'docs/spec/c.md', 'docs/RFC-001-manifest.md', 'docs/my-spec-v2.md', 'rfcs/001.md']) assert.equal(detectSpec([p]).found, true, p)
})

test('ci: a workflow file; license: the API field or a LICENSE file', () => {
  assert.equal(detectCI(['.github/workflows/test.yml']).found, true)
  assert.deepEqual(detectLicense([], { license: { spdx_id: 'MIT' } }), { found: true, evidence: ['MIT'] })
  assert.equal(detectLicense(['LICENSE'], null).found, true)
  assert.equal(detectLicense(['LICENSE'], { license: { spdx_id: 'NOASSERTION' } }).found, false)
})

// ---- what must NOT be found: the false hits the first version had ----
test('a CI workflow, a README or a CONFORMANCE.md alone is not a test vector', () => {
  assert.equal(detectVectors(['.github/workflows/conformance.yml', 'CONFORMANCE.md', 'conformance/README.md']).found, false)
})

test('fixtures are not vectors', () => {
  assert.equal(detectVectors(['test/fixtures/a.json', 'fixtures/b.json']).found, false)
})

test('a package.json or tsconfig inside a vector folder does not count', () => {
  assert.equal(detectVectors(['vectors/package.json', 'conformance/tsconfig.json']).found, false)
})

test('a test file named after verify is not a verifier', () => {
  assert.equal(detectVerifier(['test/verify.test.ts', 'tests/test_verify_html.mjs', 'src/verify.test.js', 'verify_test.go']).found, false)
})

test('hidden and vendored folders never count', () => {
  const paths = ['.evidence/vectors/a.json', 'node_modules/x/verify.js', 'vendor/y/tests/a.js', 'dist/verify.js', '.github/spec/a.md']
  assert.equal(detectVectors(paths).found, false)
  assert.equal(detectVerifier(paths).found, false)
  assert.equal(detectTests(paths).found, false)
  assert.equal(detectSpec(paths).found, false)
})

test('a README alone is not a spec', () => {
  assert.equal(detectSpec(['README.md', 'docs/guide.md']).found, false)
})

// ---- planted faults (the mutation matrix): each variation of a path must change the answer the way the rule says ----
test('planted fault: removing the only matching path flips found to false (omission)', () => {
  assert.equal(detectVectors(['vectors/a.json', 'src/x.js']).found, true)
  assert.equal(detectVectors(['src/x.js']).found, false)
})

test('planted fault: an empty list finds nothing and does not throw (empty)', () => {
  for (const f of [detectVectors, detectVerifier, detectTests, detectSpec, detectCI]) assert.deepEqual(f([]), { found: false, evidence: [] })
})

test('planted fault: a path that is too deep is cut off (truncation of the rule)', () => {
  assert.equal(detectVectors(['a/b/c/d/e/vectors/x.json']).found, false)
  assert.equal(detectVerifier(['a/b/c/d/verify.js']).found, false)
})

test('planted fault: duplicates do not inflate evidence, and evidence is capped at three', () => {
  const r = detectVectors(['vectors/a.json', 'vectors/a.json', 'vectors/b.json', 'vectors/c.json', 'vectors/d.json'])
  assert.equal(r.evidence.length, 3)
})

test('planted fault: upper case and mixed case folder names are treated like lower case (variant)', () => {
  assert.equal(detectVectors(['Test-Vectors/A.JSON'.toLowerCase()]).found, true)
  assert.equal(detectVectors(['VECTORS/a.json']).found, true)
})

test('planted fault: a near miss in the name does not match (swap)', () => {
  assert.equal(detectVectors(['vectorized/a.json', 'sectors/b.json']).found, false)
  assert.equal(detectVerifier(['verbose.js', 'diversify.js']).found, false)
})

// ---- helpers ----
test('underPath keeps only paths below the prefix and strips it', () => {
  assert.deepEqual(underPath(['pkg/a/vectors/x.json', 'other/y.json'], 'pkg/a'), ['vectors/x.json'])
  assert.deepEqual(underPath(['a', 'b'], null), ['a', 'b'])
})

test('cleanPaths drops hidden and vendored folders', () => {
  assert.deepEqual(cleanPaths(['a.js', '.github/x.yml', 'node_modules/y.js', 'src/z.js']), ['a.js', 'src/z.js'])
})

test('measureRepo uses the prefix for the format columns but looks at CI and licence in the whole repository', () => {
  const paths = ['.github/workflows/t.yml', 'LICENSE', 'packages/p/SPEC.md', 'packages/p/vectors/a.json', 'other/verify.js']
  const m = measureRepo(paths, { license: null, stargazers_count: 1, pushed_at: '2026-11-01T00:00:00Z' }, Date.parse('2026-11-11T00:00:00Z'), { path: 'packages/p' })
  assert.equal(m.spec.found, true)
  assert.equal(m.vectors.found, true)
  assert.equal(m.verifier.found, false)
  assert.equal(m.ci.found, true)
  assert.equal(m.license.found, true)
  assert.equal(m.daysSincePush, 10)
})

test('name rules: "unverified" is not a verifier, "rfcomm" is not an rfc, and a space counts as a separator', () => {
  assert.equal(detectVerifier(['src/unverified.js', 'lib/emailverification.ts']).found, false)
  assert.equal(detectVerifier(['src/my verifier.js']).found, true)
  assert.equal(detectSpec(['rfcomm-notes.md', 'rfcount.md']).found, false)
  assert.equal(detectSpec(['rfc-0001.md']).found, true)
  assert.equal(detectSpec(['rfc7231.md']).found, true)
  assert.equal(detectSpec(['my spec.md']).found, true)
  assert.equal(detectVectors(['Test Vectors/a.json']).found, true)
})

test('evidence: the most telling paths first, every path once, at most three', () => {
  const v = detectVectors(['vectors/notes.txt', 'vectors/a.json', 'vectors/vectors.json', 'vectors/b.json'])
  assert.deepEqual(v.evidence, ['vectors/vectors.json', 'vectors/a.json', 'vectors/b.json'])
  const t = detectTests(['tests/__init__.py', 'tests/fixtures.ts', 'tests/real.test.ts'])
  assert.equal(t.evidence[0], 'tests/real.test.ts')
  assert.equal(new Set(detectTests(['test/a.test.mjs', 'test/a.test.mjs']).evidence).size, 1)
})

test('evidence for a spec: SPEC.md first, then a spec folder, and a copy of someone else\'s rfc last', () => {
  const s = detectSpec(['baselines/rfc7662_variants.md', 'spec/IMPLEMENTER.md', 'SPEC.md', 'docs/my-spec.md'])
  assert.deepEqual(s.evidence, ['SPEC.md', 'spec/IMPLEMENTER.md', 'docs/my-spec.md'])
})

test('verifier: the word spec or test inside a verifier name does not make it a test file, and the opposite words are not verifiers', () => {
  for (const p of ['verify-spec.js', 'spec-verifier.py', 'verify_test_vectors.py']) assert.equal(detectVerifier([p]).found, true, p)
  for (const p of ['un-verified.js', 'non-verifiable.js', 'not_verified_cases.py', 'docs/verification/index.html', 'test/verify.js', 'verify.test.js']) assert.equal(detectVerifier([p]).found, false, p)
  assert.equal(detectVerifier(['verification/check.py']).found, true)
})

test('code files of other ecosystems count: Solidity, TSX and friends, including their test names', () => {
  assert.equal(detectVerifier(['contracts/Verifier.sol']).found, true)
  assert.equal(detectTests(['contracts/Escrow.t.sol']).found, true)
  assert.equal(detectTests(['src/App.test.tsx']).found, true)
  assert.equal(detectSpec(['foo.spec.md']).found, true)
})
