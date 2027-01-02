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

  it('keeps letters and digits of any language', () => {
    expect(getMapFilename('Blåtand 2', 'Дмитрий')).toBe('Blåtand_2_by_Дмитрий')
    expect(getMapFilename('北の砦')).toBe('北の砦')
    // Accents typed as separate characters, and vowel signs
    expect(getMapFilename('Bla\u030atand हिन्दी')).toBe('Bla\u030atand_हिन्दी')
  })

  it('replaces what file systems refuse', () => {
    expect(getMapFilename('a\\b/c:d*e?f"g<h>i|j\tk\u0000')).toBe(
      'a_b_c_d_e_f_g_h_i_j_k_',
    )
  })

  it('uses the existing generated map name for an empty name', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    expect(getMapFilename('')).toBe('Cliffs of Aasgard')
  })

  it('uses the existing generated map name when the name is missing', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    expect(getMapFilename(undefined)).toBe('Cliffs of Aasgard')
  })
})
