import { describe, expect, it } from 'vitest'
import { getShipBowDeckJoins } from '../data/shipBowDeckJoin'
import { isHexBaseLevelOpen } from '../data/vertical-obstruction-templates'
import { piecesSoFar } from '../data/pieces'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { getShipDeckHexes } from '../data/shipDeck'
import type { BoardPiece, CubeCoordinate } from '../types'
import { HexTerrain } from '../types'
import { Pieces } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { hexAt, makeTable } from './helpers/board'

const table = makeTable(40)
const center = table.center
const bowTemplateCoords = (at: CubeCoordinate, rotation: number) =>
  getPieceTemplateCoords({
    clickedHex: at,
    rotation,
    template: piecesSoFar[Pieces.shipBow].template,
    isVsTile: false,
  })

const bp = (
  uid: string,
  inventoryID: string,
  pieceCoords: CubeCoordinate,
  altitude: number,
  rotation = 0,
): BoardPiece => ({ uid, inventoryID, pieceCoords, altitude, rotation })

type RestSurface = 'water' | 'double-water' | 'solid' | 'table' | 'wall'

function fixture(
  rest: RestSurface = 'water',
  rotation = 0,
  join = false,
  origin = center,
  joinDepth = 1,
  support = true,
  deckOnly = false,
) {
  const isWall = rest === 'wall'
  const shipAltitude = rest === 'table' ? 0 : rest === 'double-water' ? 1.5 : 1
  const ship = bp(
    `ship-${origin.q}-${origin.r}`,
    isWall ? Pieces.shipWall : Pieces.shipBow,
    origin,
    shipAltitude,
    rotation,
  )
  const template = bowTemplateCoords(origin, rotation)
  const restingHexes = template.filter(
    (_, index) => !isHexBaseLevelOpen(Pieces.shipBow, index),
  )
  const boardPieces: BoardPiece[] = []

  if (rest === 'water' || rest === 'double-water' || rest === 'wall') {
    boardPieces.push(
      ...restingHexes.map((coords, index) =>
        bp(`water-${ship.uid}-${index}`, 'w1', coords, 0),
      ),
    )
    if (rest === 'double-water') {
      boardPieces.push(
        ...restingHexes.map((coords, index) =>
          bp(`water-upper-${ship.uid}-${index}`, 'w1', coords, 1),
        ),
      )
    }
  } else if (rest === 'solid') {
    boardPieces.push(
      ...restingHexes.map((coords, index) =>
        bp(`solid-${ship.uid}-${index}`, 'g1', coords, 0),
      ),
    )
  }
  boardPieces.push(ship)

  const deck = getShipDeckHexes(ship).forward
  if ((join || deckOnly) && !isWall) {
    boardPieces.push(bp(`deck-${ship.uid}`, 'g1', deck, deck.altitude))
  }
  if (join && !isWall) {
    const shipCoords = new Set(template.map(({ q, r }) => `${q}~${r}`))
    const outside = Object.values(HEX_DIRECTIONS)
      .map((direction) => hexUtilsAdd(deck, direction))
      .find(({ q, r }) => !shipCoords.has(`${q}~${r}`))
    if (!outside) throw new Error('No outside deck neighbor found')
    const landCoords = [outside]
    while (landCoords.length < joinDepth) {
      const last = landCoords[landCoords.length - 1]
      const next = Object.values(HEX_DIRECTIONS)
        .map((direction) => hexUtilsAdd(last, direction))
        .find(
          ({ q, r }) =>
            !shipCoords.has(`${q}~${r}`) &&
            !landCoords.some((coords) => coords.q === q && coords.r === r),
        )
      if (!next) throw new Error('No connected land path found')
      landCoords.push(next)
    }
    boardPieces.push(
      ...(support
        ? Array.from({ length: deck.altitude }, (_, altitude) =>
            bp(
              `support-${ship.uid}-${altitude}`,
              'g1',
              landCoords[landCoords.length - 1],
              altitude,
            ),
          )
        : []),
      ...landCoords.map((coords, index) =>
        bp(`joined-${ship.uid}-${index}`, 'g1', coords, deck.altitude),
      ),
    )
  }

  return rebuildBoardStateFromPieces(boardPieces, table.boardHexes)
}

describe('getShipBowDeckJoins', () => {
  it('only reports a bow when its deck land joins normally supported land', () => {
    expect(getShipBowDeckJoins(fixture('water')).map(({ uid }) => uid)).toEqual(
      [],
    )
    expect(
      getShipBowDeckJoins(fixture('water', 0, true)).map(({ uid }) => uid),
    ).toEqual([`ship-${center.q}-${center.r}`])
    expect(
      getShipBowDeckJoins(fixture('water', 0, false, center, 1, true, true)),
    ).toEqual([])
  })

  it.each([0, 1, 2, 3, 4, 5])(
    'follows neighboring land at rotation %i',
    (rotation) => {
      expect(
        getShipBowDeckJoins(fixture('water', rotation, true)).map(
          ({ uid }) => uid,
        ),
      ).toEqual([`ship-${center.q}-${center.r}`])
    },
  )

  it('searches through several neighboring land tiles', () => {
    expect(
      getShipBowDeckJoins(fixture('water', 0, true, center, 4)),
    ).toHaveLength(1)
  })

  it('does not report joins on two stacked fluid tiles, solid, the table, or a Ship Wall', () => {
    for (const rest of ['double-water', 'solid', 'table', 'wall'] as const) {
      expect(getShipBowDeckJoins(fixture(rest, 0, true))).toEqual([])
    }
  })

  it('does not report land whose whole connected area rests on the bow', () => {
    expect(
      getShipBowDeckJoins(fixture('water', 0, true, center, 1, false)),
    ).toEqual([])
  })

  it('returns each of two bows with its own joined land', () => {
    const far = { q: center.q + 20, r: center.r, s: center.s - 20 }
    const first = fixture('water', 0, true)
    const second = fixture('water', 3, true, far)
    const board = rebuildBoardStateFromPieces(
      [...first.boardPieces, ...second.boardPieces],
      table.boardHexes,
    )
    expect(
      getShipBowDeckJoins(board)
        .map(({ uid }) => uid)
        .sort(),
    ).toEqual([`ship-${center.q}-${center.r}`, `ship-${far.q}-${far.r}`].sort())
  })

  it('connects deck land through a multi-hex land tile', () => {
    const bow = bp('bow', Pieces.shipBow, center, 1)
    const restingHexes = bowTemplateCoords(center, 0).filter(
      (_, index) => !isHexBaseLevelOpen(Pieces.shipBow, index),
    )
    const deck = getShipDeckHexes(bow).forward
    const shipCoords = new Set(
      bowTemplateCoords(center, 0).map(({ q, r }) => `${q}~${r}`),
    )
    const deckKey = `${deck.q}~${deck.r}`
    let multiHex:
      | { at: CubeCoordinate; rotation: number; support: CubeCoordinate }
      | undefined
    for (let q = -3; q <= 3 && !multiHex; q += 1) {
      for (let r = -3; r <= 3 && !multiHex; r += 1) {
        const at = { q: deck.q + q, r: deck.r + r, s: deck.s - q - r }
        for (let rotation = 0; rotation < 6 && !multiHex; rotation += 1) {
          const coords = getPieceTemplateCoords({
            clickedHex: at,
            rotation,
            template: piecesSoFar.g3.template,
            isVsTile: false,
          })
          const keys = new Set(coords.map(({ q, r }) => `${q}~${r}`))
          const touchesDeck = Object.values(HEX_DIRECTIONS).some((direction) =>
            keys.has(`${deck.q + direction.q}~${deck.r + direction.r}`),
          )
          const support = coords.find(
            ({ q, r }) =>
              !shipCoords.has(`${q}~${r}`) &&
              `${q}~${r}` !== deckKey &&
              !Object.values(HEX_DIRECTIONS).some(
                (direction) =>
                  `${q + direction.q}~${r + direction.r}` === deckKey,
              ),
          )
          if (touchesDeck && support) {
            multiHex = { at, rotation, support }
          }
        }
      }
    }
    if (!multiHex) throw new Error('Could not find a joined multi-hex tile')

    const boardPieces: BoardPiece[] = [
      ...restingHexes.map((coords, index) =>
        bp(`water-${index}`, 'w1', coords, 0),
      ),
      bow,
      bp('deck-land', 'g1', deck, deck.altitude),
      ...Array.from({ length: deck.altitude }, (_, altitude) =>
        bp(`multi-support-${altitude}`, 'g1', multiHex.support, altitude),
      ),
      bp('multi-land', 'g3', multiHex.at, deck.altitude, multiHex.rotation),
    ]
    const board = rebuildBoardStateFromPieces(boardPieces, table.boardHexes)
    expect(getShipBowDeckJoins(board)).toEqual([bow])
  })

  it('accepts a land piece held up by solid land under its footprint', () => {
    const board = fixture('water', 0, true)
    const joined = board.boardPieces.find(
      ({ uid }) => uid === `joined-ship-${center.q}-${center.r}-0`,
    )
    if (!joined) throw new Error('Missing joined land')
    expect(hexAt(board, joined.pieceCoords, joined.altitude)?.terrain).toBe(
      HexTerrain.grass,
    )
    expect(getShipBowDeckJoins(board)).toHaveLength(1)
  })

  const bowOnWater = () => {
    const bow = bp('bow', Pieces.shipBow, center, 1)
    const template = bowTemplateCoords(center, 0)
    const water = template
      .filter((_, index) => !isHexBaseLevelOpen(Pieces.shipBow, index))
      .map((coords, index) => bp(`water-${index}`, 'w1', coords, 0))
    const deck = getShipDeckHexes(bow).forward
    const deckKeys = new Set(
      Object.values(getShipDeckHexes(bow)).map(({ q, r }) => `${q}~${r}`),
    )
    const shipKeys = new Set(template.map(({ q, r }) => `${q}~${r}`))
    const isClear = ({ q, r }: CubeCoordinate) =>
      !shipKeys.has(`${q}~${r}`) && !deckKeys.has(`${q}~${r}`)
    const column = (at: CubeCoordinate) =>
      Array.from({ length: deck.altitude }, (_, altitude) =>
        bp(`column-${altitude}`, 'g1', at, altitude),
      )
    return { bow, water, deck, isClear, column }
  }
  const neighbors = (at: CubeCoordinate) =>
    Object.values(HEX_DIRECTIONS).map((direction) => hexUtilsAdd(at, direction))
  const isNextTo = (a: CubeCoordinate, b: CubeCoordinate) =>
    neighbors(a).some(({ q, r }) => q === b.q && r === b.r)

  it('reports one tile that rests on both the deck and other land', () => {
    const { bow, water, deck, isClear, column } = bowOnWater()
    const rotation = [0, 1, 2, 3, 4, 5].find((turn) =>
      isClear(
        getPieceTemplateCoords({
          clickedHex: deck,
          rotation: turn,
          template: piecesSoFar.g2.template,
          isVsTile: false,
        })[1],
      ),
    )
    if (rotation === undefined) throw new Error('No clear hex beside the deck')
    const far = getPieceTemplateCoords({
      clickedHex: deck,
      rotation,
      template: piecesSoFar.g2.template,
      isVsTile: false,
    })[1]
    const board = rebuildBoardStateFromPieces(
      [
        ...water,
        bow,
        ...column(far),
        bp('bridge', 'g2', deck, deck.altitude, rotation),
      ],
      table.boardHexes,
    )
    expect(getShipBowDeckJoins(board)).toEqual([bow])
  })

  it('follows land past the far hex of a multi-hex tile', () => {
    const { bow, water, deck, isClear, column } = bowOnWater()
    for (const near of neighbors(deck).filter(isClear)) {
      for (let rotation = 0; rotation < 6; rotation += 1) {
        const far = getPieceTemplateCoords({
          clickedHex: near,
          rotation,
          template: piecesSoFar.g2.template,
          isVsTile: false,
        })[1]
        const beyond = neighbors(far).find(
          (coords) =>
            isClear(coords) &&
            !isNextTo(coords, deck) &&
            !isNextTo(coords, near),
        )
        if (!isClear(far) || isNextTo(far, deck) || !beyond) continue
        const board = rebuildBoardStateFromPieces(
          [
            ...water,
            bow,
            bp('deck-land', 'g1', deck, deck.altitude),
            bp('middle', 'g2', near, deck.altitude, rotation),
            ...column(beyond),
            bp('beyond', 'g1', beyond, deck.altitude),
          ],
          table.boardHexes,
        )
        expect(getShipBowDeckJoins(board)).toEqual([bow])
        return
      }
    }
    throw new Error('No path past a multi-hex tile found')
  })
})
