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
  if (m.truncated && !k.found && !k.correction) return { value: 'unknown', evidence: [], reason: TRUNCATED_REASON, truncated: true }
  return { value: k.found ? 'found' : 'no match', evidence: k.evidence, truncated: !!m.truncated, ...(k.correction ? { correction: k.correction, correctedOn: k.correctedOn || null } : {}), ...(k.byMaker ? { byMaker: true } : {}) }
}

function proposalRow(p) {
  return {
    id: `issue-${p.n}`, name: p.t, author: p.a, ours: String(p.a).toLowerCase() === 'holistis',
    sourceUrl: `https://github.com/x402-foundation/x402/issues/${p.n}`, sourceName: `x402 issue ${p.n}`,
    state: p.s, date: p.d, readBeforeByMaker: false,
    repo: p.repo || null, repoLinked: p.repoLinked || null, linkedGist: !!p.linkedGist, repoOwnership: p.repoOwnership || null, repoSource: p.repoSource || null,
  }
}

function extraRow(e) {
  return {
    id: e.id, name: e.name, author: e.author, ours: !!e.ours, sourceUrl: e.sourceUrl, sourceName: e.sourceName,
    state: null, date: null, readBeforeByMaker: !!e.readBefore, repo: e.repo, repoLinked: e.repo, linkedGist: false, repoOwnership: null, repoSource: `chosen by the maker: ${e.why}`,
  }
}

const measurementSummary = (m) => (!m || !m.treeReadable || !m.found ? null : { truncated: !!m.truncated, path: m.path ?? null })

// A reading counts as independent when the reader is not the author AND did not simply run the author's own code (that checks the code, not the format).
const readingOf = (x, row) => {
  const reader = String(x.reader).toLowerCase()
  const byAuthor = reader === String(row.author).toLowerCase() || (row.repo !== null && reader === String(row.repo).split('/')[0].toLowerCase()) // the owner of the measured repository wrote it too
  return { ...x, kind: x.kind || 'reimplementation', byAuthor, independent: !byAuthor && x.kind !== 'ran-authors-code' }
}

// A confirmation counts only when it comes from the maker of the format: the author of the row, or the owner of its repository. Anyone else is refused, not shown.
const confirmationOf = (x, row) => {
  const by = String(x.by).toLowerCase()
  const maker = by === String(row.author).toLowerCase() || (row.repo !== null && by === String(row.repo).split('/')[0].toLowerCase())
  if (!maker) throw new Error(`confirmation of ${row.id} by ${x.by}: only the maker of the format (its author, or the owner of its repository) can confirm a row`)
  return { by: x.by, date: x.date, what: x.what, link: x.link, where: x.where }
}

// Issue rows in issue order, then the maker-chosen rows by id. The order says nothing about quality or popularity.
const issueNumber = (r) => (/^issue-(\d+)$/.test(r.id) ? Number(r.id.slice(6)) : Infinity)
const byOrder = (a, b) => (issueNumber(a) - issueNumber(b)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

export function buildMatrix({ proposals, extra, measurements, readings, confirmations = [], measuredOn, seen = {} }) {
  const counts = { titleMatches: proposals.length, matched: proposals.length, removedOnRequest: 0, notFormats: [], warnings: [], ...seen }
  const rows = [...proposals.map(proposalRow), ...extra.map(extraRow)]
  for (const r of rows) {
    const m = measurements[r.id] || null
    r.measurement = measurementSummary(m)
    r.cells = Object.fromEntries(COLUMNS.map((c) => [c, cell(m, c)]))
    r.readings = readings.filter((x) => x.format === r.id).map((x) => readingOf(x, r))
    r.confirmations = confirmations.filter((x) => x.format === r.id).map((x) => confirmationOf(x, r))
  }
  rows.sort(byOrder)
  // readable = at least one of the four questions could be answered (a truncated file list can still show a spec)
  const unknown = rows.filter((r) => ['spec', 'vectors', 'verifier', 'tests'].every((k) => r.cells[k].value === 'unknown')).length
  const summary = {
    rows: rows.length, readable: rows.length - unknown, unknown,
    withIndependentReading: rows.filter((r) => r.readings.some((x) => x.independent)).length,
    withIndependentReadingNotByUs: rows.filter((r) => r.readings.some((x) => x.independent && !x.ours)).length,
    withConfirmationByMaker: rows.filter((r) => r.confirmations.length > 0).length,
  }
  const selection = {
    source: SELECTION.source, themeRegex: String(SELECTION.themeRegex), minComments: SELECTION.minComments, max: SELECTION.max, excluded: SELECTION.excluded,
    titleMatches: counts.titleMatches, matched: counts.matched, shown: proposals.length, removedOnRequest: counts.removedOnRequest, notFormats: counts.notFormats,
  }
  return { version: VERSION, measuredOn, selection, columns: COLUMNS, summary, warnings: counts.warnings, rows }
}
