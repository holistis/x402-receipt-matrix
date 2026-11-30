// Collecting: which proposals enter the matrix and which repository belongs to each. The selection rule lives here so it can be recomputed.
import { repoLinks, pickRepo } from './extract.mjs'

export const SELECTION = {
  source: 'x402-foundation/x402, issues (not pull requests), any state',
  themeRegex: /delivery[- ]receipt|proof[- ]of[- ]delivery|receipt|attestation|dispute|evidence|verdict|escrow|auth-capture|reputation|accountability|trust|proof/i,
  minComments: 8,
  max: 26,
  excluded: 'authors whose login contains "bot"',
}

const isBot = (login) => /bot/i.test(login || '')

// Pure: pick the proposals from the list of issues (fields n = number, t = title, a = author, c = comments, s = state, d = date).
// Ties on the number of comments: lowest issue number first.
export function selectProposals(issues, rule = SELECTION) {
  return issues
    .filter((x) => !isBot(x.a) && rule.themeRegex.test(x.t) && (x.c ?? 0) >= rule.minComments)
    .sort((a, b) => (b.c - a.c) || (a.n - b.n))
    .slice(0, rule.max)
}

// Fetch the full text and the author's own comments and look for the repository in them. Where the choice came from is kept.
export async function findRepo(client, issue) {
  const full = await client.get(`/repos/x402-foundation/x402/issues/${issue.n}`)
  const fromBody = repoLinks(full && full.body)
  const candidate = pickRepo(fromBody, issue.a)
  if (candidate && candidate.split('/')[0].toLowerCase() === String(issue.a).toLowerCase()) return { repo: candidate, source: 'text of the proposal', links: fromBody }
  let fromComments = []
  if ((issue.c ?? 0) > 0) {
    const comments = await client.get(`/repos/x402-foundation/x402/issues/${issue.n}/comments?per_page=100`)
    fromComments = (comments || []).filter((r) => r.user && r.user.login.toLowerCase() === String(issue.a).toLowerCase()).flatMap((r) => repoLinks(r.body))
  }
  const all = [...new Set([...fromBody, ...fromComments])]
  const chosen = pickRepo(all, issue.a)
  const source = !chosen ? null : fromBody.includes(chosen) ? 'text of the proposal' : "author's own comment"
  return { repo: chosen, source, links: all }
}

// Reading the issue list from GitHub: all issues (not pull requests) of the x402 repository, oldest first, in pages of 100.
// Pages of old issues do not change, so with snapshots a refresh costs almost nothing (conditional requests answer 304 for free).
export const slimIssue = (i) => ({ n: i.number, t: i.title, s: i.state, a: (i.user && i.user.login) || '', d: String(i.created_at).slice(0, 10), c: i.comments ?? 0 })

export async function fetchAllIssues(client, { maxPages = 100 } = {}) {
  const out = []
  for (let page = 1; page <= maxPages; page++) {
    const items = await client.get(`/repos/x402-foundation/x402/issues?state=all&per_page=100&sort=created&direction=asc&page=${page}`)
    if (!Array.isArray(items)) throw new Error(`issue page ${page} could not be read`)
    if (items.length === 0) return out
    out.push(...items.filter((i) => !i.pull_request).map(slimIssue))
  }
  throw new Error(`more than ${maxPages} pages of issues, refusing to work from a partial list`)
}
