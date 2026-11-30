// The whole chain as one function: select proposals, find and attribute their repositories, measure, apply corrections, build the matrix.
// It takes its inputs as arguments and does no file or clock access of its own, so a test can run it with a fake GitHub.
import { selectProposals, countMatching, findRepo } from './collect.mjs'
import { determineOwnership, isAttributed, CONFIRMED } from './ownership.mjs'
import { measureProposalRepo } from './measure.mjs'
import { buildMatrix } from './build.mjs'

export const GIST_REASON = 'the linked item is a gist, not a repository; gists are not measured'

// Which moment does a run stand for? Online: the clock. Offline: the moment given, or else the moment of the last online run, so that an
// offline rebuild gives the same bytes. Offline without either is an error. The clock is a parameter: this module never reads it.
export function resolveNow({ offline, nowArg, lastRunNow, clockNow }) {
  if (nowArg) return validMoment(nowArg)
  if (!offline) return validMoment(clockNow)
  if (lastRunNow) return validMoment(lastRunNow)
  throw new Error('offline needs --now=... or a previous online run (snapshots/last-run.json)')
}

// A moment must be a real UTC date and time. "garbage" or "2026-13-45T00:00:00Z" would be stored and reused by every later offline run.
const MOMENT = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const daysIn = (y, m) => (m === 2 ? (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31)
function validMoment(v) {
  const p = MOMENT.exec(String(v))
  // Date.parse alone lets 2026-02-31 roll over into March, so the day is checked against the month.
  if (!p || Number.isNaN(Date.parse(v)) || Number(p[3]) < 1 || Number(p[3]) > daysIn(Number(p[1]), Number(p[2]))) throw new Error(`not a valid moment (UTC, like 2026-11-30T12:00:00Z): ${v}`)
  return v
}

// Inputs that cannot be told apart, or that point at nothing, make wrong rows without a sound, so they stop the run.
const LOGIN = /^[A-Za-z0-9][A-Za-z0-9-]*$/
function assertInputs({ rowIds, extra, readings }) {
  const dup = rowIds.find((id, i) => rowIds.indexOf(id) !== i)
  if (dup) throw new Error(`two rows have the id ${dup}`)
  for (const e of extra) if (/^issue-\d+$/.test(e.id)) throw new Error(`an extra format may not use the issue id ${e.id}`)
  for (const r of readings) {
    if (typeof r.reader !== 'string' || !LOGIN.test(r.reader)) throw new Error(`reading of ${r.format}: the reader "${r.reader}" is not a plain account name`)
    if (!rowIds.includes(r.format)) throw new Error(`reading of ${r.format} does not match a row of the table`)
  }
}

// The repository of one proposal and who owns it. An entry in data/attributions.json (with a public link as proof) wins over what the text says.
async function attribute(client, issue, attribution) {
  if (attribution) return { found: { repo: attribution.repo, source: `confirmed in public: ${attribution.evidenceUrl}`, links: [attribution.repo], gist: false }, ownership: CONFIRMED }
  const found = await findRepo(client, issue)
  return { found, ownership: found.repo ? (await determineOwnership(client, found.repo, issue.a)).kind : null }
}

// An override (correction, attribution) that did not land on its row is stale: stop instead of silently ignoring it.
function assertNoStale({ corrections, attributions, exclusions, measurements, ids, candidates }) {
  for (const c of corrections) {
    const m = measurements[c.id]
    if (!m || !m[c.column] || !m[c.column].correction) throw new Error(`correction ${c.id} ${c.column} was not applied: the row has no readable attributed repository`)
  }
  for (const a of attributions) if (!ids.has(a.id)) throw new Error(`attribution ${a.id} does not match a row of the table`)
  for (const x of exclusions) if (!candidates.has(x.id)) throw new Error(`exclusion ${x.id} does not match an issue the rule selects`)
}

export async function runPipeline({ client, issues, extra, corrections, readings, now, attributions = [], exclusions = [] }) {
  const nowMs = Date.parse(now)
  const forId = (id) => corrections.filter((c) => c.id === id)
  const candidates = new Set(selectProposals(issues).map((p) => `issue-${p.n}`))
  const selected = selectProposals(issues, undefined, exclusions.map((x) => x.id))
  if (selected.length === 0) throw new Error('no issue was selected: refusing to write an empty matrix (is data/issues.json empty, or the rule too narrow?)')
  assertInputs({ rowIds: [...selected.map((i) => `issue-${i.n}`), ...extra.map((e) => e.id)], extra, readings })
  const proposals = []
  const measurements = {}
  for (const issue of selected) {
    const id = `issue-${issue.n}`
    const { found, ownership } = await attribute(client, issue, attributions.find((a) => a.id === id))
    const attributed = Boolean(found.repo) && isAttributed(ownership)
    proposals.push({ ...issue, repo: attributed ? found.repo : null, repoLinked: found.repo, repoOwnership: ownership, repoSource: found.source, linkedGist: found.gist })
    if (attributed) measurements[id] = await measureProposalRepo(client, found.repo, nowMs, { corrections: forId(id) })
    else if (found.repo) measurements[id] = { repo: found.repo, found: false, reason: `the linked repository belongs to ${ownership}, so it is not attributed to the author` }
    else if (found.gist) measurements[id] = { found: false, reason: GIST_REASON }
  }
  for (const e of extra) measurements[e.id] = await measureProposalRepo(client, e.repo, nowMs, { path: e.path || null, notMeasured: e.notMeasured || null, corrections: forId(e.id) })
  assertNoStale({ corrections, attributions, exclusions, measurements, ids: new Set(proposals.map((p) => `issue-${p.n}`)), candidates })
  const seen = { matched: countMatching(issues), removedOnRequest: exclusions.length }
  const matrix = buildMatrix({ proposals, extra, measurements, readings, measuredOn: now.slice(0, 10), seen })
  return { proposals, measurements, matrix }
}
