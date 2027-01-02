/** Opt-in synchronous store edit timing; no timing thresholds are asserted. */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { rotateGroupAroundPivot } from '../data/rotateGroup'
import type { BoardPiece, HexMap, MapState } from '../types'
import { normalizeBoardPiecesWithDropped } from '../utils/map-utils'

const RUNS = Number(process.env.BOARD_EDIT_BENCH_SAMPLES ?? 30)
const WARMUPS = Number(process.env.BOARD_EDIT_BENCH_WARMUPS ?? 5)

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

describe.skipIf(process.env.BOARD_EDIT_BENCH !== '1')(
  'board edit timing',
  () => {
    it('times a single rotation on every public map', async () => {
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
      const cases = readdirSync('public/json-maps')
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => ({
          label: f,
          board: fixture(`public/json-maps/${f}`),
          sizes: [1],
        }))
      const rows: string[] = []
      for (const testCase of cases) {
        for (const size of testCase.sizes) {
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

      const report = `${rows.join('\n')}\n`
      const output = process.env.BOARD_EDIT_BENCH_OUTPUT
      if (output) writeFileSync(output, report)
      console.log(report)
    }, 600_000)
  },
)
