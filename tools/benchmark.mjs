// Benchmark of the detectors against the hand labels of the golden set. Pure given the files in test/golden.
// Usage: node tools/benchmark.mjs        prints the Markdown that belongs between the benchmark markers in METHOD.md
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { detectSpec, detectVectors, detectVerifier, detectTests } from '../src/detect.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export const DETECTORS = { spec: detectSpec, vectors: detectVectors, verifier: detectVerifier, tests: detectTests }

export function runBenchmark(goldenDir = path.join(root, 'test/golden'), detectors = DETECTORS) {
  const labels = JSON.parse(fs.readFileSync(path.join(goldenDir, 'labels.json'), 'utf8'))
  const result = { sets: {}, misses: [], falseHits: [] }
  for (const entry of labels.repos) {
    const tree = JSON.parse(fs.readFileSync(path.join(goldenDir, 'trees', entry.repo.replace('/', '__') + '.json'), 'utf8'))
    for (const column of Object.keys(detectors)) {
      const truth = entry[column]
      if (truth === null || truth === undefined) continue
      const found = detectors[column](tree.paths).found
      const s = (result.sets[entry.set] = result.sets[entry.set] || {})
      const c = (s[column] = s[column] || { tp: 0, fp: 0, fn: 0, tn: 0 })
      if (found && truth) c.tp++
      else if (found && !truth) { c.fp++; result.falseHits.push(`${entry.repo} ${column}`) }
      else if (!found && truth) { c.fn++; result.misses.push(`${entry.repo} ${column}`) }
      else c.tn++
    }
  }
  return result
}

const ratio = (a, b) => (b === 0 ? 'n/a' : (a / b).toFixed(2))
export function renderBenchmark(result) {
  const lines = ['| Set | Column | Precision | Recall | Agree / labelled |', '|---|---|---|---|---|']
  for (const set of ['tuning', 'holdout']) {
    const s = result.sets[set] || {}
    let all = { tp: 0, fp: 0, fn: 0, tn: 0 }
    for (const column of Object.keys(DETECTORS)) {
      const c = s[column]
      if (!c) continue
      lines.push(`| ${set} | ${column} | ${ratio(c.tp, c.tp + c.fp)} | ${ratio(c.tp, c.tp + c.fn)} | ${c.tp + c.tn} / ${c.tp + c.fp + c.fn + c.tn} |`)
      all = { tp: all.tp + c.tp, fp: all.fp + c.fp, fn: all.fn + c.fn, tn: all.tn + c.tn }
    }
    lines.push(`| ${set} | all | ${ratio(all.tp, all.tp + all.fp)} | ${ratio(all.tp, all.tp + all.fn)} | ${all.tp + all.tn} / ${all.tp + all.fp + all.fn + all.tn} |`)
  }
  const list = (a) => (a.length ? a.join('; ') : 'none')
  lines.push('', `Missed (the thing exists, the name rule did not match): ${list(result.misses)}.`)
  lines.push(`False hits (the rule matched, the person says it does not exist): ${list(result.falseHits)}.`)
  return lines.join('\n')
}

export const BLOCK_START = '<!-- benchmark:start -->'
export const BLOCK_END = '<!-- benchmark:end -->'

// Replace the text between the markers in a document by the rendered benchmark.
export function withBenchmarkBlock(doc, rendered) {
  const a = doc.indexOf(BLOCK_START)
  const b = doc.indexOf(BLOCK_END)
  if (a < 0 || b < a) throw new Error('benchmark markers not found')
  return `${doc.slice(0, a + BLOCK_START.length)}\n${rendered}\n${doc.slice(b)}`
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const rendered = renderBenchmark(runBenchmark())
  if (process.argv.includes('--write')) {
    const file = path.join(root, 'METHOD.md')
    fs.writeFileSync(file, withBenchmarkBlock(fs.readFileSync(file, 'utf8'), rendered))
    console.log('METHOD.md benchmark block updated')
  } else console.log(rendered)
}
