import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true },
})

try {
  const { renderFlatTileCoverageMarkdown } = await server.ssrLoadModule(
    '/src/flat-tiles/converter.ts',
  )
  const markdown = renderFlatTileCoverageMarkdown()
  if (process.argv.includes('--write')) {
    writeFileSync(resolve('docs/flat-tiles-coverage.md'), markdown)
  } else {
    process.stdout.write(markdown)
  }
} finally {
  await server.close()
}
