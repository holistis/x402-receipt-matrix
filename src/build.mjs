// Building the matrix data: proposals + measurements + readings become one object. Pure: the same input gives byte-for-byte the same output
// (no clock, no randomness; the date comes in as a parameter). Rendering to Markdown and HTML lives in render.mjs.
// Nothing here ranks: rows are in issue order, and no popularity or activity figure (stars, last push, comment count shown) is carried into the output.
import { SELECTION } from './collect.mjs'
import { COLUMNS } from './detect.mjs'

const VERSION = '0.1.0'
const FORK_REASON = "the repository is a fork, so most of its files are someone else's"
const TRUNCATED_REASON = 'the file list was truncated by GitHub, so a file that is missing cannot be told from a file that was not listed'
const NO_REPO_REASON = "no repository found in the proposal or in the author's own comments"

function cell(m, column) {
  if (!m) return { value: 'unknown', evidence: [], reason: NO_REPO_REASON }
  if (!m.found || !m.treeReadable) return { value: 'unknown', evidence: [], reason: m.reason }
  if (m.fork) return { value: 'unknown', evidence: [], reason: FORK_REASON }
  const k = m[column]
  if (m.truncated && !k.found) return { value: 'unknown', evidence: [], reason: TRUNCATED_REASON, truncated: true }
  return { value: k.found ? 'found' : 'no match', evidence: k.evidence, truncated: !!m.truncated, ...(k.correction ? { correction: k.correction } : {}), ...(k.byMaker ? { byMaker: true } : {}) }
}

function proposalRow(p) {
  return {
    id: `issue-${p.n}`, name: p.t, author: p.a, ours: String(p.a).toLowerCase() === 'holistis',
    sourceUrl: `https://github.com/x402-foundation/x402/issues/${p.n}`, sourceName: `x402 issue ${p.n}`,
    comments: p.c, state: p.s, date: p.d,
    repo: p.repo || null, repoLinked: p.repoLinked || null, linkedGist: !!p.linkedGist, repoOwnership: p.repoOwnership || null, repoSource: p.repoSource || null,
  }
}

function extraRow(e) {
  return {
    id: e.id, name: e.name, author: e.author, ours: !!e.ours, sourceUrl: e.sourceUrl, sourceName: e.sourceName,
    comments: null, state: null, date: null, repo: e.repo, repoLinked: e.repo, linkedGist: false, repoOwnership: null, repoSource: `chosen by hand: ${e.why}`,
  }
}

const measurementSummary = (m) => (!m || !m.treeReadable || !m.found ? null : { truncated: !!m.truncated, path: m.path ?? null })

// Issue rows in issue order, then the hand-chosen rows by id. The order says nothing about quality or popularity.
const issueNumber = (r) => (/^issue-(\d+)$/.test(r.id) ? Number(r.id.slice(6)) : Infinity)
const byOrder = (a, b) => (issueNumber(a) - issueNumber(b)) || a.id.localeCompare(b.id)

export function buildMatrix({ proposals, extra, measurements, readings, measuredOn, seen = { matched: proposals.length, removedOnRequest: 0 } }) {
  const rows = [...proposals.map(proposalRow), ...extra.map(extraRow)]
  for (const r of rows) {
    const m = measurements[r.id] || null
    r.measurement = measurementSummary(m)
    r.cells = Object.fromEntries(COLUMNS.map((c) => [c, cell(m, c)]))
    r.readings = readings.filter((x) => x.format === r.id).map((x) => ({ ...x, independent: String(x.reader).toLowerCase() !== String(r.author).toLowerCase() }))
  }
  rows.sort(byOrder)
  const unknown = rows.filter((r) => r.cells.spec.value === 'unknown').length
  const summary = {
    rows: rows.length, readable: rows.length - unknown, unknown,
    withIndependentReading: rows.filter((r) => r.readings.some((x) => x.independent)).length,
    withIndependentReadingNotByUs: rows.filter((r) => r.readings.some((x) => x.independent && !x.ours)).length,
  }
  const selection = {
    source: SELECTION.source, themeRegex: String(SELECTION.themeRegex), minComments: SELECTION.minComments, max: SELECTION.max, excluded: SELECTION.excluded,
    matched: seen.matched, shown: proposals.length, removedOnRequest: seen.removedOnRequest,
  }
  return { version: VERSION, measuredOn, selection, columns: COLUMNS, summary, rows }
}
