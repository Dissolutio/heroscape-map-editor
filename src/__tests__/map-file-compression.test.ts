import { afterEach, describe, expect, it, vi } from 'vitest'
import { compressMapData } from '../utils/compressMapData'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('map file compression', () => {
  it('compresses map data when CompressionStream is available', async () => {
    const jsonData = '{"boardPieces":[]}'
    const compressed = await compressMapData(jsonData)

    expect(compressed).toBeInstanceOf(Blob)
    if (!compressed) throw new Error('Expected compression to succeed')

    const decompressed = await new Response(
      compressed.stream().pipeThrough(new DecompressionStream('gzip')),
    ).text()
    expect(decompressed).toBe(jsonData)
  })

  it('returns no compressed file when CompressionStream is unavailable', async () => {
    vi.stubGlobal('CompressionStream', undefined)

    await expect(compressMapData('{"boardPieces":[]}')).resolves.toBeNull()
  })

  it('returns no compressed file when compression throws', async () => {
    class FailingCompressionStream {
      constructor() {
        throw new Error('Compression failed')
      }
    }
    vi.stubGlobal('CompressionStream', FailingCompressionStream)

    await expect(compressMapData('{"boardPieces":[]}')).resolves.toBeNull()
  })
})
