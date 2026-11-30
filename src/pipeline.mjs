// The whole chain as one function: select proposals, find and attribute their repositories, measure, apply corrections, build the matrix.
// It takes its inputs as arguments and does no file or clock access of its own, so a test can run it with a fake GitHub.
import { selectProposals, findRepo } from './collect.mjs'
import { determineOwnership, isAttributed } from './ownership.mjs'
import { measureProposalRepo } from './measure.mjs'
import { buildMatrix } from './build.mjs'

// Which moment does a run stand for? Online: the clock. Offline: the moment given, or else the moment of the last online run, so that an
// offline rebuild gives the same bytes. Offline without either is an error. The clock is a parameter: this module never reads it.
export function resolveNow({ offline, nowArg, lastRunNow, clockNow }) {
  if (nowArg) return nowArg
  if (!offline) return clockNow
  if (lastRunNow) return lastRunNow
  throw new Error('offline needs --now=... or a previous online run (snapshots/last-run.json)')
}

export async function runPipeline({ client, issues, extra, corrections, readings, now }) {
  const nowMs = Date.parse(now)
  const forId = (id) => corrections.filter((c) => c.id === id)
  const proposals = []
  const measurements = {}
  for (const issue of selectProposals(issues)) {
    const found = await findRepo(client, issue)
    const ownership = found.repo ? (await determineOwnership(client, found.repo, issue.a)).kind : null
    const attributed = Boolean(found.repo) && isAttributed(ownership)
    proposals.push({ ...issue, repo: attributed ? found.repo : null, repoLinked: found.repo, repoOwnership: ownership, repoSource: found.source })
    const id = `issue-${issue.n}`
    if (attributed) measurements[id] = await measureProposalRepo(client, found.repo, nowMs, { corrections: forId(id) })
    else if (found.repo) measurements[id] = { repo: found.repo, found: false, reason: `the linked repository belongs to ${ownership}, so it is not attributed to the author` }
  }
  for (const e of extra) measurements[e.id] = await measureProposalRepo(client, e.repo, nowMs, { path: e.path || null, notMeasured: e.notMeasured || null, corrections: forId(e.id) })
  // A correction that did not land on its cell is stale: stop instead of silently ignoring it.
  for (const c of corrections) {
    const m = measurements[c.id]
    if (!m || !m[c.column] || !m[c.column].correction) throw new Error(`correction ${c.id} ${c.column} was not applied: the row has no readable attributed repository`)
  }
  const matrix = buildMatrix({ proposals, extra, measurements, readings, measuredOn: now.slice(0, 10) })
  return { proposals, measurements, matrix }
}
