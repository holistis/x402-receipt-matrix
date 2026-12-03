// The hand-maintained inputs (corrections, attributions, exclusions, readings, extra formats) are checked here, before anything is measured.
// Inputs that cannot be told apart, or that point at nothing, make wrong rows without a sound, so a strict run stops on them. A lenient run (the weekly
// refresh) turns what a third party can break (a file that disappears, a deleted comment) into a warning in the output instead of stopping everything.
import { verifyStatement } from './proof.mjs'
import { isIgnoredOwner } from './extract.mjs'

const MOMENT = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const daysIn = (y, m) => (m === 2 ? (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31)
export function validMoment(v) {
  const p = MOMENT.exec(String(v))
  // Date.parse alone lets 2026-02-31 roll over into March, so the day is checked against the month.
  if (!p || Number.isNaN(Date.parse(v)) || Number(p[3]) < 1 || Number(p[3]) > daysIn(Number(p[1]), Number(p[2]))) throw new Error(`not a valid moment (UTC, like 2026-11-30T12:00:00Z): ${v}`)
  return v
}

const LOGIN = /^[A-Za-z0-9][A-Za-z0-9-]*$/
const firstDuplicate = (keys) => keys.find((k, i) => keys.indexOf(k) !== i)

export function assertInputs({ rowIds, extra, readings, corrections, attributions, exclusions, confirmations = [] }) {
  const dup = firstDuplicate(rowIds)
  if (dup) throw new Error(`two rows have the id ${dup}`)
  for (const e of extra) if (/^issue-\d+$/.test(e.id)) throw new Error(`an extra format may not use the issue id ${e.id}`)
  for (const r of readings) {
    if (typeof r.reader !== 'string' || !LOGIN.test(r.reader)) throw new Error(`reading of ${r.format}: the reader "${r.reader}" is not a plain account name`)
    if (!rowIds.includes(r.format)) throw new Error(`reading of ${r.format} does not match a row of the table`)
    if (r.ours !== (r.reader.toLowerCase() === 'holistis')) throw new Error(`reading of ${r.format}: ours must be true exactly when the reader is the maker (holistis)`)
  }
  const same = firstDuplicate(readings.map((r) => `${r.format} ${String(r.reader).toLowerCase()} ${r.link}`))
  if (same) throw new Error(`the same reading is listed twice: ${same}`)
  for (const c of confirmations) {
    if (typeof c.by !== 'string' || !LOGIN.test(c.by)) throw new Error(`confirmation of ${c.format}: "${c.by}" is not a plain account name`)
    if (!rowIds.includes(c.format)) throw new Error(`confirmation of ${c.format} does not match a row of the table`)
    if (typeof c.link !== 'string' || !/^https:\/\//.test(c.link)) throw new Error(`confirmation of ${c.format}: the link must be an https address`)
    if (typeof c.where !== 'string' || c.where.trim().length < 3) throw new Error(`confirmation of ${c.format}: say where the statement was made (for example a members-only channel)`)
    try { validMoment(`${c.date}T00:00:00Z`) } catch { throw new Error(`confirmation of ${c.format}: "${c.date}" is not a calendar date like 2026-12-01`) }
  }
  const sameConfirmation = firstDuplicate(confirmations.map((c) => `${c.format} ${String(c.by).toLowerCase()} ${c.link}`))
  if (sameConfirmation) throw new Error(`the same confirmation is listed twice: ${sameConfirmation}`)
  for (const a of attributions) {
    if (typeof a.repo !== 'string' || !/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(a.repo) || typeof a.evidenceUrl !== 'string') throw new Error(`attribution ${a.id}: needs a repo like owner/name and an evidenceUrl`)
    if (isIgnoredOwner(a.repo.split('/')[0])) throw new Error(`attribution ${a.id}: ${a.repo} belongs to a standards or platform account, not to the author`)
  }
  for (const x of exclusions) if (!['request', 'not-a-format'].includes(x.kind) || typeof x.reason !== 'string') throw new Error(`exclusion ${x.id}: needs a kind (request or not-a-format) and a reason`)
  const twice = [['correction', firstDuplicate(corrections.map((c) => `${c.id} ${c.column}`))], ['attribution', firstDuplicate(attributions.map((a) => a.id))], ['exclusion', firstDuplicate(exclusions.map((x) => x.id))]]
  for (const [what, key] of twice) if (key) throw new Error(`two ${what} entries for ${key}: say it once`)
}

// Which exclusions stand? A "not-a-format" one is the maker's own judgement and is shown on the page. A "request" must point at a public statement of the author.
export async function standingExclusions({ client, exclusions, authors, lenient, warn }) {
  const stands = []
  for (const x of exclusions) {
    if (!(x.id in authors)) {
      if (lenient) warn(`exclusion ${x.id} does not match a row the rule selects; ignored`)
      else throw new Error(`exclusion ${x.id} does not match a row the rule selects`)
      continue
    }
    if (x.kind === 'request') {
      const proof = await verifyStatement(client, x.evidenceUrl, authors[x.id])
      if (!proof.ok) {
        if (lenient) { warn(`exclusion ${x.id} not applied: ${proof.reason}`); continue }
        throw new Error(`exclusion ${x.id}: ${proof.reason}`)
      }
    }
    stands.push(x)
  }
  return stands
}

// A verified attribution wins over what the text says; an unverifiable one is refused (strict) or ignored with a warning (lenient).
export async function standingAttribution({ client, attribution, author, lenient, warn }) {
  if (!attribution) return null
  const proof = await verifyStatement(client, attribution.evidenceUrl, author, attribution.repo)
  if (proof.ok) return attribution
  if (lenient) { warn(`attribution ${attribution.id} ignored: ${proof.reason}`); return null }
  throw new Error(`attribution ${attribution.id}: ${proof.reason}`)
}

// An override that did not land on its row is stale.
export function staleOverrides({ corrections, attributions, measurements, ids, lenient, warn }) {
  const problems = []
  for (const c of corrections) {
    const m = measurements[c.id]
    if (!(m && m.treeReadable && !m.fork)) problems.push(`correction ${c.id} ${c.column} was not applied: the row has no readable attributed repository`)
  }
  for (const a of attributions) if (!ids.has(a.id)) problems.push(`attribution ${a.id} does not match a row of the table`)
  for (const p of problems) {
    if (!lenient) throw new Error(p)
    warn(p)
  }
}
