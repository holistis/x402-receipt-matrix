// Pure functions: find the repository that belongs to a proposal in its text. No network.
// Rule: only a GitHub link to a repository (two path parts) or to content of a repository (tree, blob, releases, wiki) counts.
// Links to issues, pull requests, discussions, actions, user profiles, GitHub's own pages and the x402 organisations themselves do not.
import { withoutInvisible } from './text.mjs'

const IGNORED_OWNERS = new Set([
  'x402-foundation', 'coinbase', 'ethereum', 'ethereum-magicians', 'openzeppelin', 'circlefin', 'eips', 'ethereum-oasis',
  'github', 'actions', 'microsoft', 'google', 'w3c', 'ietf', 'cloudflare', 'vercel', 'anthropics', 'modelcontextprotocol',
  // GitHub's own top-level pages: github.com/topics/x402 is a topic page, not the repository topics/x402.
  'topics', 'sponsors', 'orgs', 'marketplace', 'features', 'settings', 'about', 'collections', 'trending', 'explore', 'apps', 'login',
  'pricing', 'enterprise', 'search', 'notifications', 'issues', 'pulls', 'codespaces', 'security', 'solutions', 'resources', 'events', 'users',
])
export const isIgnoredOwner = (owner) => IGNORED_OWNERS.has(String(owner).toLowerCase())
const ALLOWED_TAILS = new Set(['tree', 'blob', 'releases', 'wiki'])

export function repoLinks(text) {
  const out = []
  const seen = new Set()
  // The host must start here: "gist.github.com/alice/<id>" is a gist, not the repository alice/<id>. Both https://host/ and git@host: forms count.
  const re = /(?<![A-Za-z0-9.-])(?:www\.)?github\.com[/:]([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)((?:\/[^\s)>\]"'`]*)?)/gi
  for (const m of withoutInvisible(text).matchAll(re)) {
    const owner = m[1]
    const repo = m[2].replace(/[.,;:!?]+$/, '').replace(/\.git$/i, '')
    if (!repo || /^\.+$/.test(owner) || owner.includes('..') || repo.includes('..') || IGNORED_OWNERS.has(owner.toLowerCase())) continue
    const rest = (m[3] || '').split('/').filter(Boolean)
    if (rest.length && !ALLOWED_TAILS.has(rest[0])) continue
    const key = `${owner}/${repo}`.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(`${owner}/${repo}`)
  }
  return out
}

// A gist (a pasted file, not a repository) is not measured. Its id is never kept: a secret gist is only secret by its address.
export const hasGistLink = (text) => /(?<![A-Za-z0-9.-])gist\.(?:github|githubusercontent)\.com[/:](?:[A-Za-z0-9_-]+\/)?(?:[0-9a-f]{20,}|\d{5,})/i.test(withoutInvisible(text))

// Prefer a repository owned by the author of the proposal; otherwise the first link in the text.
export function pickRepo(links, author) {
  if (!links.length) return null
  const a = String(author || '').toLowerCase()
  return links.find((l) => l.split('/')[0].toLowerCase() === a) || links[0]
}
