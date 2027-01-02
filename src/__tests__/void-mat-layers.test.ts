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
  it('puts a later mat over an earlier one it overlaps, and no other in a layer', () => {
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
      ['c', 2],
    ])
  })

  it('needs no layers for a field of markers', () => {
    const markers = Array.from({ length: 30 }, (_, index) =>
      mat(`m${index}`, index, 0, Pieces.voidMarker),
    )
    expect(getVoidMatLayers(markers).size).toBe(0)
  })
})
