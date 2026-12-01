// Pure detectors on the path list of a repository (its file tree). No network, and no code of anyone else is ever run.
// Every detector returns { found: boolean, evidence: [at most 3 paths] }, so a stranger can check each cell by hand.
// "found" means: the NAME rule below matched. "Not found" does NOT mean the thing does not exist (a spec called action-receipt.md is missed).
// The definitions are repeated in METHOD.md; a test fails when the two drift apart.

const lower = (p) => p.toLowerCase()
const parts = (p) => lower(p).split('/')
const depth = (p) => parts(p).length - 1 // 0 = file in the root

// The evidence is up to three different paths, the most telling first (rank is optional: higher = more telling), so a stranger checks the best one.
const pick = (paths, test, rank = () => 0) => {
  const hits = [...new Set(paths.filter(test))].sort((a, b) => rank(b) - rank(a))
  return { found: hits.length > 0, evidence: hits.slice(0, 3) }
}

// Paths that never count as the format's own material: hidden folders (.github, .evidence ...) and vendored or built folders.
const IGNORED_DIRS = /^(node_modules|vendor|vendored|dist|build|third_party|third-party|target|coverage|__pycache__)$/
export function cleanPaths(paths) {
  return paths.filter((p) => !parts(p).some((s) => s.startsWith('.') || IGNORED_DIRS.test(s)))
}

// Only paths below a prefix count (for a format that lives in one folder of a larger repository).
export function underPath(paths, prefix) {
  if (!prefix) return paths
  const dir = prefix.endsWith('/') ? prefix : prefix + '/'
  return paths.filter((p) => p.startsWith(dir)).map((p) => p.slice(dir.length))
}

const DATA_EXT = /\.(json|jsonl|ya?ml|csv|txt)$/
const CODE_EXT = /\.(mjs|cjs|js|ts|tsx|jsx|py|go|rs|java|kt|rb|sh|html|sol|vy|move|php|cs|c|cpp|swift)$/
// A test file: inside a test folder, or named like a test (see namedLikeATest). "verify-spec.js" is not one: the word spec in a name does not make it a test.
const isTestFile = (d) => d.slice(0, -1).some((s) => s === 'test' || s === 'tests' || s === '__tests__') || namedLikeATest(d[d.length - 1])

// Test vectors: a data file (json, jsonl, yaml, csv, txt; NOT only markdown) whose own name or whose folder name contains
// vector, vectors, test-vectors, conformance, known-answer or golden, at depth 4 or less. A CI workflow, a README or a CONFORMANCE.md alone is not a vector.
// "fixtures" does not count: that is ordinary test data of a program, not vectors of a format.
const VECTOR_NAME = /(^|[-_. ])(test[-_ ]?vectors?|vectors?|conformance|known[-_ ]?answers?|golden)([-_. ]|$)/
export function detectVectors(paths) {
  return pick(cleanPaths(paths), (p) => {
    if (depth(p) > 4) return false
    const d = parts(p)
    const name = d[d.length - 1]
    if (!DATA_EXT.test(name)) return false
    if (/^(package(-lock)?|tsconfig[^/]*|composer|pnpm-lock|yarn)\.(json|ya?ml)$/.test(name)) return false
    return d.slice(0, -1).some((s) => VECTOR_NAME.test(s)) || VECTOR_NAME.test(name.replace(DATA_EXT, ''))
  }, (p) => { // most telling first: a json/yaml file whose own name says vector, then any json/yaml file, then csv and txt
    const name = lower(p).split('/').pop()
    return (/\.(jsonl?|ya?ml)$/.test(name) ? 1 : 0) + (VECTOR_NAME.test(name.replace(DATA_EXT, '')) ? 2 : 0)
  })
}

// Verifier: a code file (or html page) whose name contains verif (verify, verifier, verification), or code inside a folder with verif in its name,
// at depth 3 or less, that is not a test file. "verif" must start the name or follow a separator (- _ . or a space).
const VERIF_NAME = /(^|[-_. ])verif/
// "un-verified", "non-verifiable", "not_verified_cases" are the opposite of a verifier.
const NOT_VERIF = /(^|[-_. /])(un|non|not|in)[-_]?verif/
export function detectVerifier(paths) {
  return pick(cleanPaths(paths), (p) => {
    if (depth(p) > 3) return false
    const d = parts(p)
    const name = d[d.length - 1]
    if (!CODE_EXT.test(name) || isTestFile(d) || NOT_VERIF.test(d.join('/'))) return false
    // a folder called verification counts for code in it, but not for an html page (that is documentation)
    return VERIF_NAME.test(name) || (d.slice(0, -1).some((s) => VERIF_NAME.test(s)) && !/\.html$/.test(name))
  })
}

// Tests: code inside a test, tests or __tests__ folder, a file ending in .test.* or .spec.* or _test.*, named test_*.py, or named test.* / tests.* itself.
const namedLikeATest = (name) => /\.(test|spec)\.(mjs|cjs|js|ts|tsx|jsx)$/.test(name) || /\.t\.sol$/.test(name) || /_test\.(go|py|rs|c|cpp)$/.test(name) || /^test_.+\.py$/.test(name) || /^tests?\.(mjs|cjs|js|ts|py)$/.test(name)
export function detectTests(paths) {
  return pick(cleanPaths(paths), (p) => {
    const d = parts(p)
    const name = d[d.length - 1]
    const inTestDir = d.slice(0, -1).some((s) => s === 'test' || s === 'tests' || s === '__tests__') && CODE_EXT.test(name)
    return inTestDir || namedLikeATest(name)
  }, (p) => (namedLikeATest(lower(p).split('/').pop()) ? 1 : 0)) // a file that is named like a test comes before a file that merely sits in a test folder
}

// Spec file: SPEC.md or SPECIFICATION.md, a markdown file in a folder spec or specs, a markdown file with spec in its name,
// or a markdown file called rfc-* (or in a folder rfc or rfcs), at depth 2 or less.
export function detectSpec(paths) {
  return pick(cleanPaths(paths), (p) => {
    if (depth(p) > 2) return false
    const d = parts(p)
    const name = d[d.length - 1]
    if (!/\.md$/.test(name)) return false
    return /^(spec|specification|specs)\.md$/.test(name) || d.slice(0, -1).some((s) => s === 'spec' || s === 'specs' || s === 'rfc' || s === 'rfcs') || /(^|[-_. ])spec([-_. ]|$)/.test(name) || /^rfc([-_ ]|\d)/.test(name)
  }, (p) => { // most telling first: SPEC.md itself, then a file in a spec folder, then a file with spec in its name; a file named rfc... may be a copy of someone else's standard
    const d = parts(p)
    const name = d[d.length - 1]
    if (/^(spec|specification|specs)\.md$/.test(name)) return 3
    return d.slice(0, -1).some((s) => s === 'spec' || s === 'specs') ? 2 : /(^|[-_ ])spec([-_. ]|$)/.test(name) ? 1 : 0
  })
}

// Continuous integration: a workflow file in .github/workflows (looked at in the raw list, because hidden folders are ignored elsewhere).
export function detectCI(paths) {
  return pick(paths, (p) => /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(p))
}

// Licence: the field of the repo API if there is one, otherwise a LICENSE or COPYING file in the root.
export function detectLicense(paths, meta) {
  const spdx = meta && meta.license && meta.license.spdx_id
  if (spdx && spdx !== 'NOASSERTION') return { found: true, evidence: [spdx] }
  const f = paths.filter((p) => depth(p) === 0 && /^(licen[sc]e|copying)(\.[a-z]+)?$/i.test(p))
  return { found: f.length > 0 && spdx !== 'NOASSERTION', evidence: f.slice(0, 1).concat(spdx === 'NOASSERTION' ? ['NOASSERTION'] : []) }
}

export const COLUMNS = ['spec', 'vectors', 'verifier', 'tests', 'ci', 'license']
// Measured and stored, but not shown on the page and not part of the golden benchmark.
export const DATA_ONLY_COLUMNS = ['ci', 'license']

export function measureRepo(paths, meta, now, { path = null } = {}) {
  const own = underPath(paths, path)
  return {
    path,
    spec: detectSpec(own),
    vectors: detectVectors(own),
    verifier: detectVerifier(own),
    tests: detectTests(own),
    ci: detectCI(paths),
    license: detectLicense(paths, meta),
    stars: meta ? meta.stargazers_count ?? null : null,
    archived: meta ? !!meta.archived : null,
    lastPush: meta && meta.pushed_at ? meta.pushed_at.slice(0, 10) : null,
    daysSincePush: meta && meta.pushed_at ? Math.floor((now - Date.parse(meta.pushed_at)) / 86400000) : null,
    files: own.length,
  }
}
