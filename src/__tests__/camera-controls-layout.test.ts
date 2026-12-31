import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const stylesheet = readFileSync(
  new URL('../layout/index.css', import.meta.url),
  'utf8',
)
const selectedPieceReadout = readFileSync(
  new URL('../controls/SelectedPieceReadout.tsx', import.meta.url),
  'utf8',
)

describe('camera control responsive layout', () => {
  it('collapses the controls when the map container is under 1000px', () => {
    const narrowMapRules = stylesheet.match(
      /@container \(width < 1000px\) \{([\s\S]*?)\n\}/,
    )?.[1]
    const defaultMobileRules = stylesheet.match(
      /\.camera-controls-mobile\s*\{([^}]*)\}/,
    )?.[1]

    expect(stylesheet).toMatch(
      /\.editor-canvas\s*\{[^}]*container-type:\s*inline-size;/,
    )
    expect(narrowMapRules).toMatch(
      /\.camera-controls-desktop\s*\{\s*display:\s*none;\s*\}/,
    )
    expect(narrowMapRules).toMatch(
      /\.camera-controls-mobile\s*\{\s*display:\s*flex;\s*\}/,
    )
    expect(narrowMapRules).toMatch(
      /\.selected-piece-readout\s*\{\s*--camera-controls-clearance:\s*60px;\s*\}/,
    )
    expect(selectedPieceReadout).toContain(
      "right: 'var(--camera-controls-clearance, 0px)'",
    )
    expect(defaultMobileRules).toContain('display: none')
    expect(defaultMobileRules).toContain('right: 12px')
    expect(defaultMobileRules).toContain('bottom: 12px')
  })

  it('keeps short non-touch windows at the lower-right corner', () => {
    expect(stylesheet).toContain('@media (width > 600px) and (height <= 500px)')
    expect(stylesheet).toMatch(
      /@media \(width < 600px\), \(\(height <= 500px\) and \(pointer: coarse\)\) \{\s*\.camera-controls-mobile\s*\{[^}]*top: 12px;[\s\S]*?\.camera-dial-actions\s*\{[^}]*top: calc\(100% \+ 16px\)/,
    )
    expect(stylesheet).toMatch(
      /\.camera-dial-actions\s*\{[^}]*bottom:\s*calc\(100% \+ 8px\)/,
    )
  })
})
