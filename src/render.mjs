// Rendering the matrix as a Markdown table and as a static HTML page. Pure. All text that came from outside (titles, authors, links)
// is escaped, and only https links are rendered as links.

const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+$/.test(u) ? u : null)
const mdUrl = (u) => u.replace(/\(/g, '%28').replace(/\)/g, '%29')
const md = (s) => String(s ?? '').replace(/[\\`*_{}\[\]<>|#~]/g, (c) => '\\' + c).replace(/\s+/g, ' ').trim()
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const CORE_COLUMNS = ['spec', 'vectors', 'verifier', 'tests']
const LEGEND = 'found = a file-name rule matched (see METHOD.md). not found = the rule did not match; the thing may still exist under another name. '
  + 'unknown = no repository could be attributed to the author, or its file tree could not be read.'

function mdRow(r) {
  const link = safeUrl(r.sourceUrl)
  const name = link ? `[${md(r.name)}](${mdUrl(link)})` : md(r.name)
  const readers = r.readings.filter((x) => x.independent).map((x) => `${md(x.reader)}${safeUrl(x.link) ? ` ([source](${mdUrl(x.link)}))` : ''}`).join('; ') || 'none known'
  const repo = r.repo ? md(r.repo) + (r.measurement && r.measurement.truncated ? ' (file list truncated by GitHub)' : '') : r.repoLinked ? `(linked: ${md(r.repoLinked)}, ${md(r.repoOwnership || 'not attributed')})` : 'not found'
  const cells = CORE_COLUMNS.map((k) => r.cells[k].value).join(' | ')
  return `| ${name}${r.ours ? ' (ours)' : ''} | ${md(r.author)} | ${r.comments ?? ''} | ${repo} | ${cells} | ${readers} |`
}

export function toMarkdown(matrix) {
  const s = matrix.summary
  return [
    '# x402 receipt format matrix', '',
    `Measured on ${matrix.measuredOn}. Version ${matrix.version}. Every cell is a measurement with a source; read METHOD.md for what each column does and does not say.`, '',
    `Rows: ${s.rows}. Readable repository: ${s.readable}. Test vectors found: ${s.vectors}. Verifier found: ${s.verifier}. With an independent reading known to us: ${s.withIndependentReading}.`, '',
    '| Format | Author | Comments | Repo | Spec | Vectors | Verifier | Tests | Independent readings known to us |',
    '|---|---|---|---|---|---|---|---|---|',
    ...matrix.rows.map(mdRow), '', LEGEND, '',
  ].join('\n')
}

const STYLE = `
:root{--bg:#fff;--fg:#1a1a1a;--mut:#555;--line:#d6d6d6;--found:#0b6b2e;--notfound:#8a2a1a;--unknown:#6b6b6b;--link:#0b4fb3}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){
--bg:#121212;--fg:#ececec;--mut:#b0b0b0;--line:#3a3a3a;--found:#5fd38a;--notfound:#ff9a86;--unknown:#a8a8a8;--link:#8ab4ff}}
body{margin:0;padding:1rem 1.25rem;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}
main{max-width:1200px;margin:0 auto}a{color:var(--link)}
.table{overflow-x:auto}table{border-collapse:collapse;width:100%;min-width:900px}
th,td{border-bottom:1px solid var(--line);padding:.4rem .5rem;text-align:left;vertical-align:top}
thead th{position:sticky;top:0;background:var(--bg)}
td.found{color:var(--found);font-weight:600}td.not-found{color:var(--notfound)}td.unknown{color:var(--unknown)}
.ours,footer,.mut{color:var(--mut)}
`

function cellHtml(c) {
  const hint = (c.evidence && c.evidence.length ? 'e.g. ' + c.evidence.join(', ') : c.reason || '')
    + (c.correction ? ' (corrected by hand: ' + c.correction + ')' : '') + (c.truncated ? ' (file list was truncated by GitHub)' : '')
  return `<td class="${esc(c.value.replace(' ', '-'))}" title="${esc(hint)}">${esc(c.value)}</td>`
}

function rowHtml(r) {
  const link = safeUrl(r.sourceUrl)
  const repo = r.repo ? `<a href="https://github.com/${esc(r.repo)}">${esc(r.repo)}</a>`
    : r.repoLinked ? `linked: ${esc(r.repoLinked)} (${esc(r.repoOwnership || 'not attributed')})` : 'not found'
  const readers = r.readings.filter((x) => x.independent).map((x) => (safeUrl(x.link) ? `<a href="${esc(x.link)}">${esc(x.reader)}</a>` : esc(x.reader))).join('; ') || 'none known'
  const head = link ? `<a href="${esc(link)}">${esc(r.name)}</a>` : esc(r.name)
  return `<tr><th scope="row">${head}${r.ours ? ' <span class="ours">(ours)</span>' : ''}</th><td>${esc(r.author)}</td><td>${r.comments ?? ''}</td><td>${repo}</td>`
    + `${CORE_COLUMNS.map((k) => cellHtml(r.cells[k])).join('')}<td>${readers}</td></tr>`
}

export function toHtml(matrix, { title = 'x402 receipt format matrix', citeAs = 'Cite as: github.com/holistis/x402-receipt-matrix', corrections = 'https://github.com/holistis/x402-receipt-matrix/issues' } = {}) {
  const s = matrix.summary
  const heads = ['Format', 'Author', 'Comments', 'Repo', 'Spec', 'Vectors', 'Verifier', 'Tests', 'Independent readings known to us'].map((h) => `<th scope="col">${h}</th>`).join('')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>${STYLE}</style></head><body><main>
<h1>${esc(title)}</h1>
<p class="mut">Measured on ${esc(matrix.measuredOn)}. Version ${esc(matrix.version)}.
Each cell is a measurement of a public GitHub repository by a file-name rule described in <a href="METHOD.md">METHOD.md</a>.
Hover a cell for example evidence. Nothing here ranks or judges an author.</p>
<p>${s.rows} formats. ${s.readable} with a repository we could read, ${s.vectors} with test vectors found, ${s.verifier} with a verifier found, ${s.withIndependentReading} with an independent reading known to us.</p>
<div class="table"><table>
<thead><tr>${heads}</tr></thead>
<tbody>
${matrix.rows.map(rowHtml).join('\n')}
</tbody></table></div>
<p class="mut">${esc(LEGEND)} A wrong cell? Open an issue: <a href="${esc(corrections)}">${esc(corrections)}</a>. We correct in public, with the date.</p>
<footer><p>${esc(citeAs)}</p></footer>
</main></body></html>
`
}
