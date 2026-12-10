import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Ratchet for the move off MUI (plan: Project doc
 * `claude/mui-exit-plan-2026-12-10.md`). New UI uses src/components/ui
 * (shadcn-style components on Base UI and Tailwind).
 *
 * The number of source files that import `@mui/` may only go down. When a PR
 * removes MUI from more files, lower MAX_FILES_IMPORTING_MUI to the new count.
 */
const MAX_FILES_IMPORTING_MUI = 53

const SRC = join(__dirname, '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx|js|jsx)$/.test(name) ? [path] : []
  })
}

describe('MUI imports ratchet', () => {
  const filesImportingMui = sourceFiles(SRC)
    .filter((path) => /from ['"]@mui\//.test(readFileSync(path, 'utf8')))
    .map((path) => relative(SRC, path))
    .sort()

  it('does not add MUI to more files', () => {
    expect(
      filesImportingMui.length,
      `Files importing @mui/:\n${filesImportingMui.join('\n')}`,
    ).toBeLessThanOrEqual(MAX_FILES_IMPORTING_MUI)
  })

  it('has its limit lowered when files move off MUI', () => {
    expect(
      MAX_FILES_IMPORTING_MUI,
      `Lower MAX_FILES_IMPORTING_MUI to ${filesImportingMui.length}`,
    ).toBe(filesImportingMui.length)
  })

  it('keeps the new UI components free of MUI', () => {
    expect(
      filesImportingMui.filter((path) => path.startsWith('components')),
    ).toEqual([])
  })
})
