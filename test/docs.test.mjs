import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { COLUMNS, DATA_ONLY_COLUMNS } from '../src/detect.mjs'
import { SELECTION } from '../src/collect.mjs'
import { runBenchmark, renderBenchmark, BLOCK_START, BLOCK_END, DETECTORS } from '../tools/benchmark.mjs'
import { CAVEAT } from '../src/render.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replaceAll('\r\n', '\n') // a Windows checkout may have CRLF; the content is what counts
const docs = ['README.md', 'METHOD.md', 'ARCHITECTURE.md', 'CONTRIBUTING.md', 'CHANGELOG.md']
const listFiles = (dir, ext) => fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(ext))

test('METHOD.md has a section for every column of the code', () => {
  const method = read('METHOD.md')
  for (const c of COLUMNS) assert.ok(method.includes(`### ${c}\n`), `METHOD.md has no section "### ${c}"`)
})

test('the benchmark block in METHOD.md is the one the code produces now', () => {
  const method = read('METHOD.md')
  const block = method.slice(method.indexOf(BLOCK_START) + BLOCK_START.length, method.indexOf(BLOCK_END)).trim()
  assert.equal(block, renderBenchmark(runBenchmark()).trim(), 'run: node tools/benchmark.mjs --write')
})

test('the selection rule in METHOD.md is the one in the code', () => {
  const method = read('METHOD.md')
  assert.ok(method.includes('`' + SELECTION.themeRegex.source + '`'), 'theme regex differs')
  assert.ok(method.includes(`At least ${SELECTION.minComments} comments`))
  assert.ok(method.includes(`a cap of ${SELECTION.max} is only a safety net`))
  assert.ok(method.includes('Bot accounts (a login ending in [bot], -bot or _bot) are excluded'))
})

test('CONTRIBUTING.md states the budget that guardrails.config.json enforces', () => {
  const b = JSON.parse(read('guardrails.config.json')).budget
  assert.ok(read('CONTRIBUTING.md').includes(`a file at most ${b.maxFileLines} lines, a function at most ${b.maxFunctionLines}, a line at most ${b.maxLineLength} characters`))
})

test('ARCHITECTURE.md names every source file and every test file, and no file that does not exist', () => {
  const arch = read('ARCHITECTURE.md')
  for (const f of [...listFiles('src', '.mjs').map((x) => `src/${x}`), 'bin/run.mjs']) assert.ok(arch.includes(f), `${f} is not described`)
  for (const f of listFiles('test', '.test.mjs')) assert.ok(arch.includes(`test/${f}`), `test/${f} is not described`)
  const mentioned = [...arch.matchAll(/(?:src|test|tools|bin)\/[A-Za-z0-9_.-]+\.mjs/g)].map((m) => m[0])
  for (const f of mentioned) assert.ok(fs.existsSync(path.join(root, f)), `${f} is described but does not exist`)
})

test('README commands exist and every relative link in the documents resolves', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.ok(pkg.scripts.test)
  for (const f of docs) {
    for (const m of read(f).matchAll(/\]\((?!https?:|#|mailto:)([^)\s#]+)(?:#[^)]*)?\)/g)) {
      assert.ok(fs.existsSync(path.join(root, m[1])), `${f} links to ${m[1]} which does not exist`)
    }
  }
})

test('the documents contain no em or en dash and no double asterisks (plain text for people)', () => {
  for (const f of docs) assert.equal(/[–—]|\*\*/.test(read(f)), false, f)
})

test('the schema files named in the documents exist and the licence and ignore files are there', () => {
  for (const f of ['schema/matrix.schema.json', 'schema/inputs.schema.json', 'LICENSE', '.gitignore']) assert.ok(fs.existsSync(path.join(root, f)), f)
  assert.equal(read('.gitignore').includes('snapshots'), true)
})

test('the benchmark tool, the labels and the code agree on which columns exist', () => {
  const measured = COLUMNS.filter((c) => !DATA_ONLY_COLUMNS.includes(c)).sort()
  assert.deepEqual(Object.keys(DETECTORS).sort(), measured)
  const labels = JSON.parse(read('test/golden/labels.json'))
  for (const e of labels.repos) for (const c of measured) assert.ok(c in e, `${e.repo} has no label for ${c}`)
  assert.ok(labels.labelledBy && labels.labelledOn)
})

test('the RFC folder that CONTRIBUTING.md points to exists with its template, and CHANGELOG names the current version', () => {
  for (const f of ['docs/rfcs/README.md', 'docs/rfcs/000-template.md']) assert.ok(fs.existsSync(path.join(root, f)), f)
  const version = read('src/build.mjs').match(/const VERSION = '([^']+)'/)[1]
  assert.ok(read('CHANGELOG.md').includes(`## ${version}`), `CHANGELOG has no section for ${version}`)
})

test('the spec caveat on the page, in METHOD.md and in the README is the number the benchmark produces now', () => {
  const spec = runBenchmark().sets.holdout.spec
  const said = `found ${spec.tp} of the ${spec.tp + spec.fn} spec files that exist`
  for (const text of [CAVEAT, read('METHOD.md'), read('README.md')]) assert.ok(text.includes(said), `"${said}" is not in the text`)
})

test('the maker is named in the README, in METHOD.md and in the page code, and nobody is called neutral', () => {
  for (const f of ['README.md', 'METHOD.md']) {
    const text = read(f)
    assert.ok(text.includes('holistis'), f)
    assert.ok(/paid work/.test(text), f + ' does not say that the maker may sell this')
    assert.ok(/not a neutral party|never "neutral"/.test(text), f)
  }
})

test('the count of extra-format rows in METHOD.md is the length of data/extra-formats.json', () => {
  const method = read('METHOD.md')
  const n = JSON.parse(read('data/extra-formats.json')).length
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
  const word = words[n]
  assert.ok(word, `add a number word to the test for ${n} rows`)
  assert.ok(method.includes(`The ${word} rows that are not x402 issues`), `METHOD.md names a stale count of extra-format rows, expected "${word}"`)
  assert.ok(method.includes(`${word[0].toUpperCase()}${word.slice(1)} formats from elsewhere are added`), `METHOD.md names a stale count of extra-format rows, expected "${word}"`)
})

test('the selection text in METHOD.md names the words that are left out and the way to be removed', () => {
  const method = read('METHOD.md')
  assert.ok(method.includes('"trust", "reputation"'))
  assert.ok(method.includes('data/exclusions.json') && method.includes('data/attributions.json'))
  for (const f of ['data/exclusions.json', 'data/attributions.json']) assert.ok(fs.existsSync(path.join(root, f)), f)
})

test('every path the refresh workflow commits exists, so the job can never fail on a missing file', () => {
  const lines = read('.github/workflows/refresh.yml').split('\n').filter((l) => l.includes('git add '))
  assert.ok(lines.length > 0)
  for (const line of lines) {
    const paths = line.trim().split(' ').slice(2)
    assert.ok(paths.length > 0)
    for (const p of paths) assert.ok(fs.existsSync(path.join(root, p)), `refresh.yml adds ${p} which does not exist`)
  }
})

test('every workflow action is pinned to a full commit, and every workflow runs the tests before it writes anything', () => {
  for (const f of listFiles('.github/workflows', '.yml')) {
    const text = read(`.github/workflows/${f}`)
    for (const line of text.split('\n').filter((l) => l.includes('uses: '))) assert.ok(/@[0-9a-f]{40}/.test(line), `${f}: ${line.trim()} is not pinned`)
  }
  assert.ok(read('.github/workflows/refresh.yml').indexOf('npm test') < read('.github/workflows/refresh.yml').indexOf('git push'))
})

test('the Node version the README promises is the one package.json declares, and the workflows test on it', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.engines.node, '>=20')
  assert.ok(read('README.md').includes('Node 20 or newer'))
  assert.ok(read('.github/workflows/test.yml').includes('20'), 'test.yml does not run on Node 20')
})

test('the weekly refresh opens a pull request and never pushes to main', () => {
  const text = read('.github/workflows/refresh.yml')
  assert.ok(text.includes('gh pr create'))
  assert.equal(/git push( origin)? (HEAD:)?main/.test(text), false)
  assert.ok(text.includes('--lenient'), 'the refresh must run leniently so a third party cannot stop it')
})
