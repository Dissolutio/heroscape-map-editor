import { getOverlayLevel } from '../data/overlayLevels'
import {
  buildLadderIndex,
  getDerivedPieceSupport,
  isAttachedPieceID,
} from '../data/attachedPieceSupport'
import { buildPillarPortIndex } from '../data/laurAddonSupport'
import { getPortAddonEnds, isPortAddonPieceID } from '../data/portPieces'
import { buildShipDeckIndex } from '../data/shipDeck'
import {
  getPieceEdgeId,
  getPieceFeatureIds,
} from '../data/hexGrid/pieceFeatures'
import { edgeIdFromHex, hexesForEdge } from '../data/hexGrid/edgesAndNodes'
import { piecesSoFar } from '../data/pieces'
import { boardPiecesUseVC } from '../data/vcContent'
import { findVoidMatLayoutForMarkers } from '../data/voidMat'
import {
  isGlyphBoardPiece,
  isStartZoneBoardPiece,
} from '../data/startZoneVisibility'
import {
  HexTerrain,
  Pieces,
  type BoardHex,
  type BoardHexes,
  type BoardPiece,
} from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { genBoardHexID, getSurfaceAltitudeByPieceUID } from '../utils/map-utils'

type ConnectionCategory = 'land' | 'obstacle' | 'laur' | 'edge-piece' | 'none'

const connectionCategoryRules: readonly [
  Exclude<ConnectionCategory, 'none'>,
  (terrain: string, inventoryID: string, isObstaclePiece: boolean) => boolean,
][] = [
  [
    'land',
    (terrain) => isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain),
  ],
  [
    // Port pillars and their add-ons: Laur, and Void and Pylons
    'laur',
    (terrain) =>
      terrain === HexTerrain.laurWall ||
      terrain === HexTerrain.laurWallAddon ||
      terrain === HexTerrain.voidPylon ||
      terrain === HexTerrain.deflectorShield,
  ],
  [
    'edge-piece',
    (_terrain, inventoryID) =>
      inventoryID === Pieces.ladder ||
      inventoryID === Pieces.battlement ||
      inventoryID === Pieces.ropeLadder,
  ],
  [
    'obstacle',
    (terrain, _inventoryID, isObstaclePiece) =>
      isObstaclePiece ||
      terrain === HexTerrain.ruin ||
      terrain === HexTerrain.fortifiedWall,
  ],
]

function getConnectionCategory(inventoryID: string): ConnectionCategory {
  const definition = piecesSoFar[inventoryID]
  if (!definition) return 'none'
  return (
    connectionCategoryRules.find(([, matches]) =>
      matches(definition.terrain, inventoryID, definition.isObstaclePiece),
    )?.[0] ?? 'none'
  )
}

function getConnectionEdgeId(piece: BoardPiece) {
  return piece.inventoryID === Pieces.ladder
    ? edgeIdFromHex(piece.pieceCoords, piece.rotation)
    : getPieceEdgeId({ ...piece, pieceID: piece.inventoryID })
}

export type SelectionMenuContext = {
  seedPieceIDs: readonly string[]
  selectedPieceIDs: readonly string[]
  unsupportedPieceUIDs?: readonly string[]
  boardPieces: readonly BoardPiece[]
  boardHexes: BoardHexes
  viewingLevel: number
  isShowStartZones: boolean
  isShowGlyphs: boolean
  setSelectedPieceIDs: (pieceIDs: readonly string[]) => void
  contextPieceUID?: string
  convertTerrainDisabledReason?: string
  openConvertTerrainPicker?: () => void
  includeVCContent?: boolean
  convertVoidMatToMarkers?: (pieceUIDs: string[]) => void
  convertVoidMarkersToMat?: (pieceUIDs: string[]) => void
  deleteSelectedPieces: () => void
  pickPieceAsPen: (pieceUID: string) => void
}

export type SelectionMenuAction = {
  id: string
  label: string
  group: string
  tooltip: string
  isVisible?: (ctx: SelectionMenuContext) => boolean
  isEnabled: (ctx: SelectionMenuContext) => boolean
  disabledReason: (ctx: SelectionMenuContext) => string | undefined
  run: (ctx: SelectionMenuContext) => void
}

export type SelectionMenuActionItem = {
  action: SelectionMenuAction
  enabled: boolean
  disabledReason?: string
}

export function getVisibleSelectionPieces(
  boardPieces: readonly BoardPiece[],
  boardHexes: BoardHexes,
  viewingLevel: number,
  isShowStartZones: boolean,
  isShowGlyphs = true,
) {
  const surfaceAltitudeByUID = getSurfaceAltitudeByPieceUID(boardHexes)
  return boardPieces.filter((piece) => {
    const definition = piecesSoFar[piece.inventoryID]
    if (
      !definition ||
      (!isShowStartZones && isStartZoneBoardPiece(piece)) ||
      (!isShowGlyphs && isGlyphBoardPiece(piece))
    ) {
      return false
    }
    const isLand =
      isSolidTerrainHex(definition.terrain) ||
      isFluidTerrainHex(definition.terrain)
    const visibleAltitude = isLand
      ? (surfaceAltitudeByUID.get(piece.uid) ?? piece.altitude + 1)
      : isStartZoneBoardPiece(piece) || isGlyphBoardPiece(piece)
        ? getOverlayLevel(piece.altitude)
        : piece.altitude + 1
    return visibleAltitude <= viewingLevel
  })
}

export function getHiddenSelectionPieces(
  boardPieces: readonly BoardPiece[],
  boardHexes: BoardHexes,
  selectedPieceIDs: readonly string[],
  viewingLevel: number,
  isShowStartZones: boolean,
  isShowGlyphs = true,
) {
  const selectedIDs = new Set(selectedPieceIDs)
  const visibleIDs = new Set(
    getVisibleSelectionPieces(
      boardPieces,
      boardHexes,
      viewingLevel,
      isShowStartZones,
      isShowGlyphs,
    ).map((piece) => piece.uid),
  )
  return boardPieces.filter(
    (piece) => selectedIDs.has(piece.uid) && !visibleIDs.has(piece.uid),
  )
}

export function selectUnsupported(ctx: SelectionMenuContext) {
  const unsupported = new Set(ctx.unsupportedPieceUIDs)
  return getVisibleSelectionPieces(
    ctx.boardPieces,
    ctx.boardHexes,
    ctx.viewingLevel,
    ctx.isShowStartZones,
    ctx.isShowGlyphs,
  )
    .filter((piece) => unsupported.has(piece.uid))
    .map((piece) => piece.uid)
}

function getVisibleSeeds(ctx: SelectionMenuContext) {
  const visibleIDs = new Set(
    getVisibleSelectionPieces(
      ctx.boardPieces,
      ctx.boardHexes,
      ctx.viewingLevel,
      ctx.isShowStartZones,
      ctx.isShowGlyphs,
    ).map((piece) => piece.uid),
  )
  return ctx.seedPieceIDs.filter((uid) => visibleIDs.has(uid))
}

export function selectSameType(ctx: SelectionMenuContext) {
  const visiblePieces = getVisibleSelectionPieces(
    ctx.boardPieces,
    ctx.boardHexes,
    ctx.viewingLevel,
    ctx.isShowStartZones,
    ctx.isShowGlyphs,
  )
  const piecesByUID = new Map(visiblePieces.map((piece) => [piece.uid, piece]))
  const typeKeys = new Set(
    getVisibleSeeds(ctx).flatMap((uid) => {
      const piece = piecesByUID.get(uid)
      const definition = piecesSoFar[piece?.inventoryID ?? '']
      if (!piece || !definition) return []
      return [
        definition.landPrefix
          ? `land:${definition.landPrefix}`
          : `piece:${piece.inventoryID}`,
      ]
    }),
  )
  return visiblePieces
    .filter((piece) => {
      const definition = piecesSoFar[piece.inventoryID]
      const typeKey = definition?.landPrefix
        ? `land:${definition.landPrefix}`
        : `piece:${piece.inventoryID}`
      return typeKeys.has(typeKey)
    })
    .map((piece) => piece.uid)
}

export function selectSameLevel(ctx: SelectionMenuContext) {
  const visiblePieces = getVisibleSelectionPieces(
    ctx.boardPieces,
    ctx.boardHexes,
    ctx.viewingLevel,
    ctx.isShowStartZones,
    ctx.isShowGlyphs,
  )
  const visibleIDs = new Set(visiblePieces.map((piece) => piece.uid))
  const seedIDs = new Set(getVisibleSeeds(ctx))
  const levels = new Set(
    ctx.boardPieces
      .filter((piece) => visibleIDs.has(piece.uid) && seedIDs.has(piece.uid))
      .map((piece) => piece.altitude),
  )
  return visiblePieces
    .filter((piece) => levels.has(piece.altitude))
    .map((piece) => piece.uid)
}

export function invertSelection(ctx: SelectionMenuContext) {
  const selectedIDs = new Set(ctx.selectedPieceIDs)
  return getVisibleSelectionPieces(
    ctx.boardPieces,
    ctx.boardHexes,
    ctx.viewingLevel,
    ctx.isShowStartZones,
    ctx.isShowGlyphs,
  )
    .filter((piece) => !selectedIDs.has(piece.uid))
    .map((piece) => piece.uid)
}

function addNeighbor(
  neighbors: Map<string, Set<string>>,
  firstUID: string,
  secondUID: string | undefined,
) {
  if (!secondUID || firstUID === secondUID || !neighbors.has(secondUID)) return
  neighbors.get(firstUID)?.add(secondUID)
  neighbors.get(secondUID)?.add(firstUID)
}

function buildPieceNeighbors(
  visiblePieces: readonly BoardPiece[],
  boardHexes: BoardHexes,
) {
  const neighbors = new Map(
    visiblePieces.map((piece) => [piece.uid, new Set<string>()]),
  )
  const categories = new Map(
    visiblePieces.map((piece) => [
      piece.uid,
      getConnectionCategory(piece.inventoryID),
    ]),
  )
  const visibleIDs = new Set(neighbors.keys())
  const hexesByUID = new Map<string, BoardHex[]>()
  for (const hex of Object.values(boardHexes)) {
    if (!hex.boardPieceUID || !visibleIDs.has(hex.boardPieceUID)) continue
    const ownedHexes = hexesByUID.get(hex.boardPieceUID)
    if (ownedHexes) ownedHexes.push(hex)
    else hexesByUID.set(hex.boardPieceUID, [hex])
  }

  const addLandAt = (
    uid: string,
    coords: { q: number; r: number; s: number },
    altitude: number,
  ) => {
    const land = boardHexes[genBoardHexID({ ...coords, altitude })]
    if (land?.boardPieceUID && categories.get(land.boardPieceUID) === 'land') {
      addNeighbor(neighbors, uid, land.boardPieceUID)
    }
  }

  for (const hex of Object.values(boardHexes)) {
    const uid = hex.boardPieceUID
    if (!uid || !visibleIDs.has(uid)) continue
    const category = categories.get(uid)
    if (category === 'land') {
      for (const direction of Object.values(HEX_DIRECTIONS)) {
        const neighborCoords = hexUtilsAdd(hex, direction)
        const neighbor =
          boardHexes[
            genBoardHexID({ ...neighborCoords, altitude: hex.altitude })
          ]
        if (categories.get(neighbor?.boardPieceUID ?? '') === 'land') {
          addNeighbor(neighbors, uid, neighbor?.boardPieceUID)
        }
      }
      for (const altitude of [hex.altitude - 1, hex.altitude + 1]) {
        const stacked = boardHexes[genBoardHexID({ ...hex, altitude })]
        if (categories.get(stacked?.boardPieceUID ?? '') === 'land') {
          addNeighbor(neighbors, uid, stacked?.boardPieceUID)
        }
      }
    } else if (category === 'laur') {
      for (const altitude of [hex.altitude - 1, hex.altitude + 1]) {
        const stacked = boardHexes[genBoardHexID({ ...hex, altitude })]
        if (categories.get(stacked?.boardPieceUID ?? '') === 'laur') {
          addNeighbor(neighbors, uid, stacked?.boardPieceUID)
        }
      }
    }
  }

  for (const piece of visiblePieces) {
    const category = categories.get(piece.uid)
    if (category === 'obstacle' || category === 'laur') {
      const ownedHexes = hexesByUID.get(piece.uid) ?? []
      const footprintCoords =
        ownedHexes.length > 0
          ? ownedHexes
              .filter((hex) => !hex.isVerticalClearanceHex)
              .map(({ q, r, s }) => ({ q, r, s }))
          : (getPieceFeatureIds({
              ...piece,
              pieceID: piece.inventoryID,
            })?.footprint?.endHexIds.map((id) => {
              const [q, r, s] = id.slice('hex:'.length).split(',').map(Number)
              return { q, r, s }
            }) ?? [])
      for (const coords of footprintCoords) {
        addLandAt(piece.uid, coords, piece.altitude)
      }
    }

    if (category === 'edge-piece') {
      const edgeID = getConnectionEdgeId(piece)
      if (edgeID) {
        for (const coords of hexesForEdge(edgeID)) {
          const endpoint =
            boardHexes[genBoardHexID({ ...coords, altitude: piece.altitude })]
          const endpointCategory = categories.get(endpoint?.boardPieceUID ?? '')
          if (
            endpointCategory === 'land' ||
            endpointCategory === 'laur' ||
            (endpoint?.terrain &&
              [
                HexTerrain.castleWall,
                HexTerrain.castleBase,
                HexTerrain.shipWall,
                HexTerrain.shipBow,
                HexTerrain.fortifiedWall,
                HexTerrain.ruin,
                HexTerrain.marvelRuin,
              ].includes(endpoint.terrain as HexTerrain))
          ) {
            addNeighbor(neighbors, piece.uid, endpoint?.boardPieceUID)
          }
        }
      }
      if (piece.inventoryID === Pieces.ladder) {
        const height = piecesSoFar[piece.inventoryID]?.height ?? 0
        for (const altitude of [piece.altitude, piece.altitude + height]) {
          addLandAt(piece.uid, piece.pieceCoords, altitude)
        }
      }
    }
  }

  const piecesWithFeatures = new Map<string, Set<string>>()
  for (const piece of visiblePieces) {
    const category = categories.get(piece.uid)
    if (category !== 'laur' && category !== 'edge-piece') continue
    const features = getPieceFeatureIds({
      ...piece,
      pieceID: piece.inventoryID,
    })
    const featureIds =
      category === 'edge-piece' && piece.inventoryID === Pieces.ladder
        ? [getConnectionEdgeId(piece)]
        : // An add-on with no hex footprint (the Deflector Shield) connects
          // through the ports at both of its ends.
          features &&
            !features.footprint &&
            isPortAddonPieceID(piece.inventoryID)
          ? (getPortAddonEnds(piece) ?? []).map((end) => end.featureId)
          : (features?.featureIds ?? [])
    for (const featureId of featureIds) {
      if (!featureId) continue
      const attached = piecesWithFeatures.get(featureId)
      if (attached) {
        for (const uid of attached) addNeighbor(neighbors, piece.uid, uid)
        attached.add(piece.uid)
      } else {
        piecesWithFeatures.set(featureId, new Set([piece.uid]))
      }
    }
  }
  return neighbors
}

function buildSideLandNeighbors(
  landPieces: readonly BoardPiece[],
  boardHexes: BoardHexes,
) {
  const neighbors = new Map(
    landPieces.map((piece) => [piece.uid, new Set<string>()]),
  )
  const piecesByUID = new Map(landPieces.map((piece) => [piece.uid, piece]))

  for (const hex of Object.values(boardHexes)) {
    const piece = piecesByUID.get(hex.boardPieceUID ?? '')
    if (!piece) continue

    for (const direction of Object.values(HEX_DIRECTIONS)) {
      const neighborCoords = hexUtilsAdd(hex, direction)
      const adjacent =
        boardHexes[genBoardHexID({ ...neighborCoords, altitude: hex.altitude })]
      const neighbor = piecesByUID.get(adjacent?.boardPieceUID ?? '')
      if (neighbor?.altitude === piece.altitude) {
        addNeighbor(neighbors, piece.uid, neighbor.uid)
      }
    }
  }

  return neighbors
}

export function selectConnected(ctx: SelectionMenuContext) {
  const visiblePieces = getVisibleSelectionPieces(
    ctx.boardPieces,
    ctx.boardHexes,
    ctx.viewingLevel,
    ctx.isShowStartZones,
    ctx.isShowGlyphs,
  )
  const neighbors = buildPieceNeighbors(visiblePieces, ctx.boardHexes)
  const connected = new Set<string>()
  const queue: string[] = []
  for (const uid of getVisibleSeeds(ctx)) {
    if (!connected.has(uid) && neighbors.has(uid)) {
      connected.add(uid)
      queue.push(uid)
    }
  }
  for (let index = 0; index < queue.length; index += 1) {
    for (const neighbor of neighbors.get(queue[index]) ?? []) {
      if (connected.has(neighbor)) continue
      connected.add(neighbor)
      queue.push(neighbor)
    }
  }
  return visiblePieces
    .filter((piece) => connected.has(piece.uid))
    .map((piece) => piece.uid)
}

export function selectConnectedSameLevel(ctx: SelectionMenuContext) {
  const visibleLandPieces = getVisibleSelectionPieces(
    ctx.boardPieces,
    ctx.boardHexes,
    ctx.viewingLevel,
    ctx.isShowStartZones,
    ctx.isShowGlyphs,
  ).filter((piece) => getConnectionCategory(piece.inventoryID) === 'land')
  const landByUID = new Map(
    visibleLandPieces.map((piece) => [piece.uid, piece]),
  )
  const neighbors = buildSideLandNeighbors(visibleLandPieces, ctx.boardHexes)
  const seedsByAltitude = new Map<number, string[]>()

  for (const uid of getVisibleSeeds(ctx)) {
    const seed = landByUID.get(uid)
    if (!seed) continue
    const seeds = seedsByAltitude.get(seed.altitude)
    if (seeds) seeds.push(uid)
    else seedsByAltitude.set(seed.altitude, [uid])
  }

  const connected = new Set<string>()
  for (const [altitude, seeds] of seedsByAltitude) {
    const queue = [...seeds]
    const visited = new Set(queue)
    for (let index = 0; index < queue.length; index += 1) {
      const uid = queue[index]
      connected.add(uid)
      for (const neighborUID of neighbors.get(uid) ?? []) {
        if (
          visited.has(neighborUID) ||
          landByUID.get(neighborUID)?.altitude !== altitude
        ) {
          continue
        }
        visited.add(neighborUID)
        queue.push(neighborUID)
      }
    }
  }

  return [
    ...new Set([
      ...ctx.selectedPieceIDs,
      ...visibleLandPieces
        .filter((piece) => connected.has(piece.uid))
        .map((piece) => piece.uid),
    ]),
  ]
}

type SupportGraph = Map<string, string[]>

const supportGraphCache = new WeakMap<
  readonly BoardPiece[],
  WeakMap<BoardHexes, SupportGraph>
>()

function buildSupportGraph(
  boardPieces: readonly BoardPiece[],
  boardHexes: BoardHexes,
): SupportGraph {
  const supportBoardPieces = [...boardPieces]
  const supportBoard = { boardHexes, boardPieces: supportBoardPieces }
  const supportedPiecesByUID: SupportGraph = new Map()
  const attachedPieces = supportBoardPieces.filter((piece) =>
    isAttachedPieceID(piece.inventoryID),
  )
  const options = {
    ladderIndex: buildLadderIndex(attachedPieces),
    pillarPortIndex: buildPillarPortIndex(supportBoardPieces),
    shipDeckIndex: buildShipDeckIndex(supportBoardPieces),
  }

  for (const piece of boardPieces) {
    const supportProviders = new Set<string>()
    const support = getDerivedPieceSupport(supportBoard, piece, {
      ...options,
      onSupportProvider: (uid) => supportProviders.add(uid),
    })
    if (!support.supported) continue
    for (const uid of supportProviders) {
      const supportedPieces = supportedPiecesByUID.get(uid)
      if (supportedPieces) supportedPieces.push(piece.uid)
      else supportedPiecesByUID.set(uid, [piece.uid])
    }
  }

  return supportedPiecesByUID
}

export function selectWithEverythingOnTop(
  boardPieces: readonly BoardPiece[],
  boardHexes: BoardHexes,
  seedPieceIDs: readonly string[],
) {
  let graphByHexes = supportGraphCache.get(boardPieces)
  if (!graphByHexes) {
    graphByHexes = new WeakMap()
    supportGraphCache.set(boardPieces, graphByHexes)
  }
  let supportedPiecesByUID = graphByHexes.get(boardHexes)
  if (!supportedPiecesByUID) {
    supportedPiecesByUID = buildSupportGraph(boardPieces, boardHexes)
    graphByHexes.set(boardHexes, supportedPiecesByUID)
  }

  const selected = new Set(seedPieceIDs)
  const queue = [...selected]
  for (let index = 0; index < queue.length; index += 1) {
    for (const uid of supportedPiecesByUID.get(queue[index]) ?? []) {
      if (selected.has(uid)) continue
      selected.add(uid)
      queue.push(uid)
    }
  }
  return [...selected]
}

const hasVisibleSeeds = (ctx: SelectionMenuContext) =>
  getVisibleSeeds(ctx).length > 0

const seedRequired = (ctx: SelectionMenuContext) =>
  hasVisibleSeeds(ctx) ? undefined : 'Select a visible piece first.'

const getPiecesOnTop = (ctx: SelectionMenuContext) =>
  selectWithEverythingOnTop(ctx.boardPieces, ctx.boardHexes, ctx.seedPieceIDs)

const hasPiecesOnTop = (ctx: SelectionMenuContext) => {
  const selected = new Set(ctx.seedPieceIDs)
  return getPiecesOnTop(ctx).some((uid) => !selected.has(uid))
}

function getUseAsPenPieceUID(ctx: SelectionMenuContext) {
  const pieceUID = ctx.contextPieceUID || ctx.selectedPieceIDs[0]
  return ctx.boardPieces.some((piece) => piece.uid === pieceUID)
    ? pieceUID
    : undefined
}

const canUseAsPen = (ctx: SelectionMenuContext) =>
  ctx.selectedPieceIDs.length === 1 && getUseAsPenPieceUID(ctx) !== undefined

function canShowVoidConversions(ctx: SelectionMenuContext) {
  return ctx.includeVCContent || boardPiecesUseVC(ctx.boardPieces)
}

function getSelectedVoidMats(ctx: SelectionMenuContext) {
  const selectedIDs = new Set(ctx.selectedPieceIDs)
  return ctx.boardPieces.filter(
    (piece) =>
      selectedIDs.has(piece.uid) && piece.inventoryID === Pieces.voidMat,
  )
}

function getSelectedVoidMatLayout(ctx: SelectionMenuContext) {
  if (ctx.selectedPieceIDs.length !== 14) return undefined
  const selectedIDs = new Set(ctx.selectedPieceIDs)
  const selectedPieces = ctx.boardPieces.filter((piece) =>
    selectedIDs.has(piece.uid),
  )
  return findVoidMatLayoutForMarkers(selectedPieces)
}

export const selectionMenuActions: SelectionMenuAction[] = [
  {
    id: 'same-type',
    label: 'Select same type',
    group: 'selection',
    tooltip:
      'Land matches the same land prefix across all sizes; other pieces match the exact inventory ID.',
    isEnabled: hasVisibleSeeds,
    disabledReason: seedRequired,
    run: (ctx) => ctx.setSelectedPieceIDs(selectSameType(ctx)),
  },
  {
    id: 'connected',
    label: 'Select connected',
    group: 'selection',
    tooltip:
      'Connects side-touching or stacked land, obstacles to the land beneath them, Laur pieces by attachment or stacking, and ladders, battlements, or rope ladders to edge attachments.',
    isEnabled: hasVisibleSeeds,
    disabledReason: seedRequired,
    run: (ctx) => ctx.setSelectedPieceIDs(selectConnected(ctx)),
  },
  {
    id: 'connected-same-level',
    label: 'Select connected on same level',
    group: 'selection',
    tooltip:
      'Adds the land touching the selection side by side at the same level. ' +
      'Run it again from another level to add that level too.',
    isEnabled: hasVisibleSeeds,
    disabledReason: seedRequired,
    run: (ctx) => ctx.setSelectedPieceIDs(selectConnectedSameLevel(ctx)),
  },
  {
    id: 'everything-on-top',
    label: 'Select with everything on top',
    group: 'selection',
    tooltip:
      'Includes pieces supported directly or through other pieces, even if they also rest on something outside the selection.',
    isEnabled: hasPiecesOnTop,
    disabledReason: () => 'Nothing is resting on the selected pieces.',
    run: (ctx) => ctx.setSelectedPieceIDs(getPiecesOnTop(ctx)),
  },
  {
    id: 'same-level',
    label: 'Select same level',
    group: 'selection',
    tooltip:
      'Matches the seed piece’s base altitude. Multi-level pieces use their base altitude.',
    isEnabled: hasVisibleSeeds,
    disabledReason: seedRequired,
    run: (ctx) => ctx.setSelectedPieceIDs(selectSameLevel(ctx)),
  },
  {
    id: 'convert-terrain',
    label: 'Convert terrain',
    group: 'piece-actions',
    tooltip: 'Choose a terrain to convert the selected pieces to.',
    isEnabled: (ctx) => ctx.convertTerrainDisabledReason === undefined,
    disabledReason: (ctx) =>
      ctx.convertTerrainDisabledReason ?? 'No eligible pieces selected',
    run: (ctx) => ctx.openConvertTerrainPicker?.(),
  },
  {
    id: 'convert-void-mat-to-markers',
    label: 'Convert to Void Markers',
    group: 'piece-actions',
    tooltip:
      'Replace each selected Void Mat with markers on its 14 full hexes.',
    isVisible: (ctx) =>
      canShowVoidConversions(ctx) && getSelectedVoidMats(ctx).length > 0,
    isEnabled: (ctx) =>
      canShowVoidConversions(ctx) && getSelectedVoidMats(ctx).length > 0,
    disabledReason: () => 'Select a Void Mat.',
    run: (ctx) =>
      ctx.convertVoidMatToMarkers?.(
        getSelectedVoidMats(ctx).map((piece) => piece.uid),
      ),
  },
  {
    id: 'convert-void-markers-to-mat',
    label: 'Convert to Void Mat',
    group: 'piece-actions',
    tooltip: 'Replace these 14 markers with a matching Void Mat.',
    isVisible: (ctx) =>
      canShowVoidConversions(ctx) &&
      getSelectedVoidMatLayout(ctx) !== undefined,
    isEnabled: (ctx) =>
      canShowVoidConversions(ctx) &&
      getSelectedVoidMatLayout(ctx) !== undefined,
    disabledReason: () =>
      'Select exactly 14 level-0 Void Markers matching a Void Mat.',
    run: (ctx) => ctx.convertVoidMarkersToMat?.([...ctx.selectedPieceIDs]),
  },
  {
    id: 'delete',
    label: 'Delete',
    group: 'piece-actions',
    tooltip: 'Delete the selected pieces.',
    isEnabled: (ctx) =>
      ctx.selectedPieceIDs.some((uid) =>
        ctx.boardPieces.some((piece) => piece.uid === uid),
      ),
    disabledReason: () => 'Select a piece to delete.',
    run: (ctx) => ctx.deleteSelectedPieces(),
  },
  {
    id: 'use-as-pen',
    label: 'Use as pen',
    group: 'piece-actions',
    tooltip: 'Use the selected piece as the pen.',
    isEnabled: canUseAsPen,
    disabledReason: () => 'Select one piece to use as pen.',
    run: (ctx) => {
      const pieceUID = getUseAsPenPieceUID(ctx)
      if (pieceUID) ctx.pickPieceAsPen(pieceUID)
    },
  },
  {
    id: 'unsupported',
    label: 'Select unsupported',
    group: 'global',
    tooltip: 'Select every visible unsupported piece.',
    isVisible: (ctx) => ctx.unsupportedPieceUIDs !== undefined,
    isEnabled: (ctx) => selectUnsupported(ctx).length > 0,
    disabledReason: () => 'There are no visible unsupported pieces.',
    run: (ctx) => ctx.setSelectedPieceIDs(selectUnsupported(ctx)),
  },
  {
    id: 'invert',
    label: 'Invert selection',
    group: 'global',
    tooltip: 'Select all visible pieces that are not currently selected.',
    isEnabled: (ctx) =>
      getVisibleSelectionPieces(
        ctx.boardPieces,
        ctx.boardHexes,
        ctx.viewingLevel,
        ctx.isShowStartZones,
        ctx.isShowGlyphs,
      ).length > 0,
    disabledReason: () => 'There are no visible pieces to select.',
    run: (ctx) => ctx.setSelectedPieceIDs(invertSelection(ctx)),
  },
]

export function getSelectionMenuItems(
  actions: readonly SelectionMenuAction[],
  ctx: SelectionMenuContext,
): SelectionMenuActionItem[] {
  return actions
    .filter((action) => action.isVisible?.(ctx) !== false)
    .map((action) => {
      const enabled = action.isEnabled(ctx)
      return {
        action,
        enabled,
        ...(!enabled ? { disabledReason: action.disabledReason(ctx) } : {}),
      }
    })
}
