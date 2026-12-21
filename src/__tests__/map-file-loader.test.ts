import { describe, expect, it } from 'vitest'
import { getMapFileLoader } from '../utils/mapFileLoader'

describe('map file loader selection', () => {
  it.each([
    ['map.json', 'json'],
    ['map.gz', 'gzip'],
    ['map.hsc', 'virtualscape'],
    ['map.pdf', 'pdf'],
    ['MAP.JSON', 'json'],
    ['MAP.GZ', 'gzip'],
    ['MAP.HSC', 'virtualscape'],
    ['MAP.PDF', 'pdf'],
  ] as const)('selects the loader for %s', (name, loader) => {
    expect(getMapFileLoader([{ name }])).toBe(loader)
  })

  it.each(['map', 'map.txt', 'map.json.gz.txt', '.'])(
    'rejects unsupported file %s',
    (name) => {
      expect(getMapFileLoader([{ name }])).toBeNull()
    },
  )

  it('rejects empty and multiple file lists', () => {
    expect(getMapFileLoader([])).toBeNull()
    expect(
      getMapFileLoader([{ name: 'map.json' }, { name: 'other.pdf' }]),
    ).toBeNull()
  })
})
