import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripNoise, functionLengths, checkBudget, checkClassified, checkLayers, checkUnusedExports, checkTodos, checkNoDependencies, runGuardrails } from '../tools/guardrails.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

test('the real project obeys every guardrail', () => {
  assert.deepEqual(runGuardrails(root), [])
})

// ---- the guardrails themselves must catch planted faults (test the tester) ----
test('stripNoise blanks strings, comments, templates and regex literals but keeps real braces and line numbers', () => {
  const src = 'const a = "{ not code }" // { comment }\nconst b = `x ${ f({ k: 1 }) } {` /* { */\nconst r = /[{]\\//.test(a)\nfunction g() { return 1 }\n'
  const out = stripNoise(src)
  assert.equal(out.split('\n').length, src.split('\n').length)
  const opens = (out.match(/\{/g) || []).length
  const closes = (out.match(/\}/g) || []).length
  assert.equal(opens, closes)
  assert.equal(out.includes('not code'), false)
  assert.equal(out.includes('comment'), false)
})

test('functionLengths measures function bodies and arrow bodies, including nested ones', () => {
  const src = 'function a() {\n  const b = () => {\n    return 1\n  }\n  return b()\n}\nconst c = (x) => x\n'
  const lens = functionLengths(src)
  assert.deepEqual(lens.map((f) => [f.name, f.lines]).sort(), [['(arrow)', 3], ['a', 6]])
})

test('planted fault: a too long function, file and line are each reported (budget)', () => {
  const body = Array.from({ length: 70 }, (_, i) => `  const v${i} = ${i}`).join('\n')
  const long = `function big() {\n${body}\n}\n`
  const v = checkBudget({ 'src/big.mjs': long + 'x'.repeat(10) }, { maxFileLines: 50, maxFunctionLines: 60, maxLineLength: 100 })
  assert.equal(v.filter((x) => /function big is/.test(x)).length, 1)
  assert.equal(v.filter((x) => /lines, the budget is 50/.test(x)).length, 1)
  assert.equal(checkBudget({ 'a.mjs': 'x'.repeat(150) }, { maxFileLines: 50, maxFunctionLines: 60, maxLineLength: 100 }).length, 1)
  assert.deepEqual(checkBudget({ 'a.mjs': 'function f() {\n  return 1\n}\n' }, { maxFileLines: 50, maxFunctionLines: 60, maxLineLength: 100 }), [])
})

const layers = { pure: ['src/pure.mjs'], forbiddenImports: ['node:fs', 'node:child_process'], forbiddenCalls: ['fetch(', 'process.', 'Date.now(', 'new Date(', 'Math.random(', 'require('] }

test('planted fault: a pure module that reads files, fetches, uses the clock or randomness is reported', () => {
  assert.equal(checkLayers({ 'src/pure.mjs': "import fs from 'node:fs'\n" }, layers).length, 1)
  assert.equal(checkLayers({ 'src/pure.mjs': 'const x = await fetch(u)\n' }, layers).length, 1)
  assert.equal(checkLayers({ 'src/pure.mjs': 'const t = Date.now()\n' }, layers).length, 1)
  assert.equal(checkLayers({ 'src/pure.mjs': 'const t = Math.random()\n' }, layers).length, 1)
  assert.equal(checkLayers({ 'src/pure.mjs': 'const d = new Date()\n' }, layers).length, 1)
  assert.equal(checkLayers({ 'src/pure.mjs': "const x = require('node:fs')\n" }, layers).length, 1)
  assert.equal(checkLayers({ 'src/pure.mjs': "import('node:child_process')\n" }, layers).length, 1)
})

test('a forbidden word inside a string or a comment of a pure module is not a violation, a real use is', () => {
  assert.deepEqual(checkLayers({ 'src/pure.mjs': "// we do not call fetch( here\nconst s = 'process.env'\n" }, layers), [])
})

test('planted fault: src importing from bin, tools or test is reported, an io module may use node:fs', () => {
  assert.equal(checkLayers({ 'src/other.mjs': "import x from '../tools/y.mjs'\n" }, layers).length, 1)
  assert.deepEqual(checkLayers({ 'src/github.mjs': "import fs from 'node:fs'\nfetch(u)\n" }, layers), [])
})

test('planted fault: an export that nobody uses is reported, a used one is not', () => {
  const files = { 'src/a.mjs': 'export function used() {}\nexport const lonely = 1\n', 'src/b.mjs': "import { used } from './a.mjs'\n" }
  assert.deepEqual(checkUnusedExports(files), ['src/a.mjs: export lonely is not used by any other file'])
})

test('planted fault: TODO without an issue reference is reported, TODO(#12) is not', () => {
  assert.equal(checkTodos({ 'src/a.mjs': '// TODO fix later\n' }).length, 1)
  assert.equal(checkTodos({ 'src/a.mjs': '// FIXME broken\n' }).length, 1)
  assert.deepEqual(checkTodos({ 'src/a.mjs': '// TODO(#12) fix later\n' }), [])
})

test('planted fault: any dependency or install-time script in package.json is reported', () => {
  assert.equal(checkNoDependencies({ dependencies: { left: '1' } }).length, 1)
  assert.equal(checkNoDependencies({ devDependencies: { eslint: '9' } }).length, 1)
  assert.equal(checkNoDependencies({ scripts: { postinstall: 'node x' } }).length, 1)
  assert.deepEqual(checkNoDependencies({ scripts: { test: 'node --test' }, dependencies: {} }), [])
})

test('planted fault: a source file listed nowhere, or listed twice, is reported (it could escape the purity rule)', () => {
  const lists = { pure: ['src/a.mjs'], io: ['src/b.mjs', 'src/a.mjs'] }
  const v = checkClassified({ 'src/a.mjs': '', 'src/b.mjs': '', 'src/new.mjs': '', 'bin/run.mjs': '' }, lists)
  assert.deepEqual(v.sort(), ['src/a.mjs: listed as both pure and io', 'src/new.mjs: not listed as pure or as io in guardrails.config.json'])
})
