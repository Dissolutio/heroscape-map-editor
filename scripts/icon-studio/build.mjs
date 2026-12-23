// npm run icons:build [-- --piece <id> | --family <name>]
// Opens the icon studio in Playwright's Chromium and saves its pictures.
// See docs/icon-studio.md.
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../../', import.meta.url))
const outputDir = join(root, 'public/piece-icons')
const manifestFile = join(root, 'src/data/pieceIconManifest.json')

const { values: only } = parseArgs({
  options: { piece: { type: 'string' }, family: { type: 'string' } },
})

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
  const { families, problems } = await page.evaluate(() => ({
    families: window.__ICON_STUDIO__.families,
    problems: window.__ICON_STUDIO__.problems,
  }))
  if (problems.length) {
    throw new Error(`Fix the saved settings first: ${problems.join('. ')}`)
  }

  const all = families.flatMap(({ ids }) => ids)
  const wanted = only.piece
    ? all.filter((id) => id === only.piece)
    : only.family
      ? (families.find(({ family }) => family === only.family)?.ids ?? [])
      : all
  if (!wanted.length) {
    const names = families.map(
      ({ family, ids }) => `${family}: ${ids.join(' ')}`,
    )
    throw new Error(
      `Nothing to build. Families and pieces:\n${names.join('\n')}`,
    )
  }

  await mkdir(outputDir, { recursive: true })
  const sizes = []
  for (const id of wanted) {
    const base64 = await page.evaluate(
      (piece) => window.__ICON_STUDIO__.build(piece),
      id,
    )
    const file = Buffer.from(base64, 'base64')
    if (file.toString('latin1', 8, 12) !== 'WEBP') {
      throw new Error(`The picture of ${id} is not a WebP file`)
    }
    await writeFile(join(outputDir, `${id}.webp`), file)
    sizes.push({ id, size: file.length })
  }

  // The manifest lists the files that are really there, in picker order.
  for (const file of await readdir(outputDir)) {
    if (!all.some((id) => file === `${id}.webp`)) {
      await rm(join(outputDir, file))
      console.log(`Removed left-over ${file}`)
    }
  }
  const files = new Set(await readdir(outputDir))
  const built = all.filter((id) => files.has(`${id}.webp`))
  const manifest = Object.fromEntries(built.map((id) => [id, `${id}.webp`]))
  await writeFile(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)

  const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`
  const total = sizes.reduce((sum, { size }) => sum + size, 0)
  const largest = sizes.reduce((a, b) => (b.size > a.size ? b : a))
  console.log(
    `Built ${sizes.length} pictures: ${kb(total)} in all, ` +
      `${kb(total / sizes.length)} on average, ` +
      `largest ${largest.id} at ${kb(largest.size)}`,
  )
} finally {
  await browser?.close()
  await server.close()
}
