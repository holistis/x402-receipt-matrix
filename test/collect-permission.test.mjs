import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fetchAllIssues } from '../src/collect.mjs'

const pages = (list) => ({ get: async (p) => list[Number(new URL(p, 'https://x.invalid').searchParams.get('page')) - 1] ?? [] })
const pr = { number: 1, title: 'a', state: 'open', pull_request: {} }
const issue = { number: 2, title: 'b', state: 'open', user: { login: 'u' }, created_at: '2026-01-01T00:00:00Z' }

test('pages that hold only pull requests are refused, not written as an empty list', async () => {
  await assert.rejects(fetchAllIssues(pages([[pr], [pr]])), /not one issue/)
})

test('issues among pull requests are read', async () => {
  assert.equal((await fetchAllIssues(pages([[pr, issue]]))).length, 1)
})

test('the weekly refresh asks for permission to read issues', () => {
  const yml = fs.readFileSync(new URL('../.github/workflows/refresh.yml', import.meta.url), 'utf8')
  assert.match(yml, /^\s+issues: read$/m)
})
