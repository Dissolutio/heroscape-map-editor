// Records a fingerprint (SHA-256) of every model file in public/.
//
// Models are cached by browsers for a year under their file name (see
// public/_headers), so a changed model must get a new file name. This script
// adds new names and drops deleted ones, but refuses to record a new
// fingerprint for an existing name.
//
// Usage: npm run models:fingerprints
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const PUBLIC_DIR = 'public'
export const FINGERPRINTS_FILE = 'src/__tests__/glb-fingerprints.json'

export const fingerprintModels = (root = process.cwd()) => {
  const dir = resolve(root, PUBLIC_DIR)
  return Object.fromEntries(
    readdirSync(dir)
      .filter((name) => name.toLowerCase().endsWith('.glb'))
      .sort()
      .map((name) => [
        name,
        createHash('sha256')
          .update(readFileSync(join(dir, name)))
          .digest('hex'),
      ]),
  )
}

const main = () => {
  const path = resolve(process.cwd(), FINGERPRINTS_FILE)
  const recorded = JSON.parse(readFileSync(path, 'utf8'))
  const current = fingerprintModels()
  const changed = Object.keys(current).filter(
    (name) => name in recorded && recorded[name] !== current[name],
  )
  if (changed.length > 0) {
    const list = changed.join('\n  ')
    console.error(
      `These models changed but kept their file name:\n  ${list}\n` +
        'Browsers cache models for a year by name, so give each one a new ' +
        'file name (for example add _v2), update the code that loads it, ' +
        'and run this script again.',
    )
    process.exit(1)
  }
  writeFileSync(path, `${JSON.stringify(current, null, 2)}\n`)
  console.log(`Recorded ${Object.keys(current).length} model fingerprints.`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
