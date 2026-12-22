import { afterEach, describe, expect, it, vi } from 'vitest'
import { getMapFilename } from '../utils/mapFilename'

describe('getMapFilename', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('includes the encoded author when present', () => {
    expect(getMapFilename('Map Name', 'Map Builder')).toBe(
      'Map_Name_by_Map_Builder',
    )
  })

  it('omits the author when it is missing', () => {
    expect(getMapFilename('Map Name')).toBe('Map_Name')
  })

  it('encodes spaces and punctuation', () => {
    expect(getMapFilename('Map: Name!', 'A. B')).toBe('Map__Name__by_A__B')
  })

  it('uses the existing generated map name for an empty name', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    expect(getMapFilename('')).toBe('Cliffs of Aasgard')
  })
})
