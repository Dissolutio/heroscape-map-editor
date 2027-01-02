import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSettingsHandler, isLocalRequest } from './vitePlugin'

let directory: string
let file: string
let server: Server

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'icon-studio-'))
  file = join(directory, 'settings.json')
  await writeFile(file, '"old"')
  const handler = createSettingsHandler(file, async (body) =>
    body === 'bad'
      ? { text: '', problems: ['That is bad'] }
      : { text: JSON.stringify(body), problems: [] },
  )
  server = createServer((req, res) => void handler(req, res))
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve()),
  )
})

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve))
  await rm(directory, { recursive: true })
})

function send(
  method: string,
  body?: string,
  headers: Record<string, string> = { 'content-type': 'application/json' },
) {
  const { port } = server.address() as AddressInfo
  return new Promise<{ status?: number; text: string }>((resolve, reject) => {
    const sent = request(
      { host: '127.0.0.1', port, method, headers, agent: false },
      (response) => {
        let text = ''
        response.on('data', (chunk) => {
          text += chunk
        })
        response.on('end', () => resolve({ status: response.statusCode, text }))
      },
    )
    sent.on('error', reject)
    sent.end(body)
  })
}

const saved = () => readFile(file, 'utf8')

describe('icon studio save endpoint', () => {
  it('reads and replaces the one file, leaving nothing beside it', async () => {
    expect(await send('GET')).toEqual({ status: 200, text: '"old"' })
    expect((await send('POST', '"new"')).status).toBe(200)
    expect(await saved()).toBe('"new"')
    expect(await readdir(directory)).toEqual(['settings.json'])
  })

  it.each([
    ['settings that fail the check', 400, '"bad"', undefined],
    ['broken JSON', 400, '{', undefined],
    ['another content type', 415, '"new"', { 'content-type': 'text/plain' }],
    ['a huge body', 413, `"${'x'.repeat(300_000)}"`, undefined],
    [
      'another website',
      403,
      '"new"',
      { 'content-type': 'application/json', origin: 'https://example.com' },
    ],
    [
      'another host name that points here',
      403,
      '"new"',
      { 'content-type': 'application/json', host: 'example.com' },
    ],
  ])('refuses %s', async (_name, status, body, headers) => {
    expect((await send('POST', body, headers)).status).toBe(status)
    expect(await saved()).toBe('"old"')
  })

  it('refuses other methods', async () => {
    expect((await send('DELETE')).status).toBe(405)
  })

  it('answers this computer only, not the local network', () => {
    const from = (remoteAddress: string, host = 'localhost:5173') =>
      isLocalRequest({ headers: { host }, socket: { remoteAddress } })
    expect(from('127.0.0.1')).toBe(true)
    expect(from('::1', '[::1]:5173')).toBe(true)
    expect(from('::ffff:127.0.0.1')).toBe(true)
    expect(from('192.168.1.20')).toBe(false)
    expect(from('192.168.1.20', '192.168.1.10:5173')).toBe(false)
    expect(from('127.0.0.1', 'localhost.example.com')).toBe(false)
  })
})
