import { buildPickerGroups } from '../src/data/buildPickerFamilies'
import { stockPiece, buildDock } from './build-tools'
import { FIXTURE_URL, expect, test, waitForAppReady } from './fixtures'
import { openSettingsTab } from './settings'

for (const theme of ['Light', 'Dark'] as const) {
  test(`all build dock labels fit two lines at 360px (${theme})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)

    const settings = await openSettingsTab(page, 'General')
    await settings.getByRole('combobox', { name: 'Theme' }).click()
    await page.getByRole('option', { name: theme, exact: true }).click()
    await settings.getByRole('button', { name: 'Close settings' }).click()

    const dock = buildDock(page)
    for (const group of buildPickerGroups) {
      const id = group.ids[0]
      if (!id) continue
      await stockPiece(page, id)
      const labels = await dock
        .locator('.stock-row .stock:not(.family)')
        .evaluateAll((buttons) =>
          buttons.flatMap((button) => {
            const label = Array.from(button.children).find(
              (child) =>
                child instanceof HTMLElement &&
                child.tagName === 'SPAN' &&
                child.textContent?.trim(),
            )
            if (!(label instanceof HTMLElement)) return []
            const style = getComputedStyle(label)
            const canvas = document.createElement('canvas')
            const context = canvas.getContext('2d')
            if (!context) return []
            context.font = style.font
            const width = label.clientWidth
            const words = (label.textContent ?? '').trim().split(/\s+/)
            let lines = 1
            let line = ''
            for (const word of words) {
              const next = line ? `${line} ${word}` : word
              if (context.measureText(next).width > width) {
                lines += 1
                line = word
              } else line = next
            }
            return [
              {
                text: label.textContent?.trim(),
                lines,
                widestWord: Math.max(
                  ...words.map((word) => context.measureText(word).width),
                ),
                width,
              },
            ]
          }),
        )
      expect(
        labels.filter(
          ({ lines, widestWord, width }) => lines > 2 || widestWord > width,
        ),
      ).toEqual([])
    }
    expect(
      await dock.evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(360)
  })
}
