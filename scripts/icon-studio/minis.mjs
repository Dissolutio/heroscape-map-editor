// npm run minis:build [-- --piece <id>]
// Makes the mini models that turn on the Active Piece, from the app's own
// models as the icon studio loads them. See docs/icon-studio.md.
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { withStudio } from './openStudio.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const outputDir = join(root, 'public/piece-minis')

const { values: only } = parseArgs({ options: { piece: { type: 'string' } } })

await withStudio(root, async (page, server, { families }) => {
  const all = families.flatMap(({ ids }) => ids)
  const wanted = only.piece ? all.filter((id) => id === only.piece) : all
  if (!wanted.length) {
    throw new Error(`Nothing to build. Pieces: ${all.join(' ')}`)
  }
  const { bakeMini } = await server.ssrLoadModule(
    '/src/icon-studio/miniBake.ts',
  )
  const { MAX_MINI_BYTES } = await server.ssrLoadModule(
    '/src/data/pieceMini.ts',
  )
  const { fromRows } = await server.ssrLoadModule(
    '/src/icon-studio/miniMesh.ts',
  )

  await mkdir(outputDir, { recursive: true })
  for (const id of wanted) {
    const rows = await page.evaluate(
      (piece) => window.__ICON_STUDIO__.mini(piece),
      id,
    )
    const file = bakeMini(fromRows(rows))
    if (file.length > MAX_MINI_BYTES) {
      throw new Error(`The mini of ${id} is too large: ${file.length} bytes`)
    }
    await writeFile(join(outputDir, `${id}.bin`), file)
    console.log(`${id}: ${(file.length / 1024).toFixed(1)} KB`)
  }

  for (const file of await readdir(outputDir)) {
    if (!all.some((id) => file === `${id}.bin`)) {
      await rm(join(outputDir, file))
      console.log(`Removed left-over ${file}`)
    }
  }
  const sizes = await Promise.all(
    (await readdir(outputDir)).map(
      async (file) => (await stat(join(outputDir, file))).size,
    ),
  )
  const total = sizes.reduce((sum, size) => sum + size, 0)
  console.log(
    `${sizes.length} minis, ${(total / 1024).toFixed(0)} KB in all, ` +
      `largest ${(Math.max(...sizes) / 1024).toFixed(1)} KB`,
  )
})
