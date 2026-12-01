// A public statement as proof. An attribution ("this is where my code lives") or a removal request must point at a public GitHub issue, pull request
// or comment that the author of the row wrote, so nobody can attribute or remove a row on someone else's behalf. The client is the only way out.
const STATEMENT_URL = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(?:issues|pull)\/(\d+)(?:#issuecomment-(\d+))?$/

export async function verifyStatement(client, url, authorLogin, mentions = null) {
  const m = STATEMENT_URL.exec(String(url))
  if (!m) return { ok: false, reason: 'the link is not a GitHub issue, pull request or comment' }
  const [, owner, repo, number, commentId] = m
  const item = await client.get(commentId ? `/repos/${owner}/${repo}/issues/comments/${commentId}` : `/repos/${owner}/${repo}/issues/${number}`)
  if (!item || !item.user || !item.user.login) return { ok: false, reason: 'the statement could not be read (deleted or private)' }
  if (String(item.user.login).toLowerCase() !== String(authorLogin).toLowerCase()) return { ok: false, reason: `the statement was written by ${item.user.login}, not by ${authorLogin}` }
  if (mentions && !String(item.body || '').toLowerCase().includes(String(mentions).toLowerCase())) return { ok: false, reason: `the statement does not mention ${mentions}` }
  return { ok: true, reason: '' }
}
