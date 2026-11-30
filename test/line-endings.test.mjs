import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

// The same trap as in another project: a checkout with CRLF line endings changes the bytes that get hashed and compared.
// .gitattributes forces LF; this test fails when a text file in the repository has a CR, wherever it was checked out.
test('.gitattributes forces LF for text files', () => {
  assert.match(fs.readFileSync(path.join(root, '.gitattributes'), 'utf8'), /\* text=auto eol=lf/)
})

test('no tracked text file contains a carriage return', () => {
  const dirs = ['src', 'bin', 'tools', 'test', 'data', 'schema', 'docs', 'out', '.github']
  const bad = []
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`
      if (e.isDirectory()) { if (!['golden', 'snapshots', 'node_modules'].includes(e.name)) walk(rel) } else if (/\.(mjs|json|md|yml|html)$/.test(e.name) && fs.readFileSync(path.join(root, rel), 'utf8').includes('\r')) bad.push(rel)
    }
  }
  for (const d of dirs) walk(d)
  for (const f of ['README.md', 'METHOD.md', 'ARCHITECTURE.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'package.json']) if (fs.readFileSync(path.join(root, f), 'utf8').includes('\r')) bad.push(f)
  assert.deepEqual(bad, [])
})
