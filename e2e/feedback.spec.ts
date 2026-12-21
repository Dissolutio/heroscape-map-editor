import { openDrawer } from './drawer'
import { expect, test } from './fixtures'

test('opens the anonymous feedback dialog and accepts an attachment', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await openDrawer(page)
  const feedbackButton = page.getByRole('button', { name: 'Feedback' })
  await expect(feedbackButton).toBeVisible()
  await feedbackButton.click()
  const dialog = page.getByRole('dialog', { name: 'Send feedback' })
  await expect(dialog).toBeVisible()
  await dialog
    .getByRole('textbox', { name: 'Your bug report or feature request' })
    .fill('The map export looks wrong.')
  await dialog.getByLabel('Attach files').setInputFiles({
    name: 'details.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('A small report attachment.'),
  })

  await expect(
    dialog.getByRole('button', { name: 'Remove details.txt' }),
  ).toBeVisible()
  await expect(
    dialog.getByText('Feedback is only sent from production environment'),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()
})
