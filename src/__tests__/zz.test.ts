import { appendFileSync } from 'node:fs'
import { it, vi } from 'vitest'
import { piecesSoFar } from '../data/pieces'
import { makeRectangleScenario } from '../utils/map-gen'
vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))
it('zz', async () => {
  const { default: store } = await import('../store/store')
  for (const [w, sel, a, q, r, dq, dr] of [
    [14, 1, 'g3', 2, 2, 9, 8],
    [14, 0, 'g3', 2, 2, 9, 8],
    [7, 0, 'g3', 2, 2, 4, 5],
    [14, 0, 'g3', 2, 2, 4, 5],
    [7, 0, 'g3', 2, 2, 5, 1],
  ] as any) {
    store
      .getState()
      .loadMap(makeRectangleScenario({ width: w, length: w, mapName: 'x' }), {
        holdAutosave: true,
      })
    const put = (id: string, q: number, r: number, altitude: number) =>
      store
        .getState()
        .paintTile({
          piece: piecesSoFar[id],
          clickedHexCoords: { q, r, s: -q - r },
          altitude,
          rotation: 0,
        })?.message
    const res = [put(a, q, r, 0), put('y1', q, r, 1), put('s1', dq, dr, 0)]
    const s0 = store.getState()
    const p = s0.boardPieces.find((x) => x.inventoryID === 's1')
    const n = s0.boardPieces
      .map(
        (x) =>
          `${x.inventoryID}@${x.pieceCoords.q},${x.pieceCoords.r},${x.altitude}`,
      )
      .join(' ')
    if (sel) s0.setSelectedPieceIDs([p!.uid])
    let out = ''
    try {
      s0.unpaintTile(p!.uid)
    } catch (e) {
      out += 'UNPAINT ' + (e as Error).stack!.split('\n').slice(0, 7).join('\n')
    }
    for (const k of [
      'boardPieces',
      'boardHexes',
      'hexMap',
      'savedSelections',
      'conflictedPieceUIDs',
      'unsupportedPieceUIDs',
    ] as const)
      try {
        JSON.stringify(store.getState()[k])
      } catch (e) {
        out += ` ${k}!`
      }
    appendFileSync(
      '/tmp/zz2.txt',
      `${w} sel${sel} [${n}] ${res.filter(Boolean)} -> ${out || 'ok'}\n`,
    )
  }
})
