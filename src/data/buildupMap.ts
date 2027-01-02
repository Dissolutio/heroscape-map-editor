import { clone } from 'lodash'
import {
  type BoardHexes,
  type BoardPiece,
  type BoardPieces,
  type HexMap,
  type MapState,
  Pieces,
  type VirtualScapeTile,
} from '../types'
import { generateHexagon, generateRectangle } from '../utils/hex-gen'
import {
  HEX_DIRECTIONS,
  hexUtilsAdd,
  hexUtilsCubeToOddR,
  hexUtilsOddRToCube,
} from '../utils/hex-utils'
import { makeRectangleScenario } from '../utils/map-gen'
import {
  type DroppedBoardPiece,
  dropUnknownBoardPieces,
} from '../utils/map-utils'
import { addPiece } from './addPiece'
import { dropDuplicatePieces, IDENTICAL_PIECE_MESSAGE } from './duplicatePieces'
import {
  normalizeLegacyMapOrigin,
  trimAndNormalizeMap,
} from './convertMapShape'
import {
  fitMapToPieces,
  getMapTableFootprintCoords,
  getRectangleTableFit,
} from './fitMapToPieces'
import { getTableHex } from './tableHex'
import { getBuiltInSeatedBaseMerges } from './seatedObstacles'
import {
  generateObjectiveMarkerUID,
  normalizeObjectiveMarkers,
} from './objectiveMarkers'
import {
  normalizeSavedSelections,
  pruneSavedSelections,
} from './selectionUnits'
import { pieceCodes } from './pieceCodes'
import { piecesSoFar } from './pieces'
import {
  getCodeForVSPersonalTile,
  getHexoscapeLaurRotation,
  getHexoscapeRopeLadderAltitude,
  getRopeLadderOppositeAnchor,
  readVirtualscapeMapFile,
} from './readVirtualscapeMapFile'
import { isLaurPillarID } from './laurPillarStacking'
import { isPortAddonPieceID } from './portPieces'
import { virtualscapeLaurPillarBaseName } from './pieceCodes'

const isMarvelRuinID = (inventoryID: string) =>
  inventoryID === Pieces.marvel ||
  inventoryID === Pieces.marvelBroken ||
  inventoryID === Pieces.marvelNoUpper ||
  inventoryID === Pieces.marvelNoUpperBroken

/**
 * Virtualscape draws a Marvel Ruin's Concrete-6 base itself and records the
 * ruin at its base's level (on the table, `posZ` 0, like the land beside it).
 * Hexoscape places a separate Concrete-6 there and the ruin one level up.
 *
 * - No Concrete-6 in the ruin's hex with the ruin's rotation: add one at
 *   `posZ` and put the ruin at `posZ + 1`.
 * - A hand-placed Concrete-6 there at `posZ` or at `posZ - 1` (preferred in
 *   that order): keep it and put the ruin directly on top of it.
 */
function addMissingMarvelBases(tiles: VirtualScapeTile[]) {
  const inventoryIDOf = (tile: VirtualScapeTile) => {
    const code = getCodeForVSPersonalTile(tile)
    return pieceCodes[code] ?? String(code ?? tile.type)
  }
  const findConcreteBase = (marvel: VirtualScapeTile, posZ: number) =>
    tiles.find(
      (tile) =>
        tile.posX === marvel.posX &&
        tile.posY === marvel.posY &&
        tile.posZ === posZ &&
        tile.rotation === marvel.rotation &&
        inventoryIDOf(tile) === Pieces.concrete6,
    )

  return tiles.flatMap((tile) => {
    if (!isMarvelRuinID(inventoryIDOf(tile))) return [tile]
    const existingBase =
      findConcreteBase(tile, tile.posZ) ?? findConcreteBase(tile, tile.posZ - 1)
    if (existingBase) return [{ ...tile, posZ: existingBase.posZ + 1 }]
    return [
      { ...tile, type: 21006, virtualscapeName: '', posZ: tile.posZ },
      { ...tile, posZ: tile.posZ + 1 },
    ]
  })
}

export default function buildupVSFileMap(
  tiles: VirtualScapeTile[],
  mapName: string,
  mapAuthor = '',
  mapNotes = '',
): VirtualScapeMapLoadResult {
  const blankMap = getBlankHexoscapeMapForVSTiles(tiles, mapName)
  let { boardPieces } = blankMap
  const { boardHexes, hexMap } = blankMap
  hexMap.author = mapAuthor
  hexMap.mapNotes = mapNotes
  const isPillarTile = (tile: VirtualScapeTile) =>
    isLaurPillarID(
      pieceCodes?.[getCodeForVSPersonalTile(tile)] ??
        String(getCodeForVSPersonalTile(tile) ?? tile.type),
    )
  const pairedPillarBases = new Set<VirtualScapeTile>()
  const pairedPillars = new Set<VirtualScapeTile>()
  for (const base of tiles.filter(
    (tile) => tile.virtualscapeName === virtualscapeLaurPillarBaseName,
  )) {
    const pillar = tiles.find(
      (tile) =>
        tile.posX === base.posX &&
        tile.posY === base.posY &&
        tile.posZ === base.posZ + 1 &&
        isPillarTile(tile),
    )
    if (pillar) {
      pairedPillarBases.add(base)
      pairedPillars.add(pillar)
    }
  }
  const objectiveMarkers = normalizeObjectiveMarkers(
    tiles
      .filter((tile) => tile.type >= 15101 && tile.type <= 15106)
      .map((tile) => ({
        uid: generateObjectiveMarkerUID(),
        anchor: {
          ...hexUtilsOddRToCube(tile.posX, tile.posY),
          altitude: tile.posZ,
        },
        size: 1,
        rotation: tile.rotation,
        style: 'black',
        content: { kind: 'number', value: tile.type - 15100 },
        name: tile.startName,
      })),
  )
  if (objectiveMarkers.length) {
    hexMap.objectiveMarkers = objectiveMarkers
  }
  const tilesWithMarvelBases = addMissingMarvelBases(tiles)
  const mappedTiles = tilesWithMarvelBases.flatMap((tile) => {
    if (tile.type >= 15101 && tile.type <= 15106) return []
    if (tile.virtualscapeName === virtualscapeLaurPillarBaseName) {
      return pairedPillarBases.has(tile)
        ? []
        : [{ tile, inventoryID: virtualscapeLaurPillarBaseName }]
    }
    const code = getCodeForVSPersonalTile(tile)
    const inventoryID =
      code === 4002
        ? Pieces.water1
        : (pieceCodes?.[code] ?? String(code ?? tile.type))
    let altitude = tile.posZ
    if (code === 4002) {
      return [
        { tile: { ...tile, posZ: altitude }, inventoryID: Pieces.water1 },
        { tile: { ...tile, posZ: altitude + 1 }, inventoryID: Pieces.water1 },
      ]
    }
    if (inventoryID === Pieces.ropeLadder) {
      const anchor = getRopeLadderOppositeAnchor(
        hexUtilsOddRToCube(tile.posX, tile.posY),
        tile.rotation,
      )
      const { x, y } = hexUtilsCubeToOddR(anchor.coords)
      return [
        {
          tile: {
            ...tile,
            posX: x,
            posY: y,
            posZ: getHexoscapeRopeLadderAltitude(altitude),
            rotation: anchor.rotation,
          },
          inventoryID,
        },
      ]
    }
    if (isLaurPillarID(inventoryID) && pairedPillars.has(tile)) {
      altitude -= 1
    } else if (
      isPortAddonPieceID(inventoryID) &&
      [...pairedPillars].some(
        (pillar) =>
          tile.posX === pillar.posX &&
          tile.posY === pillar.posY &&
          tile.posZ === pillar.posZ,
      )
    ) {
      altitude -= 1
    }
    return [{ tile: { ...tile, posZ: altitude }, inventoryID }]
  })
  const { boardPieces: knownTiles, droppedPieces } =
    dropUnknownBoardPieces(mappedTiles)
  let newBoardHexes = knownTiles.reduce(
    (boardHexes: BoardHexes, { tile, inventoryID }) => {
      const tileCoords = hexUtilsOddRToCube(tile.posX, tile.posY)
      const piece = piecesSoFar[inventoryID]
      if (!piece?.terrain) {
        return boardHexes
      }
      // get the new board hexes and new board pieces
      let result = addPiece({
        piece,
        boardHexes,
        boardPieces,
        pieceCoords: tileCoords,
        placementAltitude: tile.posZ, // z is altitude is virtualscape, y is altitude in our app
        rotation:
          inventoryID === Pieces.deflectorShield
            ? (tile.rotation + 4.5) % 6 // Virtualscape zero faces Hexoscape 4.5.
            : getHexoscapeLaurRotation(inventoryID, tile.rotation),
        isVsTile: true,
        allowDuplicate: false,
      })
      if (result.error?.message === IDENTICAL_PIECE_MESSAGE) {
        droppedPieces.push({ inventoryID, reason: 'duplicate' })
        return boardHexes
      }
      if (result.error) {
        result = addPiece({
          piece,
          boardHexes,
          boardPieces,
          pieceCoords: tileCoords,
          placementAltitude: tile.posZ,
          rotation:
            inventoryID === Pieces.deflectorShield
              ? (tile.rotation + 4.5) % 6
              : getHexoscapeLaurRotation(inventoryID, tile.rotation),
          isVsTile: true,
          permissive: true,
          allowDuplicate: false,
        })
      }
      if (result.error?.message === IDENTICAL_PIECE_MESSAGE) {
        droppedPieces.push({ inventoryID, reason: 'duplicate' })
        return boardHexes
      }
      boardPieces = result.newBoardPieces
      return result.newBoardHexes
    },
    boardHexes,
  )
  const merges = getBuiltInSeatedBaseMerges(
    newBoardHexes,
    boardPieces,
    hexMap.setsUsed,
  )
  const mergedSeatedBaseCount = merges.removedBaseUIDs.size
  if (mergedSeatedBaseCount) {
    const adjustedPieces = boardPieces
      .filter((piece) => !merges.removedBaseUIDs.has(piece.uid))
      .map((piece) =>
        merges.loweredObstacleUIDs.has(piece.uid)
          ? { ...piece, altitude: piece.altitude - 1 }
          : piece,
      )
    const replayed = replayBoardPieces(adjustedPieces, boardHexes)
    newBoardHexes = replayed.newBoardHexes
    boardPieces = replayed.finalBoardPieces
  }
  return {
    boardHexes: newBoardHexes,
    hexMap: hexMap,
    boardPieces,
    savedSelections: [],
    droppedPieces,
    mergedSeatedBaseCount,
  }
}
// Replay support-dependent placements last. Ladders write boardHexes and need
// their supporting surface first; the boardPieces-only add-ons still need a
// stable supports-first order in the saved piece list.
const PLACED_AFTER_SUPPORTS = new Set<string>([
  Pieces.laurWallRuin1,
  Pieces.laurWallLong,
  Pieces.laurWallShort,
  Pieces.laurWallShortStackable,
  Pieces.laurWallLongStackable,
  Pieces.laurWallArch,
  Pieces.laurWallRuin2,
  Pieces.laurWallRuin3,
  Pieces.ladder,
  Pieces.battlement,
  Pieces.roadWall,
  Pieces.ropeLadder,
])
const isPlacedAfterSupports = (bp: BoardPiece) =>
  PLACED_AFTER_SUPPORTS.has(bp.inventoryID)
/**
 * Load order: pieces that need supports go last, everything sorted by
 * altitude. Array.prototype.sort is stable, so pieces that tie keep their
 * saved order, which matters because a later piece wins a contested hex.
 */
function sortBoardPiecesForLoad(arr: BoardPiece[]) {
  return arr.sort(
    (a, b) =>
      Number(isPlacedAfterSupports(a)) - Number(isPlacedAfterSupports(b)) ||
      a.altitude - b.altitude,
  )
}

function replayBoardPieces(
  boardPieces: BoardPiece[],
  initialBoardHexes: BoardHexes,
) {
  let finalBoardPieces: BoardPieces = []
  const newBoardHexes = boardPieces.reduce(
    (prev: BoardHexes, curr): BoardHexes => {
      const piece = piecesSoFar[curr.inventoryID]
      if (!piece) return prev
      const result = addPiece({
        piece,
        boardHexes: prev,
        boardPieces: finalBoardPieces,
        pieceCoords: curr.pieceCoords,
        placementAltitude: curr.altitude,
        rotation: curr.rotation,
        isVsTile: false,
        uid: curr.uid,
        permissive: true,
        allowDuplicate: true,
      })
      finalBoardPieces = result.newBoardPieces
      return result.newBoardHexes
    },
    initialBoardHexes,
  )

  return { newBoardHexes, finalBoardPieces }
}

export type JsonMapLoadResult = MapState & {
  /** Pieces omitted because they are malformed, unknown, or too far away. */
  droppedPieces: DroppedBoardPiece[]
  droppedObjectiveMarkers?: NonNullable<HexMap['objectiveMarkers']>
  dimensionsAdjusted?: boolean
  mergedSeatedBaseCount: number
}
export type VirtualScapeMapLoadResult = MapState & {
  /** Tiles omitted because their Virtualscape code is not recognized. */
  droppedPieces: DroppedBoardPiece[]
  mergedSeatedBaseCount: number
}
export function buildupJsonFileMap(
  boardPieces: BoardPiece[],
  hexMap: HexMap,
  droppedMalformedPieces: DroppedBoardPiece[] = [],
  savedSelections?: unknown,
  options: { preserveOrigin?: boolean } = {},
): JsonMapLoadResult {
  const shouldMigrateLegacyHexagonMap =
    hexMap.shape === 'hexagon' && (hexMap?.version ?? 0) < 1
  const migratedHexMap: HexMap = shouldMigrateLegacyHexagonMap
    ? {
        ...hexMap,
        version: 1,
        length: hexMap.length + 1,
        width: hexMap.width + 1,
      }
    : {
        ...hexMap,
        version: hexMap.version ?? 1,
      }

  const mapWithNormalizedMarkers: HexMap =
    'objectiveMarkers' in migratedHexMap
      ? {
          ...migratedHexMap,
          objectiveMarkers: normalizeObjectiveMarkers(
            migratedHexMap.objectiveMarkers,
          ),
        }
      : migratedHexMap

  const originNormalized = options.preserveOrigin
    ? { hexMap: mapWithNormalizedMarkers, boardPieces }
    : normalizeLegacyMapOrigin(mapWithNormalizedMarkers, boardPieces)

  // For JSON maps, the map dimensions are free, we do not have to compute them
  let initialBoardHexes: BoardHexes = {}
  const { boardPieces: knownBoardPieces, droppedPieces: unknownPieces } =
    dropUnknownBoardPieces(originNormalized.boardPieces)
  const deduplicated = dropDuplicatePieces(knownBoardPieces)
  const droppedPieces = [
    ...droppedMalformedPieces,
    ...unknownPieces,
    ...deduplicated.droppedPieces.map(({ uid, inventoryID }) => ({
      uid,
      inventoryID,
      reason: 'duplicate' as const,
    })),
  ]
  const fitted = fitMapToPieces(
    originNormalized.hexMap,
    deduplicated.boardPieces,
  )
  const fittedHexMap = fitted.hexMap
  const droppedForFit = new Set(fitted.droppedPieces ?? [])
  const initialBoardPieces = clone(
    deduplicated.boardPieces.filter(
      (boardPiece) => !droppedForFit.has(boardPiece),
    ),
  )
  droppedPieces.push(
    ...(fitted.droppedPieces ?? []).map(({ uid, inventoryID }) => ({
      uid,
      inventoryID,
      reason:
        fittedHexMap.shape === 'infinite'
          ? ('coordinate-limit' as const)
          : ('too-far' as const),
    })),
  )
  if (fittedHexMap.shape === 'infinite') {
    for (const coords of getMapTableFootprintCoords(
      fittedHexMap,
      initialBoardPieces,
    )) {
      const tableHex = getTableHex(fittedHexMap, initialBoardHexes, coords)
      if (tableHex) initialBoardHexes[tableHex.id] = tableHex
    }
  } else if (fittedHexMap.shape === 'rectangle') {
    initialBoardHexes = generateRectangle(
      fittedHexMap.length,
      fittedHexMap.width,
      fittedHexMap.originQ ?? 0,
      fittedHexMap.originR ?? 0,
    )
  } else {
    initialBoardHexes = generateHexagon(
      Math.max(fittedHexMap.length, fittedHexMap.width) - 1,
      fittedHexMap.originQ ?? 0,
      fittedHexMap.originR ?? 0,
    )
  }
  let { newBoardHexes, finalBoardPieces } = replayBoardPieces(
    sortBoardPiecesForLoad(initialBoardPieces),
    initialBoardHexes,
  )
  const merges = getBuiltInSeatedBaseMerges(
    newBoardHexes,
    finalBoardPieces,
    fittedHexMap.setsUsed,
  )
  const mergedSeatedBaseCount = merges.removedBaseUIDs.size
  if (mergedSeatedBaseCount) {
    const adjustedPieces = finalBoardPieces
      .filter((piece) => !merges.removedBaseUIDs.has(piece.uid))
      .map((piece) =>
        merges.loweredObstacleUIDs.has(piece.uid)
          ? { ...piece, altitude: piece.altitude - 1 }
          : piece,
      )
    ;({ newBoardHexes, finalBoardPieces } = replayBoardPieces(
      sortBoardPiecesForLoad(adjustedPieces),
      initialBoardHexes,
    ))
  }

  return {
    boardHexes: newBoardHexes,
    hexMap: fittedHexMap,
    boardPieces: finalBoardPieces,
    savedSelections: pruneSavedSelections(
      normalizeSavedSelections(savedSelections),
      new Set(finalBoardPieces.map((piece) => piece.uid)),
      new Set(
        (fittedHexMap.objectiveMarkers ?? []).map((marker) => marker.uid),
      ),
    ),
    droppedPieces,
    mergedSeatedBaseCount,
    ...(fitted.droppedObjectiveMarkers
      ? { droppedObjectiveMarkers: fitted.droppedObjectiveMarkers }
      : {}),
    dimensionsAdjusted: fitted.changed,
  }
}

export function trimVirtualscapeMap(
  loadedMap: VirtualScapeMapLoadResult,
): JsonMapLoadResult {
  const trimmed = trimAndNormalizeMap(loadedMap.hexMap, loadedMap.boardPieces)
  if (!trimmed.ok) return loadedMap

  let hexMap = trimmed.hexMap
  if (trimmed.note && hexMap.shape === 'rectangle') {
    const fit = getRectangleTableFit(
      getMapTableFootprintCoords(hexMap, trimmed.boardPieces),
      { existingMap: hexMap },
    )
    if (!fit) return loadedMap
    hexMap = {
      ...hexMap,
      width: fit.width,
      length: fit.length,
      ...(fit.originQ !== 0 || hexMap.originQ !== undefined
        ? { originQ: fit.originQ }
        : {}),
      ...(fit.originR !== 0 || hexMap.originR !== undefined
        ? { originR: fit.originR }
        : {}),
    }
  }

  const rebuilt = buildupJsonFileMap(
    trimmed.boardPieces,
    hexMap,
    loadedMap.droppedPieces,
  )
  return {
    ...rebuilt,
    mergedSeatedBaseCount: loadedMap.mergedSeatedBaseCount,
  }
}

export async function loadVirtualscapeFile(file: File) {
  const virtualscapeMap = await readVirtualscapeMapFile(file)
  if (virtualscapeMap.version.toString() !== '0.0007') {
    return { ok: false as const, virtualscapeMap }
  }

  return {
    ok: true as const,
    virtualscapeMap,
    loadedMap: trimVirtualscapeMap(
      buildupVSFileMap(
        virtualscapeMap.tiles,
        virtualscapeMap.name || file.name,
        virtualscapeMap.author,
        virtualscapeMap.scenario,
      ),
    ),
  }
}

function getBlankHexoscapeMapForVSTiles(
  tiles: VirtualScapeTile[],
  mapName: string,
): MapState {
  if (!tiles.length) return makeRectangleScenario({ mapName })

  const cushionToPadY = 8
  const cushionToPadX = 6
  const minX = Math.min(...tiles.map((tile) => tile.posX))
  const maxX = Math.max(...tiles.map((tile) => tile.posX))
  const minY = Math.min(...tiles.map((tile) => tile.posY))
  const maxY = Math.max(...tiles.map((tile) => tile.posY))
  const originQ = minX - cushionToPadX
  const originR = minY - cushionToPadY
  const length = maxY - minY + cushionToPadY * 2 + 1
  const width = maxX - minX + cushionToPadX * 2 + 1

  return makeRectangleScenario({
    length,
    width,
    originQ,
    originR,
    mapName,
  })
}
