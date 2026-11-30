// Rendering the matrix as a Markdown table and as a static HTML page. Pure. All text that came from outside (titles, authors, links)
// is escaped, and only https links are rendered as links. Nothing is coloured as good or bad: a "no match" is not a verdict.

import { withoutInvisible } from './text.mjs'

const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+$/.test(u) ? u : null)
const mdUrl = (u) => u.replace(/\(/g, '%28').replace(/\)/g, '%29')
const md = (s) => withoutInvisible(s).replace(/[\\`*_{}\[\]<>|#~]/g, (c) => '\\' + c).replace(/\s+/g, ' ').trim()
const esc = (s) => withoutInvisible(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const CORE_COLUMNS = ['spec', 'vectors', 'verifier', 'tests']

export const LEGEND = 'found = a file-name rule matched (see METHOD.md). no match = the rule did not match; the thing may still exist under another name. '
  + 'unknown = no repository could be attributed to the author, the linked item is a gist (gists are not measured), the repository could not be reached without login, or its file list could not be read or was truncated. '
  + 'ours = a format of the maker of this table.'
// The numbers in the caveat are checked against the benchmark by a test (test/docs.test.mjs).
export const CAVEAT = 'Read a "no match" with care: on the repositories we did not tune the rules on (labelled by the maker), the rule found 3 of the 6 spec files that exist. See METHOD.md.'

export function disclosure(matrix) {
  const ours = matrix.rows.filter((r) => r.ours).length
  const byHand = matrix.rows.filter((r) => !/^issue-\d+$/.test(r.id)).length
  return `Made by holistis, who has ${ours} formats in this table (marked ours) and reads specifications independently, which may become paid work. `
    + `${byHand} rows were chosen by hand, each with a stated reason (data/extra-formats.json); the others come from a fixed rule on the x402 issues. We are one reader, not a neutral party.`
}

export function headline(matrix) {
  const s = matrix.summary, sel = matrix.selection
  return `Rows: ${s.rows}. ${sel.matched} issues matched the selection rule, ${sel.shown} are shown, ${sel.removedOnRequest} removed on request. Repository readable: ${s.readable}. `
    + `Rows with a reading by someone other than the format's author: ${s.withIndependentReading} (of these, ${s.withIndependentReadingNotByUs} have a reading by someone other than the maker of this table).`
}

function repoText(r, link) {
  if (r.repo) return { text: r.repo, href: link ? `https://github.com/${r.repo}` : null, note: r.measurement && r.measurement.truncated ? ' (file list truncated by GitHub)' : '' }
  if (r.linkedGist) return { text: '(linked: a gist, not measured)', href: null, note: '' }
  if (r.repoLinked) return { text: `(linked: ${r.repoLinked}, ${r.repoOwnership || 'not attributed'})`, href: null, note: '' }
  return { text: 'none linked', href: null, note: '' }
}

const readerName = (x) => (x.ours ? `${x.reader} (maker of this table)` : x.reader)
const cellLabel = (c) => (c.byMaker ? `${c.value} (file by maker)` : c.value)

function mdRow(r) {
  const link = safeUrl(r.sourceUrl)
  const name = link ? `[${md(r.name)}](${mdUrl(link)})` : md(r.name)
  const readers = r.readings.filter((x) => x.independent).map((x) => `${md(readerName(x))}${safeUrl(x.link) ? ` ([source](${mdUrl(x.link)}))` : ''}`).join('; ') || 'none known'
  const repo = repoText(r, false)
  const cells = CORE_COLUMNS.map((k) => cellLabel(r.cells[k])).join(' | ')
  return `| ${name}${r.ours ? ' (ours)' : ''} | ${md(r.author)} | ${md(repo.text)}${repo.note} | ${cells} | ${readers} |`
}

export function toMarkdown(matrix) {
  return [
    '# x402 receipt format matrix', '',
    `Measured on ${matrix.measuredOn}. Version ${matrix.version}. Every cell is a file-name rule on a public repository, or a dated hand correction that says so; read METHOD.md for what each column does and does not say.`, '',
    disclosure(matrix), '', CAVEAT, '', headline(matrix), '',
    '| Format | Author | Repo | Spec | Vectors | Verifier | Tests | Readings by others, known to us |',
    '|---|---|---|---|---|---|---|---|',
    ...matrix.rows.map(mdRow), '', LEGEND, '',
  ].join('\n')
}

const STYLE = `
:root{--bg:#fff;--fg:#1a1a1a;--mut:#555;--line:#d6d6d6;--link:#0b4fb3}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#121212;--fg:#ececec;--mut:#b0b0b0;--line:#3a3a3a;--link:#8ab4ff}}
body{margin:0;padding:1rem 1.25rem;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}
main{max-width:1200px;margin:0 auto}a{color:var(--link)}
.table{overflow-x:auto}table{border-collapse:collapse;width:100%;min-width:860px}
th,td{border-bottom:1px solid var(--line);padding:.4rem .5rem;text-align:left;vertical-align:top}
thead th{position:sticky;top:0;background:var(--bg)}
td.unknown,.ours,footer,.mut{color:var(--mut)}
`

function cellHtml(c) {
  const hint = (c.evidence && c.evidence.length ? 'e.g. ' + c.evidence.join(', ') : c.reason || '')
    + (c.correction ? ' (corrected by hand: ' + c.correction + ')' : '') + (c.truncated ? ' (file list was truncated by GitHub)' : '')
  return `<td class="${esc(c.value.replace(' ', '-'))}" title="${esc(hint)}">${esc(cellLabel(c))}</td>`
}

function rowHtml(r) {
  const link = safeUrl(r.sourceUrl)
  const repo = repoText(r, true)
  const repoCell = repo.href ? `<a href="${esc(repo.href)}">${esc(repo.text)}</a>${esc(repo.note)}` : esc(repo.text)
  const readers = r.readings.filter((x) => x.independent).map((x) => (safeUrl(x.link) ? `<a href="${esc(x.link)}">${esc(readerName(x))}</a>` : esc(readerName(x)))).join('; ') || 'none known'
  const head = link ? `<a href="${esc(link)}">${esc(r.name)}</a>` : esc(r.name)
  return `<tr><th scope="row">${head}${r.ours ? ' <span class="ours">(ours)</span>' : ''}</th><td>${esc(r.author)}</td><td>${repoCell}</td>`
    + `${CORE_COLUMNS.map((k) => cellHtml(r.cells[k])).join('')}<td>${readers}</td></tr>`
}

const ISSUES_URL = 'https://github.com/holistis/x402-receipt-matrix/issues'

export function toHtml(matrix, { title = 'x402 receipt format matrix', citeAs = 'Cite as: github.com/holistis/x402-receipt-matrix', corrections = ISSUES_URL } = {}) {
  const issuesLink = safeUrl(corrections) || ISSUES_URL // an option is outside text too: only https
  const heads = ['Format', 'Author', 'Repo', 'Spec', 'Vectors', 'Verifier', 'Tests', 'Readings by others, known to us'].map((h) => `<th scope="col">${h}</th>`).join('')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>${STYLE}</style></head><body><main>
<h1>${esc(title)}</h1>
<p class="mut">Measured on ${esc(matrix.measuredOn)}. Version ${esc(matrix.version)}.
Each cell is a file-name rule on a public GitHub repository, or a dated hand correction that says so. The rules are in <a href="../METHOD.md">METHOD.md</a>.
Hover a cell for example evidence. Nothing here ranks or judges an author.</p>
<p>${esc(disclosure(matrix))}</p>
<p>${esc(CAVEAT)}</p>
<p>${esc(headline(matrix))}</p>
<div class="table"><table>
<thead><tr>${heads}</tr></thead>
<tbody>
${matrix.rows.map(rowHtml).join('\n')}
</tbody></table></div>
<p class="mut">${esc(LEGEND)} A wrong cell, or a row you would rather not be in? Open an issue: <a href="${esc(issuesLink)}">${esc(issuesLink)}</a>. We correct or remove in public, with the date.</p>
<footer><p>${esc(citeAs)}</p></footer>
</main></body></html>
`
}
