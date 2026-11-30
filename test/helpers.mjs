// Shared test helpers: a fake GitHub client and a fake fetch. No network anywhere in the tests.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const tmpDir = (prefix = 'matrix-test-') => fs.mkdtempSync(path.join(os.tmpdir(), prefix))

// A client that answers from a map { path: body } and counts what was asked. Unknown paths answer null (like a 404).
export function fakeClient(map = {}, statuses = {}) {
  const asked = []
  return {
    asked,
    async get(p) { asked.push(p); return p in map ? map[p] : null },
    async status(p) { asked.push(p); return p in statuses ? statuses[p] : 404 },
  }
}

// A fake fetch for the real client: routes is { path: (callIndex, headers) => ({status, body, etag}) }.
export function fakeFetch(routes) {
  const calls = []
  const fn = async (url, opts = {}) => {
    const p = url.replace('https://api.github.com', '')
    const handler = routes[p]
    calls.push({ path: p, headers: opts.headers || {} })
    if (!handler) return response(404, null)
    const idx = calls.filter((c) => c.path === p).length - 1
    const r = handler(idx, opts.headers || {})
    return response(r.status ?? 200, r.body ?? null, r.etag, r.headers)
  }
  fn.calls = calls
  return fn
}

function response(status, body, etag, extra = {}) {
  const headers = new Map(Object.entries({ ...(etag ? { etag } : {}), ...extra }))
  return { status, headers: { get: (k) => headers.get(k.toLowerCase()) ?? null }, json: async () => body }
}

export const tree = (...paths) => ({ tree: paths.map((p) => ({ path: p, type: 'blob' })), truncated: false })
export const meta = (over = {}) => ({ default_branch: 'main', stargazers_count: 3, pushed_at: '2026-11-20T00:00:00Z', archived: false, fork: false, license: { spdx_id: 'MIT' }, ...over })
