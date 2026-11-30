#!/usr/bin/env node
// Thin shell around the pipeline: read the data files, call runPipeline, write the outputs.
// Online it fetches GitHub data and stores snapshots; with --offline it reads only from snapshots/ and rebuilds the same bytes.
// Usage: node bin/run.mjs [--offline] [--now=2026-11-30T12:00:00Z] [--out=out]
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeClient, getToken } from '../src/github.mjs'
import { runPipeline, resolveNow } from '../src/pipeline.mjs'
import { toMarkdown, toHtml } from '../src/render.mjs'
import { writeAtomic, readJsonOr } from '../src/fsutil.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (name) => process.argv.find((a) => a.startsWith('--' + name + '='))?.split('=')[1]
const offline = process.argv.includes('--offline')
const outDir = arg('out') || 'out'
const read = (f) => { const v = readJsonOr(path.join(root, f)); if (v === null) throw new Error('cannot read ' + f); return v }
const write = (f, content) => writeAtomic(path.join(root, f), typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n')

const lastRunFile = path.join(root, 'snapshots', 'last-run.json')
const now = resolveNow({ offline, nowArg: arg('now'), lastRunNow: (readJsonOr(lastRunFile) || {}).now, clockNow: new Date().toISOString() })
const client = makeClient({ token: offline ? null : getToken(), snapshotDir: path.join(root, 'snapshots'), mode: offline ? 'offline' : 'online' })
const { matrix } = await runPipeline({
  client, now,
  issues: read('data/issues.json'), extra: read('data/extra-formats.json'), corrections: read('data/corrections.json'), readings: read('data/readings.json'),
  attributions: read('data/attributions.json'), exclusions: read('data/exclusions.json'),
})
write(`${outDir}/matrix.json`, matrix)
write(`${outDir}/MATRIX.md`, toMarkdown(matrix))
write(`${outDir}/index.html`, toHtml(matrix))
if (!offline) writeAtomic(lastRunFile, JSON.stringify({ now }))
console.log(JSON.stringify(matrix.summary), '| requests:', client.stats.requests, '| not modified (free):', client.stats.notModified)
