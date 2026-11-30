// Copies the file lists of the golden-set repositories out of the snapshots into test/golden/trees, so the benchmark test needs no snapshot hashes.
// Usage: node tools/make-golden-trees.mjs owner/repo [owner/repo ...]
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const read = (p) => { const f = path.join(root, 'snapshots', crypto.createHash('sha1').update(p).digest('hex') + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).body : null }
fs.mkdirSync(path.join(root, 'test/golden/trees'), { recursive: true })
for (const repo of process.argv.slice(2)) {
  const meta = read(`/repos/${repo}`)
  const tree = meta && read(`/repos/${repo}/git/trees/${encodeURIComponent(meta.default_branch)}?recursive=1`)
  if (!tree || !tree.tree) { console.log('no tree for', repo); continue }
  const paths = tree.tree.filter((t) => t.type === 'blob' || t.type === 'tree').map((t) => t.path)
  fs.writeFileSync(path.join(root, 'test/golden/trees', repo.replace('/', '__') + '.json'), JSON.stringify({ repo, defaultBranch: meta.default_branch, fork: !!meta.fork, paths }))
  console.log(repo, paths.length)
}
