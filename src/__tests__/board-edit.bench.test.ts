/** Opt-in synchronous store edit timing; no timing thresholds are asserted. */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import { rotateGroupAroundPivot } from '../data/rotateGroup'
import { piecesSoFar } from '../data/pieces'
import { Pieces, type BoardPiece, type HexMap, type MapState } from '../types'
import { normalizeBoardPiecesWithDropped } from '../utils/map-utils'
import { makeTable } from './helpers/board'

const RUNS = Number(process.env.BOARD_EDIT_BENCH_SAMPLES ?? 30)
const WARMUPS = Number(process.env.BOARD_EDIT_BENCH_WARMUPS ?? 5)
const FILE = 'public/json-maps/All_Tiles_SVG_Test.json'

function time(setup: () => void, run: () => void, check: () => void) {
  for (let index = 0; index < WARMUPS; index += 1) {
    setup()
    run()
    check()
  }
  const samples: number[] = []
  for (let index = 0; index < RUNS; index += 1) {
    setup()
    const start = performance.now()
    run()
    samples.push(performance.now() - start)
    check()
  }
  samples.sort((a, b) => a - b)
  return {
    median: samples[Math.floor(samples.length * 0.5)],
    p95: samples[Math.floor(samples.length * 0.95)],
  }
}

const fmt = (value: ReturnType<typeof time>) =>
  `median ${value.median.toFixed(2)} ms, p95 ${value.p95.toFixed(2)} ms`

function fixture(file: string) {
  const data = JSON.parse(
    readFileSync(resolve(process.cwd(), file), 'utf8'),
  ) as {
    hexMap: HexMap
    boardPieces: unknown
  }
  const normalized = normalizeBoardPiecesWithDropped(data.boardPieces)
  return buildupJsonFileMap(
    normalized.boardPieces,
    data.hexMap,
    normalized.droppedPieces,
  )
}

function synthetic(total: 142 | 1042) {
  const table = makeTable(40)
  const cells = Object.values(table.boardHexes).filter(
    (hex) => hex.altitude === 0,
  )
  const pieces: BoardPiece[] = []
  const add = (
    uid: string,
    coord: BoardPiece['pieceCoords'],
    altitude: number,
  ) =>
    pieces.push({
      uid,
      inventoryID: Pieces.grass1,
      altitude,
      rotation: 0,
      pieceCoords: { q: coord.q, r: coord.r, s: coord.s },
    })
  // A 16-piece vertical stack on the pivot, plus ground pieces. The extended
  // board adds 900 more ground pieces, preserving the stack workload exactly.
  for (let level = 0; level < 16; level += 1)
    add(`stack-${level}`, table.center, level)
  for (let index = 0; pieces.length < total; index += 1) {
    const cell = cells[index % cells.length]
    if (
      cell.q === table.center.q &&
      cell.r === table.center.r &&
      cell.s === table.center.s
    )
      continue
    add(`ground-${index}`, cell, 0)
  }
  const board = rebuildBoardStateFromPieces(pieces, table.boardHexes)
  return {
    ...board,
    hexMap: {
      id: 'benchmark',
      name: `synthetic-${total}`,
      shape: 'rectangle',
      width: 40,
      length: 40,
      author: '',
    },
  }
}

describe.skipIf(process.env.BOARD_EDIT_BENCH !== '1')(
  'board edit timing',
  () => {
    it('times six move cells plus paint and delete on the large fixture', async () => {
      const { default: useBoundStore } = await import('../store/store')
      const initial = useBoundStore.getInitialState()
      function prepare(board: MapState, selectedPieceIDs: string[] = []) {
        const history = useBoundStore.temporal.getState()
        history.pause()
        useBoundStore.setState(initial, true)
        useBoundStore.getState().loadMap(board, { holdAutosave: true })
        history.clear()
        const snapshot = { ...useBoundStore.getState(), selectedPieceIDs }
        return () => {
          history.pause()
          history.clear()
          useBoundStore.setState(snapshot, true)
          history.resume()
        }
      }
      const public235 = fixture(FILE)
      const synthetic142 = synthetic(142)
      const synthetic1042 = synthetic(1042)
      expect(public235.boardPieces).toHaveLength(235)
      expect(synthetic142.boardPieces).toHaveLength(142)
      expect(synthetic1042.boardPieces).toHaveLength(1042)
      const cases = [
        { label: 'synthetic 142', board: synthetic142, sizes: [1, 16] },
        {
          label: 'synthetic 1042 (142 + 900)',
          board: synthetic1042,
          sizes: [1, 16],
        },
        {
          label: `${FILE} (${public235.boardPieces.length} pieces)`,
          board: public235,
          sizes: [1, 11],
        },
      ] as const
      const rows: string[] = []
      for (const testCase of cases) {
        for (const size of testCase.sizes) {
          // Replacement workloads. The public map uses its first 11 pieces
          // as a group, while the synthetic maps use the vertical stack.
          const selected = testCase.board.boardPieces.slice(0, size)
          const pivot = selected[0]
          const moves = rotateGroupAroundPivot(selected, pivot.uid, 1)
          expect(moves).toHaveLength(size)
          const result = time(
            prepare(
              testCase.board,
              selected.map((p) => p.uid),
            ),
            () => useBoundStore.getState().movePieces({ moves }),
            () => {
              const state = useBoundStore.getState()
              for (const move of moves) {
                const piece = state.boardPieces.find(
                  (item) => item.uid === move.uid,
                )
                expect(piece?.pieceCoords).toEqual(move.newPieceCoords)
                expect(piece?.rotation).toBe(move.newRotation)
              }
              expect(useBoundStore.temporal.getState().pastStates).toHaveLength(
                1,
              )
            },
          )
          rows.push(
            `${testCase.label}, selection ${size}, pivot ${pivot.uid}, UIDs ${selected.map((p) => p.uid).join(',')}, rotate +1, default options: ${fmt(result)}`,
          )
        }
      }

      const large = synthetic1042
      const deleteUID = large.boardPieces[0].uid
      const deleteTiming = time(
        prepare(large),
        () => useBoundStore.getState().unpaintTile(deleteUID),
        () => {
          expect(
            large.boardPieces.some((piece) => piece.uid === deleteUID),
          ).toBe(true)
          expect(
            useBoundStore
              .getState()
              .boardPieces.some((piece) => piece.uid === deleteUID),
          ).toBe(false)
          expect(useBoundStore.temporal.getState().pastStates).toHaveLength(1)
        },
      )
      const paintPiece = piecesSoFar[Pieces.grass1]
      const center = Object.values(large.boardHexes).find(
        (hex) =>
          hex.altitude === 0 &&
          !large.boardPieces.some(
            (piece) =>
              piece.pieceCoords.q === hex.q &&
              piece.pieceCoords.r === hex.r &&
              piece.pieceCoords.s === hex.s,
          ),
      )
      if (!center) throw new Error('No empty hex for the paint benchmark')
      const paintTiming = time(
        prepare(large),
        () =>
          useBoundStore.getState().paintTile({
            piece: paintPiece,
            clickedHexCoords: center,
            altitude: 0,
            rotation: 0,
          }),
        () => {
          expect(useBoundStore.getState().boardPieces.length).toBe(
            large.boardPieces.length + 1,
          )
          expect(useBoundStore.temporal.getState().pastStates).toHaveLength(1)
        },
      )
      rows.push(
        `synthetic 1042, paint grass1 at ${center.q},${center.r},${center.s}: ${fmt(paintTiming)}`,
      )
      rows.push(`synthetic 1042, delete UID ${deleteUID}: ${fmt(deleteTiming)}`)
      const report = `${rows.join('\n')}\n`
      const output = process.env.BOARD_EDIT_BENCH_OUTPUT
      if (output) writeFileSync(output, report)
      console.log(report)
    }, 600_000)
  },
)
