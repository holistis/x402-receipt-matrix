// Pure functions: find the repository that belongs to a proposal in its text. No network.
// Rule: only a GitHub link to a repository (two path parts) or to content of a repository (tree, blob, releases, wiki) counts.
// Links to issues, pull requests, discussions, actions, user profiles and to the x402 organisations themselves do not.

const IGNORED_OWNERS = new Set([
  'x402-foundation', 'coinbase', 'ethereum', 'ethereum-magicians', 'openzeppelin', 'circlefin', 'eips', 'ethereum-oasis',
  'github', 'actions', 'microsoft', 'google', 'w3c', 'ietf', 'cloudflare', 'vercel', 'anthropics', 'modelcontextprotocol',
])
const ALLOWED_TAILS = new Set(['tree', 'blob', 'releases', 'wiki'])

export function repoLinks(text) {
  const out = []
  const seen = new Set()
  const re = /github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)((?:\/[^\s)>\]"'`]*)?)/g
  for (const m of String(text || '').matchAll(re)) {
    const owner = m[1]
    const repo = m[2].replace(/[.,;:!?]+$/, '').replace(/\.git$/i, '')
    if (!repo || IGNORED_OWNERS.has(owner.toLowerCase())) continue
    const rest = (m[3] || '').split('/').filter(Boolean)
    if (rest.length && !ALLOWED_TAILS.has(rest[0])) continue
    const key = `${owner}/${repo}`.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(`${owner}/${repo}`)
  }
  return out
}

// Prefer a repository owned by the author of the proposal; otherwise the first link in the text.
export function pickRepo(links, author) {
  if (!links.length) return null
  const a = String(author || '').toLowerCase()
  return links.find((l) => l.split('/')[0].toLowerCase() === a) || links[0]
}
