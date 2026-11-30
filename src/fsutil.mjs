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

export function readJsonOr(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
}
