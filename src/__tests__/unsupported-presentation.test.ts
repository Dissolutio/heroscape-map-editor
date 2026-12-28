import { enqueueSnackbar } from 'notistack'
import { describe, expect, it, vi } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { evaluateDragTarget } from '../data/dragMove'
import { piecesSoFar } from '../data/pieces'
import {
  getSupportReasonText,
  getUnsupportedReasonText,
} from '../data/supportReasonText'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import {
  selectUnsupported,
  type SelectionMenuContext,
} from '../selection/selectionMenuActions'
import useBoundStore from '../store/store'
import type { BoardPiece, HexMap } from '../types'
import { Pieces } from '../types'
import {
  HEXGRID_HEXCAP_FLUID_HEIGHT,
  HEXGRID_HEXCAP_HEIGHT,
  HEXGRID_HEX_HEIGHT,
} from '../utils/constants'
import { genBoardHexID, getSurfaceAltitudeByPieceUID } from '../utils/map-utils'
import {
  warnAboutLoadedMap,
  warnIfTallFluidStack,
} from '../utils/warnAboutLoadedMap'
import {
  getUnsupportedMarkerHexes,
  markerWorldPoint,
} from '../world/unsupportedMarker'

vi.mock('notistack', () => ({
  enqueueSnackbar: vi.fn(),
  closeSnackbar: vi.fn(),
}))

const hexMap: HexMap = {
  id: 'unsupported-presentation',
  name: 'Unsupported presentation',
  author: '',
  version: 1,
  shape: 'rectangle',
  width: 8,
  length: 8,
}

function piece(
  uid: string,
  inventoryID: string,
  altitude: number,
  q = 2,
): BoardPiece {
  return {
    uid,
    inventoryID,
    altitude,
    rotation: 0,
    pieceCoords: { q, r: 2, s: -q - 2 },
  }
}

describe('unsupported presentation', () => {
  it('explains every support reason code', () => {
    expect({
      unknownPiece: getSupportReasonText('unknownPiece'),
      invalidRotation: getSupportReasonText('invalidRotation'),
      noSupportUnderFootprint: getSupportReasonText('noSupportUnderFootprint'),
      missingPortPillar: getSupportReasonText('missingPortPillar'),
      missingShipWallInterface: getSupportReasonText({
        code: 'missingShipWallInterface',
        inventoryID: Pieces.shipWall,
        connectedAtBottom: 2,
        connectedAtDeck: 1,
        missingInterfaceHexes: [],
      }),
      missingLandInterlock: getSupportReasonText('missingLandInterlock'),
      ladderStackNotAnchored: getSupportReasonText('ladderStackNotAnchored'),
      missingRoadWallInterlocks: getSupportReasonText(
        'missingRoadWallInterlocks',
      ),
    }).toEqual({
      unknownPiece: 'Unknown piece',
      invalidRotation: 'Invalid rotation',
      noSupportUnderFootprint: 'Nothing under it',
      missingPortPillar: 'Missing pillar port',
      missingShipWallInterface:
        'Ship Wall: 2/4 bottom and 1/4 deck interlocks connected; 3 needed at bottom and 3 at deck',
      missingLandInterlock: 'No land for it to hold onto',
      ladderStackNotAnchored: 'No land beside the ladder to hold it',
      missingRoadWallInterlocks: 'Road wall needs land along its whole side',
    })
  })

  it('distinguishes a cascade from a directly floating tile', () => {
    const bottom = piece('bottom', 'g1', 1)
    const top = piece('top', 'g1', 2)
    const board = buildupJsonFileMap([bottom, top], hexMap)
    const unsupported = new Set(getUnsupportedPieceUIDs(board))
    expect(getUnsupportedReasonText(board, bottom, unsupported)).toBe(
      'Nothing under it',
    )
    expect(getUnsupportedReasonText(board, top, unsupported)).toBe(
      'Resting on unsupported pieces',
    )
  })

  it('uses the shared unsupported set for floating obstacles and load warnings', () => {
    const floating = piece('floating', 'g1', 1)
    const tree = piece('tree', Pieces.tree10, 2)
    const board = buildupJsonFileMap([floating, tree], hexMap)
    const unsupported = getUnsupportedPieceUIDs(board)

    expect(unsupported).toEqual(['floating', 'tree'])
    expect(getUnsupportedReasonText(board, tree, new Set(unsupported))).toBe(
      'Resting on unsupported pieces',
    )

    const notify = vi.fn()
    warnAboutLoadedMap(notify, board)
    expect(notify).toHaveBeenCalledWith(
      "2 pieces aren't held up. They're marked in amber.",
      expect.objectContaining({ variant: 'info' }),
    )

    const selected = selectUnsupported({
      ...board,
      seedPieceIDs: [],
      selectedPieceIDs: [],
      unsupportedPieceUIDs: unsupported,
      viewingLevel: 3,
      isShowStartZones: false,
      isShowGlyphs: false,
      setSelectedPieceIDs: () => undefined,
      deleteSelectedPieces: () => undefined,
      pickPieceAsPen: () => undefined,
    })
    expect(selected).toEqual(['floating', 'tree'])
  })

  it('places each land marker on its real surface, including half-level fluid and seven hexes', () => {
    const solid = piece('solid', 'g1', 1)
    const fluid = piece('fluid', 'w1', 1)
    const seven = piece('seven', 'g7', 2)
    const surfaces = new Map([
      ['solid', 2],
      ['fluid', 1.5],
      ['seven', 3],
    ])
    expect(getUnsupportedMarkerHexes(solid, surfaces)[0]).toMatchObject({
      altitude: 2,
      y: 2 * HEXGRID_HEX_HEIGHT,
    })
    expect(getUnsupportedMarkerHexes(fluid, surfaces)[0]).toMatchObject({
      altitude: 1.5,
      y: 1.5 * HEXGRID_HEX_HEIGHT - HEXGRID_HEXCAP_FLUID_HEIGHT,
    })
    const markers = getUnsupportedMarkerHexes(seven, surfaces)
    expect(markers).toHaveLength(7)
    expect(new Set(markers.map(({ q, r }) => `${q}~${r}`)).size).toBe(7)
    expect(
      markers.every(
        ({ altitude, y }) => altitude === 3 && y === 3 * HEXGRID_HEX_HEIGHT,
      ),
    ).toBe(true)
  })

  it('places the marker above the legacy solid cap', () => {
    const [hex] = getUnsupportedMarkerHexes(piece('solid', 'g1', 1), new Map())
    expect(markerWorldPoint(hex).y).toBeGreaterThan(
      hex.y + HEXGRID_HEXCAP_HEIGHT / 2,
    )
  })

  it('selects only visible unsupported pieces, respecting visibility toggles and half levels', () => {
    const boardPieces = [
      piece('lower', 'g1', 0),
      piece('water', 'w1', 1, 3),
      piece('higher', 'g1', 2, 4),
      piece('zone', 'z1', 0, 5),
      piece('glyph', 'y0', 0, 6),
    ]
    const board = buildupJsonFileMap(boardPieces, hexMap)
    const waterHex = Object.values(board.boardHexes).find(
      (hex) => hex.boardPieceUID === 'water',
    )
    if (!waterHex) throw new Error('Missing water surface')
    delete board.boardHexes[waterHex.id]
    waterHex.altitude = 1.5
    waterHex.id = genBoardHexID(waterHex)
    board.boardHexes[waterHex.id] = waterHex
    const context: SelectionMenuContext = {
      ...board,
      seedPieceIDs: [],
      selectedPieceIDs: [],
      unsupportedPieceUIDs: boardPieces.map(({ uid }) => uid),
      viewingLevel: 1.5,
      isShowStartZones: false,
      isShowGlyphs: false,
      setSelectedPieceIDs: () => undefined,
      deleteSelectedPieces: () => undefined,
      pickPieceAsPen: () => undefined,
    }
    expect(getSurfaceAltitudeByPieceUID(board.boardHexes).get('water')).toBe(
      1.5,
    )
    expect(selectUnsupported(context)).toEqual(['lower', 'water'])
    expect(
      selectUnsupported({
        ...context,
        isShowStartZones: true,
        isShowGlyphs: true,
      }).sort(),
    ).toEqual(['glyph', 'lower', 'water', 'zone'])
    expect(selectUnsupported({ ...context, unsupportedPieceUIDs: [] })).toEqual(
      [],
    )
  })

  it('shows an informational notice for unsupported pieces, not on edits', () => {
    const floating = buildupJsonFileMap([piece('floating', 'g1', 1)], hexMap)
    const clean = buildupJsonFileMap([piece('ground', 'g1', 0)], hexMap)
    const notify = vi.fn()
    warnAboutLoadedMap(notify, clean)
    expect(notify).not.toHaveBeenCalled()
    warnAboutLoadedMap(notify, floating)
    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify).toHaveBeenCalledWith(
      "1 piece isn't held up. It's marked in amber.",
      expect.objectContaining({
        variant: 'info',
        autoHideDuration: 10000,
      }),
    )
    expect(notify.mock.calls[0][1]).not.toHaveProperty('persist')
    useBoundStore.getState().loadMap(clean, { holdAutosave: true })
    vi.mocked(enqueueSnackbar).mockClear()
    useBoundStore.getState().movePiece({
      uid: 'ground',
      newPieceCoords: { q: 3, r: 2, s: -5 },
      newAltitude: 1,
    })
    expect(enqueueSnackbar).not.toHaveBeenCalled()
  })

  it('keeps tall-fluid-stack notices transient', () => {
    const notify = vi.fn()

    warnIfTallFluidStack(notify, 20)

    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining('Fluid stacks are modeled at half height'),
      { variant: 'warning', autoHideDuration: 10000 },
    )
  })

  it('combines changed content and unsupported pieces into one must-read snackbar', () => {
    const loaded = buildupJsonFileMap([piece('floating', 'g1', 1)], hexMap, [
      { inventoryID: 'future-terrain', reason: 'unknown' },
    ])
    const notify = vi.fn()

    warnAboutLoadedMap(notify, loaded)

    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining(
          'Skipped 1 unknown piece (future-terrain)',
        ),
        variant: 'warning',
        persist: true,
        preventDuplicate: true,
      }),
    )
    expect(notify.mock.calls[0][0].message).toContain(
      "1 piece isn't held up. It's marked in amber.",
    )
  })

  it('simulates support for dragged land and pieces left behind', () => {
    const bottom = piece('bottom', 'g1', 0)
    const top = piece('top', 'g1', 1)
    const floating = piece('floating', 'g1', 1, 4)
    const board = buildupJsonFileMap([bottom, top, floating], hexMap)
    const target =
      board.boardHexes[genBoardHexID({ q: 4, r: 2, s: -6, altitude: 2 })]
    if (!target) throw new Error('Missing drag target')
    const result = evaluateDragTarget(board, piecesSoFar.g1, bottom, target, {
      q: 0,
      r: 0,
      s: 0,
    })
    expect(result.members[0].unsupported).toBe(true)
    expect(result.unsupportedPieceUIDs).toEqual(
      expect.arrayContaining(['bottom', 'top', 'floating']),
    )
  })
})
