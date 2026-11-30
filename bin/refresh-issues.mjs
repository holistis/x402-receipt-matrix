#!/usr/bin/env node
// Refresh data/issues.json from GitHub (all x402 issues, slimmed down). Online only; uses snapshots and conditional requests.
// Usage: node bin/refresh-issues.mjs
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeClient, getToken } from '../src/github.mjs'
import { fetchAllIssues } from '../src/collect.mjs'
import { writeAtomic } from '../src/fsutil.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const client = makeClient({ token: getToken(), snapshotDir: path.join(root, 'snapshots') })
const issues = await fetchAllIssues(client)
writeAtomic(path.join(root, 'data/issues.json'), JSON.stringify(issues))
console.log('issues:', issues.length, '| requests:', client.stats.requests, '| not modified (free):', client.stats.notModified)
