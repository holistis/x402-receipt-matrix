// Small GitHub client with snapshots. Online it fetches and stores the answer; offline it reads only from the snapshots
// (so every run is repeatable and testable without a network). The token comes from GITHUB_TOKEN or from `gh auth token`
// and is never printed or stored.
//
// Efficiency: a stored answer carries its ETag, and the next online request is conditional (If-None-Match). GitHub answers
// 304 for an unchanged resource, which costs no rate-limit quota, and the stored body is reused. Refreshing the matrix
// every day therefore costs a handful of real requests, not a hundred.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeAtomic, readJsonOr } from './fsutil.mjs'

const API = 'https://api.github.com'
const PATH_OK = /^\/[A-Za-z0-9_./%?=&:,~+-]+$/

export function getToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN
  try { return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim() } catch { return null }
}

const keyOf = (p) => crypto.createHash('sha1').update(p).digest('hex')

export function makeClient({ token = null, snapshotDir, mode = 'online', fetchFn = fetch, delayMs = 120 } = {}) {
  if (!snapshotDir) throw new Error('snapshotDir is required')
  fs.mkdirSync(snapshotDir, { recursive: true })
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const fileOf = (p) => path.join(snapshotDir, keyOf(p) + '.json')
  const stats = { requests: 0, notModified: 0 }
  return {
    stats,
    async status(p) { return (await this.fetch(p)).status },
    async get(p) { return (await this.fetch(p)).body },
    async fetch(p) {
      if (!PATH_OK.test(p) || p.includes('//') || p.includes('..')) throw new Error('unexpected path: ' + String(p).slice(0, 60))
      const file = fileOf(p)
      const cached = readJsonOr(file)
      if (mode === 'offline') {
        if (!cached) throw new Error(fs.existsSync(file) ? 'snapshot unreadable (cut off?) for ' + p : 'no snapshot for ' + p)
        return { status: cached.status, body: cached.body }
      }
      stats.requests++
      let res
      for (let attempt = 0; attempt < 3; attempt++) {
        const headers = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }
        if (token) headers.authorization = 'Bearer ' + token
        if (cached && cached.etag) headers['if-none-match'] = cached.etag
        res = await fetchFn(API + p, { headers, signal: AbortSignal.timeout(30000) })
        if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub rate limit reached, resume after ' + new Date(Number(res.headers.get('x-ratelimit-reset')) * 1000).toISOString())
        if (res.status < 500) break
        await sleep(1500 * (attempt + 1))
      }
      if (res.status === 304 && cached) {
        stats.notModified++
        return { status: cached.status, body: cached.body }
      }
      // 403 (without a rate-limit signal), 410 and 451 on one repository (blocked, gone, taken down) are that repository's problem: it reads as
      // "not reachable" and the run goes on. A rate limit (403 with retry-after or no quota left), 401 and every 5xx still stop the whole run.
      const blocked = (res.status === 403 && !res.headers.get('retry-after')) || res.status === 410 || res.status === 451
      const empty = res.status === 404 || res.status === 409 || res.status === 204 || blocked
      const body = empty ? null : await res.json().catch(() => null)
      if (res.status >= 400 && !empty) throw new Error(`GitHub answered ${res.status} for ${p}`)
      writeAtomic(file, JSON.stringify({ path: p, fetchedAt: new Date().toISOString(), status: res.status, etag: res.headers.get('etag') || null, body }))
      await sleep(delayMs)
      return { status: res.status, body }
    },
  }
}
