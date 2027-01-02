import { describe, expect, it } from 'vitest'
import { Pieces } from '../types'
import { getVoidMatLayers } from '../world/models/voidMatLayers'

const mat = (
  uid: string,
  q: number,
  r: number,
  inventoryID = Pieces.voidMat,
) => ({
  uid,
  inventoryID,
  altitude: 0,
  rotation: 0,
  pieceCoords: { q, r, s: -q - r },
})

describe('Void Mat layers', () => {
  it('puts a later mat over an earlier one it overlaps, and reuses layers', () => {
    const layers = getVoidMatLayers([
      mat('a', 0, 0),
      mat('grass', 0, 0, Pieces.grass1),
      mat('b', 1, 0),
      mat('far', 30, 0),
      mat('c', 1, 1),
    ])
    expect([...layers]).toEqual([
      ['a', 0],
      ['b', 1],
      ['far', 0],
      ['c', 2],
    ])
  })

  it('keeps a field of markers in one layer', () => {
    const markers = Array.from({ length: 30 }, (_, index) =>
      mat(`m${index}`, index, 0, Pieces.voidMarker),
    )
    expect(new Set(getVoidMatLayers(markers).values())).toEqual(new Set([0]))
  })
})
