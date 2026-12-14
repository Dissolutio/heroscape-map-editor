/**
 * UNSUPPORTED LAND TIMING (opt-in, not a CI gate)
 *
 * Times one full `getUnsupportedPieceUIDs` pass, which the store runs after
 * every edit, load and undo/redo, on the largest maps in public/json-maps and
 * on a synthetic ~5,000-piece board. Skipped unless UNSUPPORTED_BENCH=1:
 *
 *   UNSUPPORTED_BENCH=1 npx vitest run src/__tests__/unsupported-land.bench.test.ts
 *
 * Budget (docs/unsupported-pieces-design.md, section 4): <= 8 ms per edit and
 * <= 200 ms on load, in a production browser build. These are Node numbers.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import type { BoardPiece, CubeCoordinate, HexMap } from '../types'
import { normalizeBoardPiecesWithDropped } from '../utils/map-utils'
import { makeTable } from './helpers/board'

const RUNS = 30

function time(run: () => unknown) {
  for (let warm = 0; warm < 5; warm += 1) run()
  const samples: number[] = []
  for (let index = 0; index < RUNS; index += 1) {
    const start = performance.now()
    run()
    samples.push(performance.now() - start)
  }
  samples.sort((a, b) => a - b)
  const at = (p: number) =>
    samples[Math.min(samples.length - 1, Math.floor(p * samples.length))]
  return { median: at(0.5), p95: at(0.95), max: samples[samples.length - 1] }
}

const fmt = ({ median, p95, max }: ReturnType<typeof time>) =>
  `median ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, max ${max.toFixed(2)} ms`

/**
 * 40 x 40 table: grass under every hex, water on it, half-level water on
 * that, 3- and 7-hex grass on the half-level caps, trees, and a 40-piece
 * vertical stack starting at altitude 40 with nothing under it, so its
 * bottom floats and all 39 above cascade (40 unsupported).
 */
function syntheticBoard() {
  const table = makeTable(40)
  const cells = Object.values(table.boardHexes).map(
    ({ q, r, s }): CubeCoordinate => ({ q, r, s }),
  )
  const pieces: BoardPiece[] = []
  const add = (
    inventoryID: string,
    altitude: number,
    pieceCoords: CubeCoordinate,
  ) => {
    pieces.push({
      uid: `p${pieces.length}`,
      inventoryID,
      altitude,
      rotation: 0,
      pieceCoords,
    })
  }
  for (const cell of cells) add('g1', 0, cell)
  for (const cell of cells) add('w1', 1, cell)
  for (const cell of cells) add('w1', 2, cell)
  for (const [index, cell] of cells.entries()) {
    if (index % 23 === 0) add('g7', 2.5, cell)
    else if (index % 17 === 0) add('g3', 2.5, cell)
    if (index % 29 === 5) add('tr10', 3.5, cell)
  }
  const column = table.center
  for (let level = 0; level < 40; level += 1) add('r1', 40 + level, column)
  return rebuildBoardStateFromPieces(pieces, table.boardHexes)
}

describe.skipIf(!process.env.UNSUPPORTED_BENCH)(
  'unsupported land timing',
  () => {
    it('times the public json-maps', () => {
      const dir = resolve(process.cwd(), 'public/json-maps')
      const rows: string[] = []
      for (const file of readdirSync(dir).filter((name) =>
        name.endsWith('.json'),
      )) {
        const data = JSON.parse(readFileSync(resolve(dir, file), 'utf8')) as {
          hexMap: HexMap
          boardPieces: unknown
        }
        const normalized = normalizeBoardPiecesWithDropped(data.boardPieces)
        const board = buildupJsonFileMap(
          normalized.boardPieces,
          data.hexMap,
          normalized.droppedPieces,
        )
        const unsupported = getUnsupportedPieceUIDs(board)
        rows.push(
          `${file}: ${board.boardPieces.length} pieces, ${unsupported.length} unsupported; support ${fmt(time(() => getUnsupportedPieceUIDs(board)))}; replay ${fmt(time(() => rebuildBoardStateFromPieces(board.boardPieces)))}`,
        )
      }
      console.log(rows.join('\n'))
    }, 600_000)

    it('times a synthetic ~5,000-piece board', () => {
      // Building the board is one full conflict replay, as every edit does.
      const start = performance.now()
      const board = syntheticBoard()
      const replayMs = performance.now() - start
      const unsupported = getUnsupportedPieceUIDs(board)
      expect(board.boardPieces.length).toBeGreaterThan(4900)
      expect(unsupported).toHaveLength(40)
      console.log(
        `synthetic: ${board.boardPieces.length} pieces, ${unsupported.length} unsupported; support ${fmt(time(() => getUnsupportedPieceUIDs(board)))}; one conflict replay ${replayMs.toFixed(0)} ms`,
      )
    }, 600_000)
  },
)
