// Measuring: fetch the repository data and its file tree and run the detectors on them. Read only; code of others is never executed.
import { measureRepo } from './detect.mjs'

// A 404 can mean deleted, renamed or private: we cannot tell them apart without a login, so we say exactly that.
export const NOT_REACHABLE = 'not reachable without login (deleted, renamed or private)'

// notMeasured: a reason (string) when a format must not be measured from the repository, for example because its files are not on the default branch.
export async function measureProposalRepo(client, repo, now, { path = null, notMeasured = null, corrections = [] } = {}) {
  if (notMeasured) return { repo, found: false, reason: notMeasured }
  const meta = await client.get(`/repos/${repo}`)
  if (!meta) return { repo, found: false, reason: NOT_REACHABLE }
  const tree = await client.get(`/repos/${repo}/git/trees/${encodeURIComponent(meta.default_branch)}?recursive=1`)
  if (!tree || !Array.isArray(tree.tree)) return { repo, found: true, treeReadable: false, reason: 'file tree not readable (empty repository?)', stars: meta.stargazers_count ?? null, lastPush: (meta.pushed_at || '').slice(0, 10) }
  const paths = tree.tree.filter((t) => t.type === 'blob').map((t) => t.path) // files only: a folder called SPEC.md is not a spec
  if (path && !paths.some((p) => p.startsWith(path.replace(/\/?$/, '/')))) throw new Error(`path ${path} matches no file of ${repo}: check data/extra-formats.json`)
  const measured = { repo, found: true, treeReadable: true, truncated: !!tree.truncated, defaultBranch: meta.default_branch, fork: !!meta.fork, ...measureRepo(paths, meta, now, { path }) }
  return applyCorrections(measured, paths, corrections)
}

const CORRECTABLE = ['spec', 'vectors', 'verifier', 'tests']

// A correction is a hand-made claim about a column, backed by a reason and dated in its "by" field. result "found" (the default) needs a path that
// exists in the real file tree, otherwise the run stops: a correction can never outlive the file it points to. result "no match" retracts a wrong
// "found" and needs no path. byMaker marks evidence written by the maker of this table, so the page can say so.
export function applyCorrections(measured, paths, corrections) {
  if (corrections.length && measured.fork) throw new Error(`corrections cannot apply to ${measured.repo}: it is a fork, so its cells are unknown and a correction would be invisible`)
  for (const c of corrections) {
    if (!CORRECTABLE.includes(c.column)) throw new Error(`correction ${c.id}: unknown column ${c.column}`)
    if (c.result !== undefined && c.result !== 'found' && c.result !== 'no match') throw new Error(`correction ${c.id} ${c.column}: unknown result ${c.result}`)
    if (c.result === 'no match') { measured[c.column] = { found: false, evidence: [], correction: c.reason }; continue }
    if (!paths.includes(c.evidencePath)) throw new Error(`correction ${c.id} ${c.column}: path ${c.evidencePath} is not in the file tree of ${measured.repo}`)
    measured[c.column] = { found: true, evidence: [c.evidencePath], correction: c.reason, ...(c.byMaker ? { byMaker: true } : {}) }
  }
  return measured
}
