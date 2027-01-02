import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRectangleScenario } from '../utils/map-gen'
import { piecesSoFar } from '../data/pieces'
import { objectiveMarkersOverlap } from '../data/objectiveMarkers'
import type { BoardPiece, CubeCoordinate } from '../types'
import { HexTerrain, Pieces } from '../types'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

let store: typeof import('../store/store').default
const at = { q: 2, r: 2, s: -4 }
const beside = { q: 3, r: 2, s: -5 }

function paint(inventoryID: string, coords: CubeCoordinate, altitude: number) {
  const piece = piecesSoFar[inventoryID]
  if (!piece) throw new Error(`Unknown piece ${inventoryID}`)
  const error = store.getState().paintTile({
    piece,
    clickedHexCoords: coords,
    altitude,
    rotation: 0,
  })
  expect(error).toBeUndefined()
  const matchingPiece = store
    .getState()
    .boardPieces.find(
      (boardPiece) =>
        boardPiece.inventoryID === inventoryID &&
        boardPiece.pieceCoords.q === coords.q &&
        boardPiece.pieceCoords.r === coords.r &&
        boardPiece.pieceCoords.s === coords.s &&
        boardPiece.altitude === altitude,
    )
  if (!matchingPiece) throw new Error(`Could not find placed ${inventoryID}`)
  return matchingPiece
}

function findPiece(
  inventoryID: string,
  coords: CubeCoordinate,
  boardPieces: BoardPiece[] = store.getState().boardPieces,
) {
  const piece = boardPieces.find(
    (boardPiece) =>
      boardPiece.inventoryID === inventoryID &&
      boardPiece.pieceCoords.q === coords.q &&
      boardPiece.pieceCoords.r === coords.r &&
      boardPiece.pieceCoords.s === coords.s,
  )
  if (!piece)
    throw new Error(`Could not find ${inventoryID} at ${coords.q},${coords.r}`)
  return piece
}

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules()
  ;({ default: store } = await import('../store/store'))
  const temporal = store.temporal.getState()
  temporal.pause()
  store
    .getState()
    .loadMap(
      makeRectangleScenario({ width: 7, length: 7, mapName: 'Overlay test' }),
      { holdAutosave: true },
    )
  temporal.clear()
  temporal.resume()
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('glyphs, markers and start zones follow land', () => {
  it.each([Pieces.glyphPower, Pieces.glyphTreasure])(
    'keeps the whole map readable after deleting land away from glyph %s',
    async (glyph) => {
      // The same module instance as the store, so they share the cell cache.
      const { getContentBounds } = await import('../data/contentBounds')
      paint(Pieces.grass3, at, 0)
      paint(glyph, at, 1)
      const elsewhere = paint(Pieces.sand1, { q: 4, r: 5, s: -9 }, 0)
      store.getState().setSelectedPieceIDs([elsewhere.uid])

      store.getState().unpaintTile(elsewhere.uid)

      // A leaked Immer draft throws as soon as anything reads it. The bounds
      // read the cached cells; that crashed the whole app.
      const { boardHexes, boardPieces, hexMap } = store.getState()
      expect(() =>
        JSON.stringify({ boardHexes, boardPieces, hexMap }),
      ).not.toThrow()
      expect(() =>
        getContentBounds(boardPieces, hexMap.objectiveMarkers),
      ).not.toThrow()
      expect(boardPieces.map((piece) => piece.inventoryID)).toEqual([
        Pieces.grass3,
        glyph,
      ])
    },
  )

  it('floats over stacked land, then sinks to each lower surface and table', () => {
    const ground = paint(Pieces.grass1, at, 0)
    paint(Pieces.glyphPower, at, 1)
    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(1)

    const upper = paint(Pieces.grass1, at, 1)
    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(2)

    store.getState().unpaintTile(upper.uid)
    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(1)

    store.getState().unpaintTile(ground.uid)
    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(0)
    expect(store.getState().unsupportedPieceUIDs).not.toContain(
      findPiece(Pieces.glyphPower, at).uid,
    )
  })

  it('floats each start-zone hex in its own column', () => {
    paint(Pieces.startZone1, at, 0)
    paint(Pieces.startZone2, beside, 0)

    paint(Pieces.grass1, at, 0)

    expect(findPiece(Pieces.startZone1, at).altitude).toBe(1)
    expect(findPiece(Pieces.startZone2, beside).altitude).toBe(0)
  })

  it('does not float overlays toward land placed above a gap', () => {
    paint(Pieces.grass1, at, 0)
    paint(Pieces.grass1, beside, 0)
    paint(Pieces.grass1, { q: 4, r: 2, s: -6 }, 0)
    paint(Pieces.glyphPower, at, 1)
    paint(Pieces.startZone1, { q: 4, r: 2, s: -6 }, 0)
    const markerUID = store.getState().addObjectiveMarker({
      anchor: { ...beside, altitude: 1 },
      size: 1,
      rotation: 0,
      style: 'black',
      content: { kind: 'number', value: 1 },
    })
    if (!markerUID) throw new Error('Expected the marker to be added')

    paint(Pieces.grass1, at, 3)
    paint(Pieces.grass1, beside, 3)
    paint(Pieces.grass1, { q: 4, r: 2, s: -6 }, 2)

    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(1)
    expect(findPiece(Pieces.startZone1, { q: 4, r: 2, s: -6 }).altitude).toBe(0)
    expect(
      store
        .getState()
        .hexMap.objectiveMarkers?.find((marker) => marker.uid === markerUID)
        ?.anchor.altitude,
    ).toBe(1)
  })

  it('floats when a multi-hex tile or a dragged tile fills the overlay spot', () => {
    paint(Pieces.grass1, at, 0)
    paint(Pieces.glyphPower, at, 1)
    paint(Pieces.grass2, at, 1)
    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(2)

    const dragAt = { q: 0, r: 4, s: -4 }
    paint(Pieces.grass1, dragAt, 0)
    paint(Pieces.startZone1, dragAt, 1)
    const movedLand = paint(Pieces.grass1, { q: 4, r: 2, s: -6 }, 0)
    store.getState().movePiece({
      uid: movedLand.uid,
      newPieceCoords: dragAt,
      newAltitude: 1,
    })
    expect(findPiece(Pieces.startZone1, dragAt).altitude).toBe(2)
  })

  it('sinks when land moves away and follows a converted fluid surface', () => {
    const land = paint(Pieces.grass1, at, 0)
    paint(Pieces.glyphPower, at, 1)

    store.getState().movePiece({
      uid: land.uid,
      newPieceCoords: beside,
      newAltitude: 0,
    })
    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(0)

    const baseWater = paint(Pieces.water1, at, 0)
    const topGrass = paint(Pieces.grass1, at, 1)
    const glyph = findPiece(Pieces.glyphPower, at)
    expect(glyph.altitude).toBe(2)

    store.getState().convertTerrainForPieces({
      selectedUIDs: [topGrass.uid],
      targetInventoryBySourceInventory: {
        [Pieces.grass1]: Pieces.water1,
      },
    })

    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(1.5)
    expect(store.getState().boardPieces).toContainEqual(baseWater)
  })

  it('moves objective markers with land and restores both in one undo step', () => {
    paint(Pieces.grass1, at, 0)
    const markerUID = store.getState().addObjectiveMarker({
      anchor: { ...at, altitude: 1 },
      size: 1,
      rotation: 0,
      style: 'black',
      content: { kind: 'number', value: 1 },
    })
    if (!markerUID) throw new Error('Expected the marker to be added')
    const glyph = paint(Pieces.glyphPower, at, 1)
    store.temporal.getState().clear()

    const upper = paint(Pieces.grass1, at, 1)

    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(2)
    expect(
      store
        .getState()
        .hexMap.objectiveMarkers?.find((marker) => marker.uid === markerUID)
        ?.anchor.altitude,
    ).toBe(2)
    expect(store.temporal.getState().pastStates).toHaveLength(1)

    store.temporal.getState().undo()
    expect(
      store.getState().boardPieces.find((piece) => piece.uid === glyph.uid)
        ?.altitude,
    ).toBe(1)
    expect(
      store
        .getState()
        .hexMap.objectiveMarkers?.find((marker) => marker.uid === markerUID)
        ?.anchor.altitude,
    ).toBe(1)
    expect(
      store.getState().boardPieces.some((piece) => piece.uid === upper.uid),
    ).toBe(false)

    store.temporal.getState().redo()
    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(2)
    expect(
      store
        .getState()
        .hexMap.objectiveMarkers?.find((marker) => marker.uid === markerUID)
        ?.anchor.altitude,
    ).toBe(2)
  })

  it('lets objective markers converge and marks both conflicting', () => {
    paint(Pieces.grass1, at, 0)
    const markerUIDs: string[] = []
    const firstUID = store.getState().addObjectiveMarker({
      anchor: { ...at, altitude: 1 },
      size: 1,
      rotation: 0,
      style: 'black',
      content: { kind: 'number', value: 1 },
    })
    expect(firstUID).toBeTruthy()
    if (firstUID) markerUIDs.push(firstUID)

    const upper = paint(Pieces.grass1, at, 1)
    const secondUID = store.getState().addObjectiveMarker({
      anchor: { ...at, altitude: 2 },
      size: 1,
      rotation: 0,
      style: 'black',
      content: { kind: 'number', value: 2 },
    })
    expect(secondUID).toBeTruthy()
    if (secondUID) markerUIDs.push(secondUID)

    store.getState().unpaintTile(upper.uid)

    const markers = store.getState().hexMap.objectiveMarkers ?? []
    expect(markers.map(({ anchor }) => anchor.altitude)).toEqual([1, 1])
    expect(markers[0] && markers[1]).toBeTruthy()
    if (markers[0] && markers[1]) {
      expect(objectiveMarkersOverlap(markers[0], markers[1])).toBe(true)
    }
    expect(markerUIDs).toHaveLength(2)
    expect(store.getState().conflictedPieceUIDs).toEqual(markerUIDs)
  })

  it('leaves overlays in place and conflict-free when following is off', () => {
    paint(Pieces.grass1, at, 0)
    store.getState().toggleIsOverlayPiecesFollowLand(false)
    paint(Pieces.glyphPower, at, 1)
    paint(Pieces.grass1, at, 1)

    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(1)
    expect(store.getState().conflictedPieceUIDs).toEqual([])
    expect(store.getState().unsupportedPieceUIDs).not.toContain(
      findPiece(Pieces.glyphPower, at).uid,
    )
    expect(store.getState().boardHexes['2~2~2']?.terrain).toBe(HexTerrain.grass)
  })

  it('does not hand-move a glyph to the bare table', () => {
    paint(Pieces.grass1, at, 0)
    const glyph = paint(Pieces.glyphPower, at, 1)

    store.getState().movePiece({
      uid: glyph.uid,
      newPieceCoords: beside,
      newAltitude: 0,
    })

    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(1)
  })

  it('keeps saved overlay altitudes unchanged on load', () => {
    const glyph: BoardPiece = {
      uid: 'saved-glyph',
      inventoryID: Pieces.glyphPower,
      pieceCoords: at,
      altitude: 6,
      rotation: 0,
    }
    const map = makeRectangleScenario({
      width: 7,
      length: 7,
      mapName: 'Saved overlay',
    })
    store
      .getState()
      .loadMap({ ...map, boardPieces: [glyph] }, { holdAutosave: true })

    expect(findPiece(Pieces.glyphPower, at).altitude).toBe(6)
  })
})
