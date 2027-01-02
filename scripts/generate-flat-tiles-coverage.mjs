import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  ssr: { noExternal: ['lodash', 'papaparse'] },
  resolve: { alias: { '@': resolve('src') } },
  plugins: [
    {
      name: 'flat-coverage-ssr-stubs',
      enforce: 'pre',
      resolveId(source) {
        if (source === 'lodash') return '\0flat-coverage-lodash'
        if (source === 'papaparse') return '\0flat-coverage-papaparse'
        return null
      },
      load(id) {
        if (id === '\0flat-coverage-lodash') {
          return 'export const clone = (value) => structuredClone(value)'
        }
        if (id === '\0flat-coverage-papaparse') {
          return 'export const parse = () => ({ data: [] })'
        }
        return null
      },
    },
  ],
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
