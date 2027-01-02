// The icon studio's page in Playwright's Chromium, for the build commands.
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

/**
 * Runs `work(page, server, studio)` once every model in the studio has
 * loaded, then closes the browser and the server.
 */
export async function withStudio(root, work) {
  const server = await createServer({
    root,
    logLevel: 'error',
    // Its own port and cache: `npm run dev` may be running.
    server: { host: '127.0.0.1', port: 5199, strictPort: false },
    cacheDir: 'node_modules/.vite-icon-studio',
  })
  let browser
  try {
    await server.listen()
    // Software rendering, as in the e2e tests: the same on every run.
    browser = await chromium.launch({
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    })
    const page = await browser.newPage()
    page.on('pageerror', (error) => console.error(error.message))
    await page.goto(new URL('/icon-studio', server.resolvedUrls.local[0]).href)
    await page.waitForFunction(() => window.__ICON_STUDIO__, null, {
      timeout: 180_000,
    })
    const studio = await page.evaluate(() => ({
      families: window.__ICON_STUDIO__.families,
      land: window.__ICON_STUDIO__.land,
      categories: window.__ICON_STUDIO__.categories,
      problems: window.__ICON_STUDIO__.problems,
    }))
    await work(page, server, studio)
  } finally {
    await browser?.close()
    await server.close()
  }
}
