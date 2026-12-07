import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { validate } from '../tools/validate.mjs'
import { COLUMNS } from '../src/detect.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'))
const matrixSchema = read('schema/matrix.schema.json')
const inputs = read('schema/inputs.schema.json')
const against = (name, value) => validate(value, { $ref: `#/$defs/${name}`, $defs: inputs.$defs })

test('the matrix written by the last run fits its schema', () => {
  assert.deepEqual(validate(read('out/matrix.json'), matrixSchema), [])
})

test('every hand-maintained input file fits its schema', () => {
  for (const e of read('data/extra-formats.json')) assert.deepEqual(against('extraFormat', e), [], e.id)
  for (const r of read('data/readings.json')) assert.deepEqual(against('reading', r), [], r.format + ' ' + r.reader)
  for (const c of read('data/corrections.json')) assert.deepEqual(against('correction', c), [], c.id + ' ' + c.column)
  for (const i of read('data/issues.json')) assert.deepEqual(against('issue', i), [], 'issue ' + i.n)
  for (const a of read('data/attributions.json')) assert.deepEqual(against('attribution', a), [], a.id)
  for (const x of read('data/exclusions.json')) assert.deepEqual(against('exclusion', x), [], x.id)
})

test('planted fault: a wrong value in a cell, a missing field and an extra field are all reported', () => {
  const m = read('out/matrix.json')
  const bad = structuredClone(m)
  bad.rows[0].cells.spec.value = 'maybe'
  delete bad.rows[0].author
  bad.rows[0].surprise = 1
  const errors = validate(bad, matrixSchema)
  assert.ok(errors.some((e) => /cells\.spec\.value.*maybe/.test(e)), errors.join('\n'))
  assert.ok(errors.some((e) => /missing author/.test(e)))
  assert.ok(errors.some((e) => /unexpected field surprise/.test(e)))
})

test('planted fault: wrong types, a non-https link and a bad date are reported', () => {
  const bad = structuredClone(read('out/matrix.json'))
  bad.rows[0].state = 5
  bad.rows[0].sourceUrl = 'http://example.test'
  bad.measuredOn = '30-11-2026'
  const errors = validate(bad, matrixSchema)
  assert.ok(errors.some((e) => /state: expected string or null/.test(e)))
  assert.ok(errors.some((e) => /sourceUrl: does not match/.test(e)))
  assert.ok(errors.some((e) => /measuredOn: does not match/.test(e)))
})

test('planted fault: a correction without a reason, a reading with a short description and an unknown column are reported', () => {
  assert.ok(against('correction', { id: 'x', column: 'spec', evidencePath: 'a', reason: 'short', by: 'me' }).length > 0)
  assert.ok(against('correction', { id: 'x', column: 'license', evidencePath: 'a', reason: 'long enough reason', by: 'hand' }).length > 0)
  assert.ok(against('reading', { format: 'x', reader: 'r', ours: false, date: '2026-11', what: 'too short', link: 'https://x.test' }).length > 0)
  const withPath = read('data/extra-formats.json').find((e) => e.path)
  assert.ok(against('extraFormat', { ...withPath, path: '' }).length > 0, 'an empty path must not silently fall back to the whole repository')
})

test('the validator: $ref, enum, const, minItems and nested paths in error messages', () => {
  const schema = { type: 'object', required: ['a'], properties: { a: { $ref: '#/$defs/n' }, list: { type: 'array', minItems: 2, items: { enum: ['x'] } } }, $defs: { n: { const: 5 } } }
  assert.deepEqual(validate({ a: 5, list: ['x', 'x'] }, schema), [])
  assert.deepEqual(validate({ a: 4, list: ['x'] }, schema).sort(), ['$.a: expected 5', '$.list: fewer than 2 items'])
  assert.deepEqual(validate({ a: 5, list: ['x', 'y'] }, schema), ['$.list[1]: "y" is not one of "x"'])
  assert.deepEqual(validate({ a: { $ref: '#/$defs/missing' } }, { properties: { a: { $ref: '#/$defs/missing' } } }), ['$.a: unknown $ref #/$defs/missing'])
})

test('the golden labels fit their schema, and every labelled repository has a stored file list', () => {
  const labels = read('test/golden/labels.json')
  assert.deepEqual(validate(labels, read('schema/golden.schema.json')), [])
  for (const e of labels.repos) assert.ok(fs.existsSync(path.join(root, 'test/golden/trees', e.repo.replace('/', '__') + '.json')), e.repo)
})

test('the schema lists exactly the columns the code measures', () => {
  assert.deepEqual(read('schema/matrix.schema.json').$defs.row.properties.cells.required, COLUMNS)
})
