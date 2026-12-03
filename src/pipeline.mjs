// The whole chain as one function: select proposals, find and attribute their repositories, measure, apply corrections, build the matrix.
// It takes its inputs as arguments and does no file or clock access of its own, so a test can run it with a fake GitHub.
import { selectProposals, countMatching, countTitleMatches, findRepo } from './collect.mjs'
import { determineOwnership, isAttributed, CONFIRMED } from './ownership.mjs'
import { measureProposalRepo } from './measure.mjs'
import { buildMatrix } from './build.mjs'
import { assertInputs, standingExclusions, standingAttribution, staleOverrides, validMoment } from './inputs.mjs'

export const GIST_REASON = 'the linked item is a gist, not a repository; gists are not measured'
export const INCOMPLETE_REASON = 'the comments of the proposal could not be read in full, so a repository in them cannot be ruled out'

// Which moment does a run stand for? Online: the clock. Offline: the moment given, or else the moment of the last online run, so that an
// offline rebuild gives the same bytes. Offline without either is an error. The clock is a parameter: this module never reads it.
export function resolveNow({ offline, nowArg, lastRunNow, clockNow }) {
  if (nowArg) return validMoment(nowArg)
  if (!offline) return validMoment(clockNow)
  if (lastRunNow) return validMoment(lastRunNow)
  throw new Error('offline needs --now=... or a previous online run (snapshots/last-run.json)')
}

// The repository of one proposal and who owns it. A verified entry of data/attributions.json wins over what the text says.
async function attribute(client, issue, attribution) {
  if (attribution) return { found: { repo: attribution.repo, source: `confirmed in public: ${attribution.evidenceUrl}`, links: [attribution.repo], gist: false }, ownership: CONFIRMED }
  const found = await findRepo(client, issue)
  return { found, ownership: found.repo ? (await determineOwnership(client, found.repo, issue.a)).kind : null }
}

const rowNumber = (p) => `issue-${p.n}`

// Everything the exclusions need to know: who wrote each row the rule selects, and who made each hand-chosen format.
const authorsOf = (issues, extra) => ({ ...Object.fromEntries(selectProposals(issues).map((p) => [rowNumber(p), p.a])), ...Object.fromEntries(extra.map((e) => [e.id, e.author])) })

export async function runPipeline({
  client, issues, extra: allExtra, corrections: allCorrections, readings: allReadings, now,
  attributions: allAttributions = [], exclusions: allExclusions = [], confirmations: allConfirmations = [], lenient = false,
}) {
  const warnings = []
  const warn = (message) => warnings.push(message)
  assertInputs({
    rowIds: [...selectProposals(issues).map(rowNumber), ...allExtra.map((e) => e.id)], extra: allExtra, readings: allReadings,
    corrections: allCorrections, attributions: allAttributions, exclusions: allExclusions, confirmations: allConfirmations,
  })
  const standing = await standingExclusions({ client, exclusions: allExclusions, authors: authorsOf(issues, allExtra), lenient, warn })
  const gone = new Set(standing.map((x) => x.id))
  const extra = allExtra.filter((e) => !gone.has(e.id))
  const keep = (x) => !gone.has(x.id)
  const [corrections, attributions] = [allCorrections.filter(keep), allAttributions.filter(keep)]
  const readings = allReadings.filter((r) => !gone.has(r.format))
  const confirmations = allConfirmations.filter((c) => !gone.has(c.format))
  const selected = selectProposals(issues, undefined, [...gone])
  if (selected.length === 0) throw new Error('no issue was selected: refusing to write an empty matrix (is data/issues.json empty, or the rule too narrow?)')
  const proposals = []
  const measurements = {}
  for (const issue of selected) {
    const id = rowNumber(issue)
    const attribution = await standingAttribution({ client, attribution: attributions.find((a) => a.id === id), author: issue.a, lenient, warn })
    const { found, ownership } = await attribute(client, issue, attribution)
    const attributed = Boolean(found.repo) && isAttributed(ownership)
    proposals.push({ ...issue, repo: attributed ? found.repo : null, repoLinked: found.repo, repoOwnership: ownership, repoSource: found.source, linkedGist: found.gist })
    const forId = corrections.filter((c) => c.id === id)
    if (attributed) measurements[id] = await measureProposalRepo(client, found.repo, Date.parse(now), { corrections: forId, warn: lenient ? warn : null })
    else if (found.repo) measurements[id] = { repo: found.repo, found: false, reason: `the linked repository belongs to ${ownership}, so it is not attributed to the author` }
    else if (found.gist) measurements[id] = { found: false, reason: GIST_REASON }
    else if (found.incomplete) measurements[id] = { found: false, reason: INCOMPLETE_REASON }
  }
  for (const e of extra) {
    const options = { path: e.path || null, notMeasured: e.notMeasured || null, corrections: corrections.filter((c) => c.id === e.id), warn: lenient ? warn : null }
    measurements[e.id] = await measureProposalRepo(client, e.repo, Date.parse(now), options)
  }
  staleOverrides({ corrections, attributions, measurements, ids: new Set(proposals.map(rowNumber)), lenient, warn })
  const issueOf = (id) => issues.find((i) => rowNumber(i) === id) || {}
  const describe = (x) => ({ id: x.id, title: issueOf(x.id).t || '', author: issueOf(x.id).a || '', url: `https://github.com/x402-foundation/x402/issues/${x.id.slice(6)}`, reason: x.reason })
  const notFormats = standing.filter((x) => x.kind === 'not-a-format').map(describe)
  const seen = { titleMatches: countTitleMatches(issues), matched: countMatching(issues), removedOnRequest: standing.filter((x) => x.kind === 'request').length, notFormats, warnings }
  const matrix = buildMatrix({ proposals, extra, measurements, readings, confirmations, measuredOn: now.slice(0, 10), seen })
  return { proposals, measurements, matrix }
}
