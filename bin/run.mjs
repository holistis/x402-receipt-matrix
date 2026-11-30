#!/usr/bin/env node
// Thin shell around the pipeline: read the data files, call runPipeline, write the outputs.
// Online it fetches GitHub data and stores snapshots; with --offline it reads only from snapshots/ (repeatable).
// Usage: node bin/run.mjs [--offline] [--now=2026-11-30T12:00:00Z] [--out=out]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeClient, getToken } from '../src/github.mjs'
import { runPipeline } from '../src/pipeline.mjs'
import { toMarkdown, toHtml } from '../src/render.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (name) => process.argv.find((a) => a.startsWith('--' + name + '='))?.split('=')[1]
const offline = process.argv.includes('--offline')
const now = arg('now') || new Date().toISOString()
const outDir = arg('out') || 'out'
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'))
const write = (f, content) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n') }

const client = makeClient({ token: offline ? null : getToken(), snapshotDir: path.join(root, 'snapshots'), mode: offline ? 'offline' : 'online' })
const { proposals, measurements, matrix } = await runPipeline({
  client, now,
  issues: read('data/issues.json'), extra: read('data/extra-formats.json'), corrections: read('data/corrections.json'), readings: read('data/readings.json'),
})
write('data/proposals.json', proposals)
write('data/measurements.json', measurements)
write(`${outDir}/matrix.json`, matrix)
write(`${outDir}/MATRIX.md`, toMarkdown(matrix))
write(`${outDir}/index.html`, toHtml(matrix))
console.log(JSON.stringify(matrix.summary), '| requests:', client.stats.requests, '| not modified (free):', client.stats.notModified)
