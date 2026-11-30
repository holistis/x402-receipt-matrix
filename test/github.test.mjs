import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeClient } from '../src/github.mjs'
import { fakeFetch, tmpDir } from './helpers.mjs'

test('online: stores a snapshot with its ETag, and the second request is conditional and answered from the snapshot on 304', async () => {
  const dir = tmpDir()
  const f = fakeFetch({ '/repos/a/b': (i, h) => (i === 0 ? { status: 200, body: { name: 'b' }, etag: '"v1"' } : { status: 304 }) })
  const client = makeClient({ snapshotDir: dir, fetchFn: f, delayMs: 0 })
  assert.deepEqual(await client.get('/repos/a/b'), { name: 'b' })
  assert.deepEqual(await client.get('/repos/a/b'), { name: 'b' })
  assert.equal(f.calls[0].headers['if-none-match'], undefined)
  assert.equal(f.calls[1].headers['if-none-match'], '"v1"')
  assert.deepEqual(client.stats, { requests: 2, notModified: 1 })
})

test('offline: reads only from snapshots and fails clearly when one is missing', async () => {
  const dir = tmpDir()
  const f = fakeFetch({ '/repos/a/b': () => ({ status: 200, body: { name: 'b' } }) })
  await makeClient({ snapshotDir: dir, fetchFn: f, delayMs: 0 }).get('/repos/a/b')
  const offline = makeClient({ snapshotDir: dir, mode: 'offline', fetchFn: () => { throw new Error('network used') } })
  assert.deepEqual(await offline.get('/repos/a/b'), { name: 'b' })
  await assert.rejects(() => offline.get('/repos/a/missing'), /no snapshot/)
})

test('404, 409 and 204 are answers, not errors; other client and server errors are errors', async () => {
  const dir = tmpDir()
  const f = fakeFetch({ '/a': () => ({ status: 404 }), '/b': () => ({ status: 409 }), '/c': () => ({ status: 204 }), '/d': () => ({ status: 422 }) })
  const client = makeClient({ snapshotDir: dir, fetchFn: f, delayMs: 0 })
  assert.equal(await client.status('/a'), 404)
  assert.equal(await client.status('/b'), 409)
  assert.equal(await client.status('/c'), 204)
  await assert.rejects(() => client.get('/d'), /422/)
})

test('a rate limit stops the run with the time to resume, instead of retrying', async () => {
  const f = fakeFetch({ '/x': () => ({ status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1796000000' } }) })
  await assert.rejects(() => makeClient({ snapshotDir: tmpDir(), fetchFn: f, delayMs: 0 }).get('/x'), /rate limit reached, resume after 2026/)
  assert.equal(f.calls.length, 1)
})

test('a blocked or removed repository (403 without a rate limit, 410, 451) reads as not reachable and the run goes on', async () => {
  for (const status of [403, 410, 451]) {
    const f = fakeFetch({ '/r': () => ({ status, body: { message: 'blocked' } }) })
    assert.equal(await makeClient({ snapshotDir: tmpDir(), fetchFn: f, delayMs: 0 }).get('/r'), null, String(status))
  }
})

test('a secondary rate limit (403 with retry-after), a bad token (401) and a server error still stop the run', async () => {
  const slow = fakeFetch({ '/r': () => ({ status: 403, headers: { 'retry-after': '60' } }) })
  await assert.rejects(() => makeClient({ snapshotDir: tmpDir(), fetchFn: slow, delayMs: 0 }).get('/r'), /answered 403/)
  const bad = fakeFetch({ '/r': () => ({ status: 401 }) })
  await assert.rejects(() => makeClient({ snapshotDir: tmpDir(), fetchFn: bad, delayMs: 0 }).get('/r'), /answered 401/)
})

test('a server error is retried and then succeeds', async () => {
  const f = fakeFetch({ '/s': (i) => (i < 2 ? { status: 502 } : { status: 200, body: { ok: true } }) })
  const client = makeClient({ snapshotDir: tmpDir(), fetchFn: f, delayMs: 0 })
  assert.deepEqual(await client.get('/s'), { ok: true })
  assert.equal(f.calls.length, 3)
})

test('paths that are not plain API paths are refused (no host injection, no spaces)', async () => {
  const client = makeClient({ snapshotDir: tmpDir(), fetchFn: fakeFetch({}), delayMs: 0 })
  for (const bad of ['https://evil.example/x', '//evil/x', '/a b', 'repos/a/b', '/a\n/b', '']) await assert.rejects(() => client.get(bad), /unexpected path/, JSON.stringify(bad))
})

test('the token is sent as a header and is never written to a snapshot', async () => {
  const dir = tmpDir()
  const f = fakeFetch({ '/repos/a/b': () => ({ status: 200, body: { name: 'b' } }) })
  await makeClient({ token: 'ghp_SECRETSECRETSECRET1234567890', snapshotDir: dir, fetchFn: f, delayMs: 0 }).get('/repos/a/b')
  assert.equal(f.calls[0].headers.authorization, 'Bearer ghp_SECRETSECRETSECRET1234567890')
  for (const file of fs.readdirSync(dir)) assert.equal(fs.readFileSync(path.join(dir, file), 'utf8').includes('SECRET'), false)
})
