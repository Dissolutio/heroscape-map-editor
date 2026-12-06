import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import recordedJson from './glb-fingerprints.json'

// Browsers cache .glb files for a year by file name (public/_headers), so a
// model whose contents change must get a new file name. These fingerprints
// catch a model that was replaced under its old name.
const publicDir = resolve(process.cwd(), 'public')
const recorded: Record<string, string> = recordedJson

const fingerprint = (name: string) =>
  createHash('sha256')
    .update(readFileSync(join(publicDir, name)))
    .digest('hex')

const modelNames = readdirSync(publicDir)
  .filter((name) => name.toLowerCase().endsWith('.glb'))
  .sort()

describe('model file fingerprints', () => {
  it('no model changed while keeping its file name', () => {
    const changed = modelNames.filter(
      (name) => name in recorded && recorded[name] !== fingerprint(name),
    )
    // A changed model needs a new file name (for example add _v2); see
    // docs/adding-a-piece.md. Do not just record the new fingerprint.
    expect(changed).toEqual([])
  })

  it('every model in public/ has a fingerprint, and no extras', () => {
    // Fix with `npm run models:fingerprints` after adding or removing models.
    const recordedNames = Object.keys(recorded).sort()
    expect(recordedNames).toEqual(modelNames)
  })
})
