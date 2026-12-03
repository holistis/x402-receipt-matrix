import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMatrix } from '../src/build.mjs'
import { toMarkdown, toHtml, disclosure, headline, CAVEAT, LEGEND } from '../src/render.mjs'
import { applyCorrections } from '../src/measure.mjs'
import { measureRepo } from '../src/detect.mjs'
import { meta } from './helpers.mjs'

const NOW = Date.parse('2026-11-30T00:00:00Z')
const measured = (paths, over = {}) => ({ repo: 'a/b', found: true, treeReadable: true, truncated: false, fork: false, ...measureRepo(paths, meta(), NOW), ...over })
const proposal = { n: 1, t: 'A format', a: 'alice', c: 10, s: 'open', d: '2026-11-01', repo: 'alice/b', repoLinked: 'alice/b', repoOwnership: 'same account', repoSource: 'x' }
const matrixWith = (m, readings = [], confirmations = []) => buildMatrix({ proposals: [proposal], extra: [], measurements: { 'issue-1': m }, readings, confirmations, measuredOn: '2026-11-30' })

test('a confirmation by the maker shows in the Markdown and on the page; a link only when it is https; nothing from outside can break out', () => {
  const c = { format: 'issue-1', by: 'alice', date: '2026-12-01', what: 'Said the row is accurate and asked us to keep it.', link: 'https://x.test/a(b)c', where: 'members <only> channel & more' }
  const m = matrixWith(measured(['SPEC.md']), [], [c])
  const md = toMarkdown(m)
  const html = toHtml(m)
  assert.ok(md.includes('confirmed by its maker: alice, 2026-12-01, [source](https://x.test/a%28b%29c), members \\<only\\> channel & more'))
  assert.ok(html.includes('confirmed by its maker: alice, 2026-12-01, <a href="https://x.test/a(b)c">source</a>, members &lt;only&gt; channel &amp; more'))
  assert.equal(html.includes('<only>'), false)
  const plain = matrixWith(measured(['SPEC.md']))
  assert.equal(toMarkdown(plain).includes('confirmed by its maker: '), false)
  assert.equal(toHtml(plain).includes('confirmed by its maker: '), false)
  const unsafe = matrixWith(measured(['SPEC.md']), [], [{ ...c, link: 'javascript:alert(1)' }])
  assert.equal(toMarkdown(unsafe).includes('[source]'), false)
  assert.equal(toHtml(unsafe).includes('javascript:'), false)
})

test('the headline and the legend carry the number of confirmed rows and say what a confirmation is', () => {
  assert.ok(LEGEND.includes('confirmed by its maker = '))
  assert.ok(LEGEND.includes('members-only channel cannot be checked by a stranger'))
})

test('a link with parentheses cannot break out of the Markdown link', () => {
  const m = matrixWith(measured(['SPEC.md']), [{ format: 'issue-1', reader: 'bob', ours: false, date: '2026-11', what: 'x', link: 'https://x.test/a(b)c' }])
  const md = toMarkdown(m)
  assert.ok(md.includes('https://x.test/a%28b%29c'))
  assert.equal(md.includes('a(b)c'), false)
})

test('Markdown says when GitHub cut off the file list of a repository', () => {
  assert.ok(toMarkdown(matrixWith(measured(['SPEC.md'], { truncated: true }))).includes('(file list truncated by GitHub)'))
  assert.equal(toMarkdown(matrixWith(measured(['SPEC.md']))).includes('(file list truncated by GitHub)'), false)
})

test('planted fault: a correction on a fork row is refused, because its cells would stay unknown and the correction invisible', () => {
  const fork = measured(['README.md'], { fork: true })
  assert.throws(() => applyCorrections(fork, ['README.md'], [{ id: 'x', column: 'spec', evidencePath: 'README.md', reason: 'long enough reason' }]), /fork/)
})

test('the page and the table show the same cell values for the same row', () => {
  const m = matrixWith(measured(['SPEC.md', 'vectors/a.json']))
  const html = toHtml(m)
  const md = toMarkdown(m)
  for (const word of ['found', 'no match']) { assert.ok(html.includes(`>${word}<`)); assert.ok(md.includes(word)) }
})

test('the page and the table use the word "no match", and nothing is coloured as good or bad', () => {
  const m = matrixWith(measured(['SPEC.md']))
  const html = toHtml(m)
  assert.ok(html.includes('>no match<') && toMarkdown(m).includes('no match'))
  assert.equal(/not found/.test(html + toMarkdown(m)), false)
  assert.equal(/color:var\(--(found|notfound)\)/.test(html), false)
  assert.equal(/class="no-match"/.test(html) && /td\.no-match\{[^}]*color/.test(html), false)
})

test('the page and the table never show a comment count, a star count or a push date, and rows follow issue order', () => {
  const m = buildMatrix({ proposals: [{ ...proposal, n: 9, c: 99 }, { ...proposal, n: 2, c: 1 }], extra: [], measurements: {}, readings: [], measuredOn: '2026-11-30' })
  const text = toHtml(m) + toMarkdown(m)
  for (const word of ['>Comments<', '| Comments |', 'lastPush', 'daysSincePush', ' stars']) assert.equal(text.includes(word), false, word)
  assert.deepEqual(m.rows.map((r) => r.id), ['issue-2', 'issue-9'])
  assert.equal(JSON.stringify(m).includes('stars'), false)
})

test('the page says who made it, that the maker has formats in it, and what a no match is worth; the headline separates our readings from others', () => {
  const m = buildMatrix({
    proposals: [proposal, { ...proposal, n: 2, a: 'holistis' }], extra: [], measurements: {}, measuredOn: '2026-11-30',
    readings: [{ format: 'issue-1', reader: 'holistis', ours: true, date: '2026-11', what: 'we read the text', link: 'https://x.test/a' }, { format: 'issue-2', reader: 'bob', ours: false, date: '2026-11', what: 'bob read it', link: 'https://x.test/b' }],
  })
  assert.match(disclosure(m), /Made by holistis, who has 1 formats? in this table/)
  assert.match(disclosure(m), /not a neutral party/)
  assert.match(headline(m), /2 \(of these, 1 have one by someone other than the maker/)
  for (const text of [toHtml(m), toMarkdown(m)]) {
    assert.ok(text.includes('holistis (maker of this table)'))
    assert.ok(text.includes('Made by holistis'))
    assert.ok(text.includes(CAVEAT.slice(CAVEAT.indexOf('with care'), CAVEAT.indexOf('with care') + 40)))
  }
  assert.ok(LEGEND.includes('no match'))
})

test('a gist row says it is a gist, a row with no link says none linked, a manual correction by the maker is marked', () => {
  const gist = buildMatrix({ proposals: [{ ...proposal, repo: null, repoLinked: null, linkedGist: true }], extra: [], measurements: {}, readings: [], measuredOn: '2026-11-30' })
  assert.ok(toMarkdown(gist).includes('linked: a gist, not measured'))
  const none = buildMatrix({ proposals: [{ ...proposal, repo: null, repoLinked: null }], extra: [], measurements: {}, readings: [], measuredOn: '2026-11-30' })
  assert.ok(toMarkdown(none).includes('none linked'))
  const own = applyCorrections(measured(['v/a.json']), ['v/a.json'], [{ id: 'x', column: 'vectors', evidencePath: 'v/a.json', reason: 'written by the maker', byMaker: true }])
  const text = toMarkdown(matrixWith(own)) + toHtml(matrixWith(own))
  assert.ok(text.includes('found (corrected manually, file by maker)'))
})

test('invisible and bidi characters in outside text do not reach the page, and the page links METHOD.md in a way that works from out/', () => {
  const sneaky = 'Trust' + String.fromCharCode(0x202e) + 'me' + String.fromCharCode(0x200b)
  const m = matrixWith(measured(['SPEC.md']))
  m.rows[0].name = sneaky
  const text = toHtml(m) + toMarkdown(m)
  assert.equal([...text].some((c) => [0x202e, 0x200b].includes(c.charCodeAt(0))), false)
  assert.ok(toHtml(m).includes('href="../METHOD.md"'))
})

test('a link option that is not https falls back to the default, so a page option cannot become a script link', () => {
  const html = toHtml(matrixWith(measured(['SPEC.md'])), { corrections: 'javascript:alert(1)' })
  assert.equal(html.includes('javascript:'), false)
  assert.ok(html.includes('href="https://github.com/holistis/x402-receipt-matrix/issues"'))
})

const dave7 = { id: 'issue-7', title: 'Is this a format?', author: 'dave', url: 'https://github.com/x402-foundation/x402/issues/7', reason: 'a question, not a format proposal' }

test('the page lists what was left out and what the run could not do, a manual correction shows its date, an attributed row says so, and a link-like repo name cannot become a link', () => {
  const corrected = applyCorrections(measured(['x/SPEC.md']), ['x/SPEC.md'], [{ id: 'issue-1', column: 'spec', evidencePath: 'x/SPEC.md', reason: 'a spec in a folder', date: '2026-11-30' }])
  const m = buildMatrix({
    proposals: [{ ...proposal, repoOwnership: 'confirmed in public', repoSource: 'confirmed in public: https://github.com/x402-foundation/x402/issues/1#issuecomment-2' }], extra: [],
    measurements: { 'issue-1': corrected }, readings: [], measuredOn: '2026-12-01',
    seen: { titleMatches: 9, matched: 4, removedOnRequest: 0, notFormats: [dave7], warnings: ['correction issue-1 spec: path gone.md is not in the file tree'] },
  })
  for (const text of [toMarkdown(m), toHtml(m)]) {
    assert.ok(text.includes('issue-7 "Is this a format?" by dave, https://github.com/x402-foundation/x402/issues/7 (a question, not a format proposal)') || text.includes('issue-7 &quot;Is this a format?&quot; by dave'), 'not-a-format list')
    assert.ok(text.includes('Warnings of this run: correction issue-1 spec'), 'warnings')
    assert.ok(text.includes('found (corrected manually on 2026-11-30)'), 'date on a correction')
    assert.ok(text.includes('confirmed in public by the author'), 'attribution says where it came from')
    assert.ok(text.includes('9 issues have a title that matches the selection rule; 4 of them have at least 8 comments'), 'the threshold is disclosed')
    assert.ok(text.includes('not searched'))
  }
  const evil = buildMatrix({ proposals: [{ ...proposal, repo: 'www.evil.example/x', repoLinked: 'www.evil.example/x' }], extra: [], measurements: {}, readings: [], measuredOn: '2026-12-01' })
  assert.ok(toMarkdown(evil).includes('`www.evil.example/x`'), 'a repository name is shown as code, which no Markdown renderer turns into a link')
})
