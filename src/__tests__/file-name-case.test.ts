import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Paths that are one and the same on a Mac or Windows, where capitals don't
 * count. An import leaves out the extension, so that doesn't count either.
 */
function findClashes(paths: readonly string[]) {
  const byImport = new Map<string, string[]>()
  for (const path of paths) {
    const key = path.replace(/\.(tsx?|jsx?|mjs)$/, '').toLowerCase()
    byImport.set(key, [...(byImport.get(key) ?? []), path])
  }
  return [...byImport.values()].filter((same) => same.length > 1)
}

describe('file names', () => {
  it('sees names that differ only in capitals', () => {
    expect(findClashes(['a/Ring.tsx', 'a/ring.ts', 'b/ring.ts'])).toEqual([
      ['a/Ring.tsx', 'a/ring.ts'],
    ])
  })

  // The checks run on Linux, where such files are fine. The desktop app is
  // built on Mac and Windows too, and its release failed.
  it('differ by more than capitals', () => {
    for (const folder of ['src', 'public', 'e2e']) {
      const paths = readdirSync(resolve(process.cwd(), folder), {
        recursive: true,
        withFileTypes: true,
      })
        .filter((entry) => entry.isFile())
        .map((entry) => `${entry.parentPath}/${entry.name}`)
      expect(findClashes(paths)).toEqual([])
    }
  })
})
