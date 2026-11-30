// May a linked repository be attributed to the author of the proposal? Only if the owner is the same account, or an organisation
// of which the author is a PUBLIC member, or if the author (or a public comment) said so in data/attributions.json.
// Otherwise we do not measure the repository as "the proposal's own": a link to someone else's repository (for example a standards
// repository that is merely referred to) says nothing about the proposal itself.

export const CONFIRMED = 'confirmed in public'

export async function determineOwnership(client, repo, author) {
  const owner = repo.split('/')[0]
  if (owner.toLowerCase() === String(author).toLowerCase()) return { kind: 'same account' }
  const status = await client.status(`/orgs/${owner}/public_members/${author}`)
  if (status === 204) return { kind: 'organisation where the author is a public member' }
  return { kind: 'another account' }
}

export const isAttributed = (kind) => kind === 'same account' || kind === 'organisation where the author is a public member' || kind === CONFIRMED
