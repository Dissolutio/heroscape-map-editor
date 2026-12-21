import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const fontsDirectory = resolve(process.cwd(), 'public/fonts')
const assets = readFileSync(resolve(process.cwd(), 'ASSETS.md'), 'utf8')
const fontFiles = readdirSync(fontsDirectory).filter(
  (file) => !file.endsWith('.txt'),
)
const fontCredits = assets.split('## Fonts\n')[1]?.split('\n## ')[0] ?? ''
const listedFontFamilies = fontCredits
  .split(/\n(?=- )/)
  .filter((entry) => entry.startsWith('- `public/fonts/'))

describe('font credits', () => {
  it('credits every font file in ASSETS.md', () => {
    const uncreditedFiles = fontFiles.filter((file) => {
      const familyPrefix = file.split(/[-_]/, 1)[0]
      return (
        !assets.includes(file) &&
        ![
          `public/fonts/${familyPrefix}*`,
          `public/fonts/${familyPrefix}-*`,
          `public/fonts/${familyPrefix}_*`,
        ].some((familyReference) => assets.includes(familyReference))
      )
    })

    expect(uncreditedFiles).toEqual([])
  })

  it('has a license file for every listed font family', () => {
    const familiesWithoutLicenses = listedFontFamilies.filter((entry) => {
      const licensePath = entry.match(/`(public\/fonts\/[^`]+\.txt)`/)?.[1]
      return !licensePath || !existsSync(resolve(process.cwd(), licensePath))
    })

    expect(familiesWithoutLicenses).toEqual([])
  })
})
