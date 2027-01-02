import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

export const ICON_SETTINGS_ENDPOINT = '/__icon-studio/settings'
const SETTINGS_FILE = 'src/data/pieceIconSettings.json'
const MAX_BODY_BYTES = 256 * 1024
const LOCAL_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/

/** Turns a request body into the file's new text, or says what is wrong. */
export type CheckSettings = (
  body: unknown,
) => Promise<{ text: string; problems: string[] }>

/**
 * `npm run dev` listens on the local network, so check the sender's address.
 * The Host and Origin checks stop a web page open on this computer from
 * reaching the endpoint through the visitor's own browser.
 */
export function isLocalRequest(
  request: Pick<IncomingMessage, 'headers'> & {
    socket: { remoteAddress?: string }
  },
) {
  const { host = '', origin } = request.headers
  return (
    LOCAL_ADDRESSES.has(request.socket.remoteAddress ?? '') &&
    LOCAL_HOST.test(host) &&
    (origin === undefined || origin === `http://${host}`)
  )
}

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY_BYTES) return undefined
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** GET returns the settings file; POST checks and replaces it. */
export function createSettingsHandler(file: string, check: CheckSettings) {
  return async (request: IncomingMessage, response: ServerResponse) => {
    const reply = (status: number, body: string) => {
      response.statusCode = status
      response.setHeader('content-type', 'application/json; charset=utf-8')
      response.setHeader('cache-control', 'no-store')
      response.end(body)
    }
    const refuse = (status: number, ...problems: string[]) =>
      reply(status, JSON.stringify({ problems }))
    try {
      if (!isLocalRequest(request)) {
        return refuse(403, 'Only this computer can use the icon studio.')
      }
      if (request.method === 'GET') {
        return reply(200, await readFile(file, 'utf8'))
      }
      if (request.method !== 'POST') return refuse(405, 'Use GET or POST.')
      if (!request.headers['content-type']?.startsWith('application/json')) {
        return refuse(415, 'Send JSON.')
      }
      const body = await readBody(request)
      if (body === undefined) return refuse(413, 'The settings are too large.')
      let value: unknown
      try {
        value = JSON.parse(body)
      } catch {
        return refuse(400, 'That is not valid JSON.')
      }
      const { text, problems } = await check(value)
      if (problems.length) return refuse(400, ...problems)
      // Write beside it, then swap: a crash can't leave half a file.
      await writeFile(`${file}.tmp`, text)
      await rename(`${file}.tmp`, file)
      return reply(200, text)
    } catch (error) {
      return refuse(500, error instanceof Error ? error.message : String(error))
    }
  }
}

/** The icon studio's dev-server half. The studio never ships. */
export function iconStudioPlugin(): Plugin {
  return {
    name: 'hexoscape-icon-studio',
    configureServer(server) {
      const handler = createSettingsHandler(
        resolve(server.config.root, SETTINGS_FILE),
        async (body) => {
          // Loaded on use, so the checks follow edits to the piece data.
          const [{ parseIconSettings, serializeIconSettings }, icons] =
            await Promise.all([
              server.ssrLoadModule('/src/icon-studio/iconSettings.ts'),
              server.ssrLoadModule('/src/data/pieceIcons.ts'),
            ])
          const { settings, problems } = parseIconSettings(
            body,
            icons.studioPictureFamilies,
          )
          return { text: serializeIconSettings(settings), problems }
        },
      )
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== ICON_SETTINGS_ENDPOINT) return next()
        void handler(request, response)
      })
    },
    // Tailwind scans this file too, so each save would reload the studio.
    hotUpdate({ file }) {
      if (file.endsWith(`/${SETTINGS_FILE}`)) return []
    },
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        const leaked = chunk.moduleIds.find((id) =>
          id.replace(/\\/g, '/').includes('/src/icon-studio/'),
        )
        if (leaked) {
          this.error(`The icon studio must not be in the build: ${leaked}`)
        }
      }
    },
  }
}
