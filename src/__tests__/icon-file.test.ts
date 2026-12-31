import { afterEach, describe, expect, it, vi } from 'vitest'
import { encodeIcon } from '../icon-studio/iconFile'

afterEach(() => vi.unstubAllGlobals())

describe('icon encoding', () => {
  it('continues reducing quality until a detailed icon fits the size limit', async () => {
    const qualities: number[] = []
    vi.stubGlobal('document', {
      createElement: () => ({
        getContext: () => ({ putImageData: () => undefined }),
        toBlob: (
          done: (blob: Blob) => void,
          _type: string,
          quality: number,
        ) => {
          qualities.push(quality)
          done(new Blob([new Uint8Array(quality > 0.35 ? 8500 : 8000)]))
        },
      }),
    })
    const icon = await encodeIcon({ width: 192, height: 192 } as ImageData)
    expect(icon.size).toBe(8000)
    expect(qualities[qualities.length - 1]).toBe(0.35)
  })

  it('rejects an icon that cannot meet the size limit', async () => {
    vi.stubGlobal('document', {
      createElement: () => ({
        getContext: () => ({ putImageData: () => undefined }),
        toBlob: (done: (blob: Blob) => void) =>
          done(new Blob([new Uint8Array(8500)])),
      }),
    })
    await expect(
      encodeIcon({ width: 192, height: 192 } as ImageData),
    ).rejects.toThrow('8 KB')
  })
})
