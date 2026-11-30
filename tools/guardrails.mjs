// Guardrails: rules that make the build fail when the structure drifts. No dependencies; every rule has planted-fault tests in test/guardrails.test.mjs.
// Usage: node tools/guardrails.mjs      (exit 1 and a list of violations when a rule is broken)
//
// 1. Layers: modules marked pure may not touch the file system, the network, the clock, randomness or the process.
// 2. Direction: src never imports from bin, tools or test.
// 3. Budget: a file, a function and a line may not be longer than the configured limits.
// 4. Unused exports: every export of src must be used by some other file.
// 5. No TODO or FIXME without an issue reference. 6. No dependencies in package.json.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const blank = (s) => s.replace(/[^\n]/g, ' ')

// Replace comments, strings, template text and regex literals by spaces (newlines kept), so braces and keywords can be counted reliably.
// A small state machine: 'code' or 'template'. Inside a template, ${ opens code again; a counter per ${ tells which } closes it.
export function stripNoise(src) {
  let out = ''
  let i = 0
  let prev = '' // last significant character of code, to tell a regex from a division
  const modes = ['code']
  const braces = []
  while (i < src.length) {
    const c = src[i]
    const n = src[i + 1]
    if (modes[modes.length - 1] === 'template') {
      if (c === '\\') { out += blank(src.slice(i, i + 2)); i += 2; continue }
      if (c === '`') { out += ' '; i++; modes.pop(); prev = '`'; continue }
      if (c === '$' && n === '{') { out += '${'; i += 2; modes.push('code'); braces.push(0); continue }
      out += c === '\n' ? '\n' : ' '; i++; continue
    }
    if (c === '/' && n === '/') { const e = src.indexOf('\n', i); const end = e < 0 ? src.length : e; out += blank(src.slice(i, end)); i = end; continue }
    if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2; out += blank(src.slice(i, end)); i = end; continue }
    if (c === '"' || c === "'") {
      let j = i + 1
      while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1
      out += blank(src.slice(i, j + 1)); i = j + 1; prev = c; continue
    }
    if (c === '`') { out += ' '; i++; modes.push('template'); continue }
    if (c === '{') { if (braces.length) braces[braces.length - 1]++; out += c; i++; prev = c; continue }
    if (c === '}') {
      if (braces.length && braces[braces.length - 1] === 0) { braces.pop(); modes.pop(); out += '}'; i++; continue }
      if (braces.length) braces[braces.length - 1]--
      out += c; i++; prev = c; continue
    }
    if (c === '/' && (prev === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev))) {
      let j = i + 1
      let inClass = false
      while (j < src.length && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue }
        if (src[j] === '[') inClass = true
        else if (src[j] === ']') inClass = false
        else if (src[j] === '/' && !inClass) break
        j++
      }
      out += blank(src.slice(i, j + 1)); i = j + 1; prev = ')'; continue
    }
    out += c
    if (!/\s/.test(c)) prev = c
    i++
  }
  return out
}

// Lengths (in lines) of function bodies: "function ... {" and "=> {".
export function functionLengths(src) {
  const code = stripNoise(src)
  const lineAt = (pos) => code.slice(0, pos).split('\n').length
  const starts = []
  for (const m of code.matchAll(/\bfunction\b[^{;]*?\)\s*\{/g)) starts.push({ name: (m[0].match(/function\s*\*?\s*([A-Za-z0-9_$]*)/) || [])[1] || '(anonymous)', brace: m.index + m[0].length - 1 })
  for (const m of code.matchAll(/=>\s*\{/g)) starts.push({ name: '(arrow)', brace: m.index + m[0].length - 1 })
  return starts.map((s) => {
    let depth = 0
    let j = s.brace
    for (; j < code.length; j++) { if (code[j] === '{') depth++; else if (code[j] === '}') { depth--; if (depth === 0) break } }
    return { name: s.name, line: lineAt(s.brace), lines: lineAt(j) - lineAt(s.brace) + 1 }
  })
}

export function checkBudget(files, { maxFileLines, maxFunctionLines, maxLineLength }) {
  const v = []
  for (const [file, src] of Object.entries(files)) {
    const lines = src.split('\n')
    if (lines.length > maxFileLines) v.push(`${file}: ${lines.length} lines, the budget is ${maxFileLines}`)
    lines.forEach((l, i) => { if (l.length > maxLineLength) v.push(`${file}:${i + 1}: line of ${l.length} characters, the budget is ${maxLineLength}`) })
    for (const f of functionLengths(src)) if (f.lines > maxFunctionLines) v.push(`${file}:${f.line}: function ${f.name} is ${f.lines} lines, the budget is ${maxFunctionLines}`)
  }
  return v
}

// Imports are read from the raw source (the module names are inside quotes), after dropping comments.
const dropComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const moduleNames = (src) => [...dropComments(src).matchAll(/(?:import|export)\s[^;]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g)].map((m) => m[1] || m[2] || m[3])

// Every file in src is either declared pure or declared I/O, so a new file cannot slip past the purity rule by being listed nowhere.
export function checkClassified(files, { pure, io, srcDir = 'src/' }) {
  const v = []
  for (const file of Object.keys(files).filter((f) => f.startsWith(srcDir))) {
    const n = (pure.includes(file) ? 1 : 0) + (io.includes(file) ? 1 : 0)
    if (n === 0) v.push(`${file}: not listed as pure or as io in guardrails.config.json`)
    if (n === 2) v.push(`${file}: listed as both pure and io`)
  }
  return v
}

export function checkLayers(files, { pure, forbiddenImports, forbiddenCalls, srcDir = 'src/' }) {
  const v = []
  for (const [file, src] of Object.entries(files)) {
    if (pure.includes(file)) {
      const code = stripNoise(src)
      for (const imp of moduleNames(src)) if (forbiddenImports.includes(imp)) v.push(`${file}: pure module imports ${imp}`)
      for (const call of forbiddenCalls) if (code.includes(call)) v.push(`${file}: pure module uses ${call}`)
    }
    if (file.startsWith(srcDir)) for (const imp of moduleNames(src)) if (/^\.\.\/(bin|tools|test)\//.test(imp)) v.push(`${file}: src imports from ${imp}`)
  }
  return v
}

const exportedNames = (src) => {
  const names = []
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z0-9_$]+)/g)) names.push(m[1])
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) names.push(...m[1].split(',').map((s) => s.trim().split(/\s+as\s+/).pop()).filter(Boolean))
  return names
}

export function checkUnusedExports(files, { srcDir = 'src/' } = {}) {
  const v = []
  for (const [file, src] of Object.entries(files)) {
    if (!file.startsWith(srcDir)) continue
    for (const name of exportedNames(src)) {
      const re = new RegExp(`\\b${name.replace(/\$/g, '\\$')}\\b`)
      if (!Object.entries(files).some(([other, s]) => other !== file && re.test(s))) v.push(`${file}: export ${name} is not used by any other file`)
    }
  }
  return v
}

// The guardrail code and its tests must contain the word TODO to describe and test the rule, so they are exempt.
const TODO_EXEMPT = new Set(['tools/guardrails.mjs', 'test/guardrails.test.mjs'])
export function checkTodos(files) {
  const v = []
  const marker = /\b(TODO|FIXME|XXX)\b(?!\(#\d+\))/
  for (const [file, src] of Object.entries(files).filter(([f]) => !TODO_EXEMPT.has(f))) {
    src.split('\n').forEach((l, i) => { if (marker.test(l)) v.push(`${file}:${i + 1}: TODO without an issue reference like TODO(#12)`) })
  }
  return v
}

export function checkNoDependencies(pkg) {
  const v = []
  for (const k of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) if (pkg[k] && Object.keys(pkg[k]).length) v.push(`package.json: ${k} must be empty, this project has no dependencies`)
  for (const k of ['preinstall', 'install', 'postinstall', 'prepare']) if (pkg.scripts && pkg.scripts[k]) v.push(`package.json: script ${k} runs code at install time`)
  return v
}

export function readTree(root, dirs, exts = /\.(mjs|js)$/) {
  const files = {}
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`
      if (e.isDirectory()) { if (!['node_modules', 'snapshots', 'golden'].includes(e.name)) walk(rel) } else if (exts.test(e.name)) files[rel] = fs.readFileSync(path.join(root, rel), 'utf8')
    }
  }
  for (const d of dirs) walk(d)
  return files
}

export function runGuardrails(root) {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'guardrails.config.json'), 'utf8'))
  const code = readTree(root, ['src', 'bin', 'tools'])
  const all = readTree(root, ['src', 'bin', 'tools', 'test'])
  const tests = Object.fromEntries(Object.entries(all).filter(([f]) => f.startsWith('test/')))
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  return [
    ...checkClassified(all, config.layers), ...checkLayers(all, config.layers),
    ...checkBudget(code, config.budget), ...checkBudget(tests, config.testBudget),
    ...checkUnusedExports(all), ...checkTodos(all), ...checkNoDependencies(pkg),
  ]
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const v = runGuardrails(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))
  if (v.length) { console.log(v.join('\n')); console.log(`\n${v.length} guardrail violation(s)`); process.exit(1) }
  console.log('guardrails: all rules hold')
}
