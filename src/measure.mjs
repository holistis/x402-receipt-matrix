// Measuring: fetch the repository data and its file tree and run the detectors on them. Read only; code of others is never executed.
import { measureRepo } from './detect.mjs'

// notMeasured: a reason (string) when a format must not be measured from the repository, for example because its files are not on the default branch.
export async function measureProposalRepo(client, repo, now, { path = null, notMeasured = null, corrections = [] } = {}) {
  if (notMeasured) return { repo, found: false, reason: notMeasured }
  const meta = await client.get(`/repos/${repo}`)
  if (!meta) return { repo, found: false, reason: 'repository not found (deleted or private)' }
  const tree = await client.get(`/repos/${repo}/git/trees/${encodeURIComponent(meta.default_branch)}?recursive=1`)
  if (!tree || !Array.isArray(tree.tree)) return { repo, found: true, treeReadable: false, reason: 'file tree not readable (empty repository?)', stars: meta.stargazers_count ?? null, lastPush: (meta.pushed_at || '').slice(0, 10) }
  const paths = tree.tree.filter((t) => t.type === 'blob').map((t) => t.path) // files only: a folder called SPEC.md is not a spec
  const measured = { repo, found: true, treeReadable: true, truncated: !!tree.truncated, defaultBranch: meta.default_branch, fork: !!meta.fork, ...measureRepo(paths, meta, now, { path }) }
  return applyCorrections(measured, paths, corrections)
}

// A correction is a hand-made claim that a column is 'found', backed by a path. The path must exist in the real file tree,
// otherwise the run stops: a correction can never outlive the file it points to.
export function applyCorrections(measured, paths, corrections) {
  if (corrections.length && measured.fork) throw new Error(`corrections cannot apply to ${measured.repo}: it is a fork, so its cells are unknown and a correction would be invisible`)
  for (const c of corrections) {
    if (!paths.includes(c.evidencePath)) throw new Error(`correction ${c.id} ${c.column}: path ${c.evidencePath} is not in the file tree of ${measured.repo}`)
    measured[c.column] = { found: true, evidence: [c.evidencePath], correction: c.reason }
  }
  return measured
}
