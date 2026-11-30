import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { writeAtomic, readJsonOr } from '../src/fsutil.mjs'
import { makeClient } from '../src/github.mjs'
import { resolveNow } from '../src/pipeline.mjs'
import { fakeFetch, tmpDir } from './helpers.mjs'

test('writeAtomic creates folders, overwrites, and leaves no temporary file behind', () => {
  const dir = tmpDir()
  const file = path.join(dir, 'a', 'b', 'x.json')
  writeAtomic(file, '{"v":1}')
  writeAtomic(file, '{"v":2}')
  assert.equal(fs.readFileSync(file, 'utf8'), '{"v":2}')
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['x.json'])
})

test('planted fault: when the final rename fails, the old content stays and the temporary file is removed', () => {
  const dir = tmpDir()
  const target = path.join(dir, 'target') // a folder, so renaming a file onto it fails
  fs.mkdirSync(target)
  fs.writeFileSync(path.join(target, 'keep.txt'), 'old')
  assert.throws(() => writeAtomic(target, 'new'))
  assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'old')
  assert.deepEqual(fs.readdirSync(dir), ['target'])
})

test('readJsonOr gives the fallback for a missing file and for a file that was cut off', () => {
  const dir = tmpDir()
  assert.equal(readJsonOr(path.join(dir, 'missing.json'), 'fallback'), 'fallback')
  fs.writeFileSync(path.join(dir, 'cut.json'), '{"a":')
  assert.equal(readJsonOr(path.join(dir, 'cut.json'), 'fallback'), 'fallback')
  fs.writeFileSync(path.join(dir, 'ok.json'), '{"a":1}')
  assert.deepEqual(readJsonOr(path.join(dir, 'ok.json')), { a: 1 })
})

test('a snapshot that was cut off is refetched online, and reported clearly offline', async () => {
  const dir = tmpDir()
  const f = fakeFetch({ '/repos/a/b': () => ({ status: 200, body: { name: 'b' } }) })
  const online = makeClient({ snapshotDir: dir, fetchFn: f, delayMs: 0 })
  await online.get('/repos/a/b')
  for (const name of fs.readdirSync(dir)) fs.writeFileSync(path.join(dir, name), '{"path":"/repos/a/b","status":')
  assert.deepEqual(await online.get('/repos/a/b'), { name: 'b' })
  for (const name of fs.readdirSync(dir)) fs.writeFileSync(path.join(dir, name), '{"path"')
  await assert.rejects(() => makeClient({ snapshotDir: dir, mode: 'offline' }).get('/repos/a/b'), /unreadable/)
})

test('resolveNow: the clock online, the given moment first, the last online run offline, an error with nothing', () => {
  const [C, G, L] = ['2026-11-30T12:00:00Z', '2026-11-29T12:00:00Z', '2026-11-28T12:00:00.123Z']
  assert.equal(resolveNow({ offline: false, nowArg: null, lastRunNow: L, clockNow: C }), C)
  assert.equal(resolveNow({ offline: false, nowArg: G, lastRunNow: L, clockNow: C }), G)
  assert.equal(resolveNow({ offline: true, nowArg: null, lastRunNow: L, clockNow: C }), L)
  assert.equal(resolveNow({ offline: true, nowArg: G, lastRunNow: L, clockNow: C }), G)
  assert.throws(() => resolveNow({ offline: true, nowArg: null, lastRunNow: undefined, clockNow: C }), /offline needs/)
})

test('planted fault: a moment that is not a real UTC date and time stops the run, wherever it comes from', () => {
  const C = '2026-11-30T12:00:00Z'
  for (const bad of ['garbage', '2026-13-45T00:00:00Z', '2026-02-31T00:00:00Z', '2026-11-30', '2026-11-30T12:00:00', '2026-11-30T25:00:00Z']) {
    assert.throws(() => resolveNow({ offline: false, nowArg: bad, lastRunNow: null, clockNow: C }), /not a valid moment/, bad)
    assert.throws(() => resolveNow({ offline: true, nowArg: null, lastRunNow: bad, clockNow: C }), /not a valid moment/, bad)
  }
  assert.equal(resolveNow({ offline: true, nowArg: '2028-02-29T00:00:00Z', lastRunNow: null, clockNow: C }), '2028-02-29T00:00:00Z') // a real leap day
})

test('a byte order mark in front of a JSON file is not an error', () => {
  const file = path.join(tmpDir('bom-'), 'a.json')
  fs.writeFileSync(file, String.fromCharCode(0xfeff) + '{"a":1}')
  assert.deepEqual(readJsonOr(file), { a: 1 })
})
