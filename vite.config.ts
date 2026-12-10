import { fileURLToPath, URL } from 'node:url'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react-swc'
import { defineConfig } from 'vite'
import { getBuildReleaseVersion } from './scripts/release-version.mjs'
import { shareLinkFormatPlugin } from './scripts/format/vitePlugin'

const host = process.env.TAURI_DEV_HOST

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // The one place the release version is computed (scripts/release-version.mjs):
  // the Sentry plugin's release and src/sentry.js both use it.
  const releaseVersion = getBuildReleaseVersion()
  // Check if we are running in a CI/CD environment or production mode (only netlify and github-action have sentry token)
  const isCI = !!process.env.SENTRY_AUTH_TOKEN
  const isProduction = mode === 'production'
  return {
    plugins: [
      react(),
      tailwindcss(),
      shareLinkFormatPlugin(),
      // Only include and activate Sentry if we are in production AND have a token/CI environment
      isProduction && isCI
        ? sentryVitePlugin({
            org: 'hexoscape',
            project: 'hexoscape',
            telemetry: true,
            authToken: process.env.SENTRY_AUTH_TOKEN,
            release: {
              name: `hexoscape@${releaseVersion}`,
            },
          })
        : null,
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    define: {
      'import.meta.env.VITE_RELEASE_VERSION': JSON.stringify(releaseVersion),
    },
    // prevent vite from obscuring rust errors
    clearScreen: false,
    server: {
      // make sure this port matches the devUrl port in tauri.conf.json file
      port: 5173,
      // Tauri expects a fixed port, fail if that port is not available
      strictPort: true,
      // if the host Tauri is expecting is set, use it
      host: host || false,
      hmr: host
        ? {
            protocol: 'ws',
            host,
            port: 1421,
          }
        : undefined,

      watch: {
        // tell vite to ignore watching `src-tauri`
        ignored: ['**/src-tauri/**'],
      },
    },
    // Env variables starting with the item of `envPrefix` will be exposed in tauri's source code through `import.meta.env`.
    envPrefix: ['VITE_', 'TAURI_ENV_*'],
    build: {
      // Tauri uses Chromium on Windows and WebKit on macOS and Linux
      target:
        process.env.TAURI_ENV_PLATFORM === 'windows' ? 'chrome105' : 'safari13',
      // don't minify for debug builds
      minify: !process.env.TAURI_ENV_DEBUG,
      // must set true to produce sourcemaps for debug builds
      sourcemap: isProduction && isCI,
      rollupOptions: {
        output: {
          manualChunks(id) {
            const modulePath = id.replace(/\\/g, '/')
            if (!modulePath.includes('/node_modules/')) return

            if (modulePath.includes('/@mui/x-data-grid/'))
              return 'mui-data-grid'
            if (
              modulePath.includes('/@mui/') ||
              modulePath.includes('/@emotion/')
            ) {
              return 'mui'
            }

            if (modulePath.includes('/three/build/three.module.js')) {
              return 'three-core'
            }
            // bidi-js is shared by troika (3D text) and @react-pdf; keep it
            // here so the 3D chunk does not pull in the PDF chunks.
            if (
              /\/(?:@react-three|three-stdlib|three-mesh-bvh|camera-controls|troika-three-text|troika-three-utils|troika-worker-utils|webgl-sdf-generator|bidi-js)\//.test(
                modulePath,
              )
            ) {
              return 'three-ecosystem'
            }

            // fflate is shared by the app (zip export) and the PDF fonts. Without
            // its own chunk, Rollup puts it inside pdf-fonts, and the app entry
            // then preloads every PDF chunk at startup.
            if (/\/fflate\//.test(modulePath)) return 'fflate'

            if (/\/pdfkit\//.test(modulePath)) return 'pdf-writer'
            if (/\/yoga-layout\//.test(modulePath)) return 'pdf-layout'
            if (
              /\/(?:fontkit|brotli|hyphen|unicode-properties)\//.test(
                modulePath,
              )
            ) {
              return 'pdf-fonts'
            }
            if (modulePath.includes('/@react-pdf/')) return 'pdf-renderer'

            if (
              /\/(?:react|react-dom|scheduler|react-reconciler|use-sync-external-store)\//.test(
                modulePath,
              )
            ) {
              return 'react-vendor'
            }
          },
        },
      },
    },
  }
})
