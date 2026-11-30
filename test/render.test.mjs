import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMatrix } from '../src/build.mjs'
import { toMarkdown, toHtml } from '../src/render.mjs'
import { applyCorrections } from '../src/measure.mjs'
import { measureRepo } from '../src/detect.mjs'
import { meta } from './helpers.mjs'

const NOW = Date.parse('2026-11-30T00:00:00Z')
const measured = (paths, over = {}) => ({ repo: 'a/b', found: true, treeReadable: true, truncated: false, fork: false, ...measureRepo(paths, meta(), NOW), ...over })
const proposal = { n: 1, t: 'A format', a: 'alice', c: 10, s: 'open', d: '2026-11-01', repo: 'alice/b', repoLinked: 'alice/b', repoOwnership: 'same account', repoSource: 'x' }
const matrixWith = (m, readings = []) => buildMatrix({ proposals: [proposal], extra: [], measurements: { 'issue-1': m }, readings, measuredOn: '2026-11-30' })

test('a link with parentheses cannot break out of the Markdown link', () => {
  const m = matrixWith(measured(['SPEC.md']), [{ format: 'issue-1', reader: 'bob', ours: false, date: '2026-11', what: 'x', link: 'https://x.test/a(b)c' }])
  const md = toMarkdown(m)
  assert.ok(md.includes('https://x.test/a%28b%29c'))
  assert.equal(md.includes('a(b)c'), false)
})

test('Markdown says when GitHub cut off the file list of a repository', () => {
  assert.ok(toMarkdown(matrixWith(measured(['SPEC.md'], { truncated: true }))).includes('(file list truncated by GitHub)'))
  assert.equal(toMarkdown(matrixWith(measured(['SPEC.md']))).includes('truncated'), false)
})

test('planted fault: a correction on a fork row is refused, because its cells would stay unknown and the correction invisible', () => {
  const fork = measured(['README.md'], { fork: true })
  assert.throws(() => applyCorrections(fork, ['README.md'], [{ id: 'x', column: 'spec', evidencePath: 'README.md', reason: 'long enough reason' }]), /fork/)
})

test('the page and the table show the same cell values for the same row', () => {
  const m = matrixWith(measured(['SPEC.md', 'vectors/a.json']))
  const html = toHtml(m)
  const md = toMarkdown(m)
  for (const word of ['found', 'not found']) { assert.ok(html.includes(`>${word}<`)); assert.ok(md.includes(word)) }
})
