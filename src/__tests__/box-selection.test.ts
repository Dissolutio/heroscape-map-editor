import { afterEach, describe, expect, it } from 'vitest'
import {
  BoxGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
} from 'three'
import {
  addBoxSelectionGroups,
  doesTriangleIntersectRectangle,
  getBoxSelectionMode,
  removeBoxSelectionGroups,
  hasAdditionalNonTouchButtons,
  getPieceUIDsInRectangle,
  type BoxSelectionCandidate,
} from '../world/boxSelection'
import { getProjectedPieceTriangles } from '../world/boxSelectionRendering'
import { getSelectionCandidates } from '../world/BoxSelectionController'
import { getDreiInstanceUIDs } from '../world/maphex/instance-hex'
import { shouldSelectVoidMatHitTarget } from '../world/models/VoidAndPylons'
import useBoundStore from '../store/store'
import { type BoardPiece, Pieces } from '../types'
import { makeTable, place } from './helpers/board'

const originalState = useBoundStore.getState()

afterEach(() => useBoundStore.setState(originalState))

const candidate = (
  uid: string,
  hexCenters: BoxSelectionCandidate['hexCenters'],
  visible = true,
): BoxSelectionCandidate => ({
  uid,
  hexCenters,
  fallbackCenter: { x: 50, y: 50 },
  visible,
})

describe('box selection hit testing', () => {
  it('detects non-primary mouse buttons during an active gesture', () => {
    expect(hasAdditionalNonTouchButtons('mouse', 1)).toBe(false)
    expect(hasAdditionalNonTouchButtons('mouse', 3)).toBe(true)
    expect(hasAdditionalNonTouchButtons('mouse', 2)).toBe(true)
    expect(hasAdditionalNonTouchButtons('pen', 3)).toBe(true)
    expect(hasAdditionalNonTouchButtons('touch', 3)).toBe(false)
  })

  it('adds with Shift, removes with Ctrl/Cmd, adds through pieces with both', () => {
    expect(getBoxSelectionMode(true, false, false)).toBe('shift')
    expect(getBoxSelectionMode(false, true, false)).toBe('deselect')
    expect(getBoxSelectionMode(false, false, true)).toBe('deselect')
    expect(getBoxSelectionMode(true, true, false)).toBe('xray')
    expect(getBoxSelectionMode(false, false, false)).toBeUndefined()
  })

  it('takes hit pieces and their groups out of the selection', () => {
    expect(
      removeBoxSelectionGroups(['a', 'b', 'base', 'c'], ['b', 'x'], (uid) =>
        uid === 'b' ? ['b', 'base'] : [uid],
      ),
    ).toEqual(['a', 'c'])
  })

  it('detects drawn-shape intersections even when the hex center is outside', () => {
    const triangle = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 0, y: 30 },
    ] as const
    expect(
      doesTriangleIntersectRectangle(triangle, {
        left: 4,
        top: 20,
        right: 7,
        bottom: 24,
      }),
    ).toBe(true)
    expect(
      doesTriangleIntersectRectangle(triangle, {
        left: 25,
        top: 25,
        right: 28,
        bottom: 28,
      }),
    ).toBe(false)
  })

  it('ignores projected meshes that do not write visible color', () => {
    const scene = new Scene()
    const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 100)
    camera.position.z = 5
    camera.lookAt(0, 0, 0)
    const visible = new Mesh(
      new BoxGeometry(0.5, 0.5, 0.5),
      new MeshBasicMaterial(),
    )
    visible.userData.boardPieceUID = 'visible'
    const noColor = new Mesh(
      new BoxGeometry(0.5, 0.5, 0.5),
      new MeshBasicMaterial({ colorWrite: false }),
    )
    noColor.position.x = -0.5
    noColor.userData.boardPieceUID = 'no-color'
    const transparent = new Mesh(
      new BoxGeometry(0.5, 0.5, 0.5),
      new MeshBasicMaterial({ opacity: 0 }),
    )
    transparent.position.x = 0.5
    transparent.userData.boardPieceUID = 'transparent'
    scene.add(visible, noColor, transparent)

    const trianglesByUID = getProjectedPieceTriangles(
      scene,
      camera,
      { width: 100, height: 100 },
      new Set(['visible', 'no-color', 'transparent']),
      { left: 0, top: 0, right: 100, bottom: 100 },
    )

    expect([...trianglesByUID.keys()]).toEqual(['visible'])
  })

  it('keeps instance UIDs in the live Drei draw order after reordering', () => {
    const mesh = new InstancedMesh(
      new BoxGeometry(),
      new MeshBasicMaterial(),
      2,
    )
    const first = {
      current: { userData: { boxSelectionPieceUID: 'first' } },
    }
    const second = {
      current: { userData: { boxSelectionPieceUID: 'second' } },
    }
    mesh.userData.instances = [first, second]

    expect(getDreiInstanceUIDs(mesh)).toEqual(['first', 'second'])

    mesh.userData.instances = [second, first]
    expect(getDreiInstanceUIDs(mesh)).toEqual(['second', 'first'])
  })

  it('skips a fully hidden piece with Shift but includes it in X-ray', () => {
    const buried = {
      ...candidate('buried', [], false),
      screenTriangles: [
        [
          { x: 10, y: 10 },
          { x: 30, y: 10 },
          { x: 10, y: 30 },
        ] as const,
      ],
    }
    expect(
      getPieceUIDsInRectangle(
        [buried],
        { x: 15, y: 15 },
        { x: 20, y: 20 },
        'shift',
      ),
    ).toEqual([])
    expect(
      getPieceUIDsInRectangle(
        [buried],
        { x: 15, y: 15 },
        { x: 20, y: 20 },
        'xray',
      ),
    ).toEqual(['buried'])
  })

  it('selects a piece whose visible side alone touches the box in both modes', () => {
    const visibleSide = {
      ...candidate('visible-side', [], true),
      screenTriangles: [
        [
          { x: 10, y: 10 },
          { x: 20, y: 10 },
          { x: 10, y: 30 },
        ] as const,
      ],
    }
    const boxStart = { x: 13, y: 20 }
    const boxEnd = { x: 16, y: 24 }
    expect(
      getPieceUIDsInRectangle([visibleSide], boxStart, boxEnd, 'shift'),
    ).toEqual(['visible-side'])
    expect(
      getPieceUIDsInRectangle([visibleSide], boxStart, boxEnd, 'xray'),
    ).toEqual(['visible-side'])
  })

  it('selects a multi-hex piece when any hex center is inside', () => {
    expect(
      getPieceUIDsInRectangle(
        [
          candidate('multi', [
            { x: 10, y: 10 },
            { x: 30, y: 30 },
          ]),
        ],
        { x: 25, y: 25 },
        { x: 35, y: 35 },
      ),
    ).toEqual(['multi'])
  })

  it('includes centers on the rectangle edge', () => {
    expect(
      getPieceUIDsInRectangle(
        [candidate('edge', [{ x: 20, y: 10 }])],
        { x: 10, y: 10 },
        { x: 20, y: 20 },
      ),
    ).toEqual(['edge'])
  })

  it('uses the drawn-piece fallback center when the piece has no hexes', () => {
    expect(
      getPieceUIDsInRectangle(
        [candidate('edge-piece', [])],
        { x: 49, y: 49 },
        { x: 51, y: 51 },
      ),
    ).toEqual(['edge-piece'])
  })

  it('does not select pieces on hidden levels', () => {
    expect(
      getPieceUIDsInRectangle(
        [
          candidate('visible', [{ x: 15, y: 15 }]),
          candidate('hidden', [{ x: 15, y: 15 }], false),
        ],
        { x: 10, y: 10 },
        { x: 20, y: 20 },
      ),
    ).toEqual(['visible'])
  })

  it.each(['free', 'birdsEye'] as const)(
    'includes a table-level Void Marker in %s box selection',
    (cameraMode) => {
      const marker = {
        uid: 'void-marker',
        inventoryID: Pieces.voidMarker,
        pieceCoords: { q: 0, r: 0, s: 0 },
        altitude: 0,
        rotation: 3,
      } as BoardPiece
      useBoundStore.setState({
        boardPieces: [marker],
        boardHexes: {},
        cameraMode,
        viewingLevel: 0,
      })
      const camera = new OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
      camera.position.set(0, 10, 10)
      camera.lookAt(0, 0, 0)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const candidates = getSelectionCandidates(camera, new Scene(), {
        width: 100,
        height: 100,
      } as DOMRect)
      const markerCandidate = candidates.find(({ uid }) => uid === marker.uid)

      expect(markerCandidate).toBeDefined()
      if (!markerCandidate) throw new Error('marker candidate was not found')
      expect(
        getPieceUIDsInRectangle(
          candidates,
          markerCandidate.fallbackCenter,
          markerCandidate.fallbackCenter,
        ),
      ).toEqual([marker.uid])
    },
  )

  it('box-selects two uncovered table-level Void Markers at level 1 in 2D', () => {
    const pieces = [
      {
        uid: 'first-marker',
        inventoryID: Pieces.voidMarker,
        pieceCoords: { q: 0, r: 0, s: 0 },
        altitude: 0,
        rotation: 0,
      },
      {
        uid: 'second-marker',
        inventoryID: Pieces.voidMarker,
        pieceCoords: { q: 1, r: -1, s: 0 },
        altitude: 0,
        rotation: 0,
      },
      {
        uid: 'grass',
        inventoryID: Pieces.grass1,
        pieceCoords: { q: 0, r: 1, s: -1 },
        altitude: 0,
        rotation: 0,
      },
    ] as BoardPiece[]
    useBoundStore.setState({
      boardPieces: pieces,
      boardHexes: {},
      cameraMode: 'birdsEye',
      viewingLevel: 1,
    })
    const camera = new OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
    camera.position.set(0, 10, 10)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const canvasRect = { width: 100, height: 100 } as DOMRect
    const candidates = getSelectionCandidates(camera, new Scene(), canvasRect)
    const points = candidates.flatMap(({ hexCenters, fallbackCenter }) =>
      hexCenters.length ? hexCenters : [fallbackCenter],
    )
    const boxStart = {
      x: Math.min(...points.map(({ x }) => x)),
      y: Math.min(...points.map(({ y }) => y)),
    }
    const boxEnd = {
      x: Math.max(...points.map(({ x }) => x)),
      y: Math.max(...points.map(({ y }) => y)),
    }

    expect(getPieceUIDsInRectangle(candidates, boxStart, boxEnd)).toEqual(
      pieces.map(({ uid }) => uid),
    )

    useBoundStore.setState({ viewingLevel: 2 })
    expect(
      getSelectionCandidates(camera, new Scene(), canvasRect).map(
        ({ uid }) => uid,
      ),
    ).toEqual([])
  })

  it('uses exposed table hexes to box-select a Void Mat at level 1 in 2D', () => {
    const mat = {
      uid: 'void-mat',
      inventoryID: Pieces.voidMat,
      pieceCoords: { q: 0, r: 0, s: 0 },
      altitude: 0,
      rotation: 0,
    } as BoardPiece
    useBoundStore.setState({
      boardPieces: [mat],
      boardHexes: {},
      cameraMode: 'birdsEye',
      viewingLevel: 1,
    })
    const camera = new OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
    camera.position.set(0, 10, 10)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const candidates = getSelectionCandidates(camera, new Scene(), {
      width: 100,
      height: 100,
    } as DOMRect)
    const matCandidate = candidates.find(({ uid }) => uid === mat.uid)

    expect(matCandidate?.hexCenters.length).toBeGreaterThan(0)
    if (!matCandidate) throw new Error('mat candidate was not found')
    expect(
      getPieceUIDsInRectangle(
        candidates,
        matCandidate.hexCenters[0],
        matCandidate.hexCenters[0],
      ),
    ).toEqual([mat.uid])
  })

  it('does not box-select a table-level Void Marker covered by land at level 1', () => {
    const table = makeTable(3)
    const board = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 0,
    }).board
    const marker = {
      uid: 'covered-marker',
      inventoryID: Pieces.voidMarker,
      pieceCoords: table.center,
      altitude: 0,
      rotation: 0,
    } as BoardPiece
    useBoundStore.setState({
      boardPieces: [...board.boardPieces, marker],
      boardHexes: board.boardHexes,
      cameraMode: 'birdsEye',
      viewingLevel: 1,
    })
    const camera = new OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
    camera.position.set(0, 10, 10)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()

    expect(
      getSelectionCandidates(camera, new Scene(), {
        width: 100,
        height: 100,
      } as DOMRect).map(({ uid }) => uid),
    ).not.toContain(marker.uid)
  })

  it('does not select a Void Marker on the click that picks it', () => {
    expect(
      shouldSelectVoidMatHitTarget({
        isNearest: true,
        button: 0,
        isSelectPen: true,
        pickedFromMap: true,
      }),
    ).toBe(false)
    expect(
      shouldSelectVoidMatHitTarget({
        isNearest: true,
        button: 0,
        isSelectPen: true,
        pickedFromMap: false,
      }),
    ).toBe(true)
  })

  it('returns no pieces for an empty box', () => {
    expect(
      getPieceUIDsInRectangle(
        [candidate('outside', [{ x: 25, y: 25 }])],
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ),
    ).toEqual([])
  })

  it('supports all four drag directions', () => {
    const piece = candidate('center', [{ x: 50, y: 50 }])
    const directions = [
      [
        { x: 20, y: 20 },
        { x: 80, y: 80 },
      ],
      [
        { x: 80, y: 20 },
        { x: 20, y: 80 },
      ],
      [
        { x: 20, y: 80 },
        { x: 80, y: 20 },
      ],
      [
        { x: 80, y: 80 },
        { x: 20, y: 20 },
      ],
    ] as const

    for (const [start, end] of directions) {
      expect(getPieceUIDsInRectangle([piece], start, end)).toEqual(['center'])
    }
  })

  it('adds every seated group member without toggling existing selection', () => {
    expect(
      addBoxSelectionGroups(
        ['already-selected'],
        ['seated-obstacle', 'already-selected'],
        (uid) =>
          uid === 'seated-obstacle'
            ? ['seated-obstacle', 'seated-base']
            : [uid],
      ),
    ).toEqual(['already-selected', 'seated-obstacle', 'seated-base'])
  })
})
