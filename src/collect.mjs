// Collecting: which proposals enter the matrix and which repository belongs to each. The selection rule lives here so it can be recomputed.
import { repoLinks, pickRepo, hasGistLink } from './extract.mjs'

export const SELECTION = {
  source: 'x402-foundation/x402, issues (not pull requests), any state',
  themeRegex: /delivery[- ]receipt|proof[- ]of[- ][a-z]+|receipt|attestation|dispute|evidence|verdict|escrow|auth-capture|accountability/i,
  minComments: 8,
  max: 60, // a safety cap, not a filter: while fewer issues match, every one of them is shown
  excluded: 'bot accounts (a login ending in [bot], -bot or _bot), and rows removed on request (data/exclusions.json)',
}

// "abbott" and "robotics-lab" are people and projects; only a login that ends like a bot account is one.
const isBot = (login) => /\[bot\]$|[-_]bot$/i.test(login || '')
const matching = (issues, rule) => issues.filter((x) => !isBot(x.a) && rule.themeRegex.test(x.t) && (x.c ?? 0) >= rule.minComments)

// Pure: pick the proposals from the list of issues (fields n = number, t = title, a = author, c = comments, s = state, d = date).
// removedIds: row ids ("issue-123") taken out on request. Ties on the number of comments: lowest issue number first (only matters above the cap).
export function selectProposals(issues, rule = SELECTION, removedIds = []) {
  const gone = new Set(removedIds)
  return matching(issues, rule)
    .filter((x) => !gone.has(`issue-${x.n}`))
    .sort((a, b) => (b.c - a.c) || (a.n - b.n))
    .slice(0, rule.max)
}

// How many issues match the rule before the cap and before any removal on request: the page says how many were seen and how many are shown.
export const countMatching = (issues, rule = SELECTION) => matching(issues, rule).length
// How many issues have a matching title at any number of comments: the comment threshold is a choice, so the page says how many it leaves out.
export const countTitleMatches = (issues, rule = SELECTION) => matching(issues, { ...rule, minComments: 0 }).length

// The author's own comments, all pages (an issue can have far more than 100: some of the selected ones have over 280).
const MAX_COMMENT_PAGES = 10
async function authorComments(client, issue) {
  const all = []
  for (let page = 1; page <= MAX_COMMENT_PAGES; page++) {
    const batch = await client.get(`/repos/x402-foundation/x402/issues/${issue.n}/comments?per_page=100${page > 1 ? `&page=${page}` : ''}`)
    if (!Array.isArray(batch)) return { list: own(all, issue), complete: false } // blocked, gone or unreadable: say so, do not pretend there was nothing
    all.push(...batch)
    if (batch.length < 100) return { list: own(all, issue), complete: true }
  }
  return { list: own(all, issue), complete: false } // more than MAX_COMMENT_PAGES full pages: we did not read all of it
}
const own = (all, issue) => all.filter((r) => r && r.user && String(r.user.login).toLowerCase() === String(issue.a).toLowerCase())

// Fetch the full text and the author's own comments and look for the repository in them. Where the choice came from is kept.
export async function findRepo(client, issue) {
  const full = await client.get(`/repos/x402-foundation/x402/issues/${issue.n}`)
  const fromBody = repoLinks(full && full.body)
  const candidate = pickRepo(fromBody, issue.a)
  if (candidate && candidate.split('/')[0].toLowerCase() === String(issue.a).toLowerCase()) return { repo: candidate, source: 'text of the proposal', links: fromBody, gist: false }
  const read = (issue.c ?? 0) > 0 ? await authorComments(client, issue) : { list: [], complete: true }
  const all = [...new Set([...fromBody, ...read.list.flatMap((r) => repoLinks(r.body))])]
  const chosen = pickRepo(all, issue.a)
  const source = !chosen ? null : fromBody.includes(chosen) ? 'text of the proposal' : "author's own comment"
  // Only when no repository was found: a linked gist explains why there is nothing to measure, and an incomplete read of the comments is not "no repository".
  const gist = !chosen && (hasGistLink(full && full.body) || read.list.some((r) => hasGistLink(r.body)))
  return { repo: chosen, source, links: all, gist, incomplete: !chosen && !read.complete }
}

// Reading the issue list from GitHub: all issues (not pull requests) of the x402 repository, oldest first, in pages of 100.
// Pages of old issues do not change, so with snapshots a refresh costs almost nothing (conditional requests answer 304 for free).
// A deleted account has no user object: GitHub shows it as "ghost", and so do we.
export const slimIssue = (i) => ({ n: i.number, t: i.title, s: i.state, a: (i.user && i.user.login) || 'ghost', d: String(i.created_at).slice(0, 10), c: i.comments ?? 0 })

export async function fetchAllIssues(client, { maxPages = 100 } = {}) {
  const out = []
  for (let page = 1; page <= maxPages; page++) {
    const items = await client.get(`/repos/x402-foundation/x402/issues?state=all&per_page=100&sort=created&direction=asc&page=${page}`)
    if (!Array.isArray(items)) throw new Error(`issue page ${page} could not be read`)
    if (items.length === 0 && page === 1) throw new Error('the first page of issues is empty: refusing to work from an empty list')
    if (items.length === 0) {
      if (out.length === 0) throw new Error(`${page - 1} pages and not one issue, only pull requests: does the token lack permission to read issues?`)
      return out
    }
    out.push(...items.filter((i) => !i.pull_request).map(slimIssue))
  }
  throw new Error(`more than ${maxPages} pages of issues, refusing to work from a partial list`)
}
