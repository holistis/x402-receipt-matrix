#!/usr/bin/env node
// Thin shell around the pipeline: read the data files, check them against their schemas, call runPipeline, write the outputs.
// Online it fetches GitHub data and stores snapshots; with --offline it reads only from snapshots/ and rebuilds the same bytes.
// With --lenient (the weekly refresh) what a third party can break (a file that disappears, a deleted comment) becomes a warning in the output.
// Usage: node bin/run.mjs [--offline] [--lenient] [--now=2026-11-30T12:00:00Z] [--out=out]
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeClient, getToken } from '../src/github.mjs'
import { runPipeline, resolveNow } from '../src/pipeline.mjs'
import { toMarkdown, toHtml } from '../src/render.mjs'
import { writeAtomic, readJsonOr } from '../src/fsutil.mjs'
import { validate } from '../tools/validate.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (name) => process.argv.find((a) => a.startsWith('--' + name + '='))?.split('=')[1]
const offline = process.argv.includes('--offline')
const lenient = process.argv.includes('--lenient')
const outDir = arg('out') || 'out'
const read = (f) => { const v = readJsonOr(path.join(root, f)); if (v === null) throw new Error('cannot read ' + f); return v }
const write = (f, content) => writeAtomic(path.join(root, f), typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n')

// A data file must be a list of entries that fit its schema: a typo is an error here, not a wrong row on the page.
const inputsSchema = read('schema/inputs.schema.json')
function readList(file, definition) {
  const list = read(file)
  if (!Array.isArray(list)) throw new Error(`${file} must be a list`)
  list.forEach((entry, i) => {
    const errors = validate(entry, { $ref: `#/$defs/${definition}`, $defs: inputsSchema.$defs })
    if (errors.length) throw new Error(`${file} entry ${i}: ${errors.join('; ')}`)
  })
  return list
}

const lastRunFile = path.join(root, 'snapshots', 'last-run.json')
const now = resolveNow({ offline, nowArg: arg('now'), lastRunNow: (readJsonOr(lastRunFile) || {}).now, clockNow: new Date().toISOString() })
const client = makeClient({ token: offline ? null : getToken(), snapshotDir: path.join(root, 'snapshots'), mode: offline ? 'offline' : 'online' })
const { matrix } = await runPipeline({
  client, now, lenient,
  issues: readList('data/issues.json', 'issue'), extra: readList('data/extra-formats.json', 'extraFormat'), corrections: readList('data/corrections.json', 'correction'),
  readings: readList('data/readings.json', 'reading'), attributions: readList('data/attributions.json', 'attribution'), exclusions: readList('data/exclusions.json', 'exclusion'),
  confirmations: readList('data/confirmations.json', 'confirmation'),
})
write(`${outDir}/matrix.json`, matrix)
write(`${outDir}/MATRIX.md`, toMarkdown(matrix))
write(`${outDir}/index.html`, toHtml(matrix))
if (!offline) writeAtomic(lastRunFile, JSON.stringify({ now }))
console.log(JSON.stringify(matrix.summary), '| warnings:', matrix.warnings.length, '| requests:', client.stats.requests, '| not modified (free):', client.stats.notModified)
for (const w of matrix.warnings) console.log('warning:', w)
