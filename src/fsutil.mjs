// The two file guarantees this project needs. I/O module: not listed as pure on purpose.
//  - writeAtomic: write to a temporary file next to the target and rename it, so a crash or a full disk never leaves a half-written file.
//  - readJsonOr: read a JSON file, and give a fallback instead of throwing when it is missing or cut off.
import fs from 'node:fs'
import path from 'node:path'

export function writeAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  try {
    fs.writeFileSync(tmp, content)
    fs.renameSync(tmp, file)
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }) } catch { /* nothing to clean */ }
    throw e
  }
}

// A byte order mark in front of the JSON (some Windows editors add one) is not an error. Code point 0xFEFF, written as a number so it stays visible.
const stripBom = (s) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s)

export function readJsonOr(file, fallback = null) {
  try { return JSON.parse(stripBom(fs.readFileSync(file, 'utf8'))) } catch { return fallback }
}
