import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { COLUMNS, DATA_ONLY_COLUMNS } from '../src/detect.mjs'
import { SELECTION } from '../src/collect.mjs'
import { runBenchmark, renderBenchmark, BLOCK_START, BLOCK_END, DETECTORS } from '../tools/benchmark.mjs'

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
  assert.ok(method.includes(`The ${SELECTION.max} issues with the most comments`))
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
