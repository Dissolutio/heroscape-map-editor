import { describe, expect, it } from 'vitest'
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three'
import type { Intersection } from 'three'
import { getFlatTileRecipe } from '../../flat-tiles/converter'
import { Pieces } from '../../types'
import type { BoardHex } from '../../types'
import {
  expandFlatTriangleForTouch,
  filterBirdsEyeIntersections,
  getFlatTileClickHex,
  getFlatGeometryMinimumWidth,
  getBirdsEyeIntersectionPieceUID,
  shouldIgnoreBirdsEyeTouchHit,
} from '../../world/birdsEyePicking'

function hit(userData: Record<string, unknown>, faceIndex = 0): Intersection {
  const object = new Mesh(new BufferGeometry(), new MeshBasicMaterial())
  object.userData = userData
  return {
    distance: 1,
    point: new Vector3(),
    object,
    faceIndex,
  }
}

function getFlatRecipeMinimumWidth(inventoryID: string) {
  const recipe = getFlatTileRecipe(inventoryID)
  const geometries = recipe?.decorations.map(({ geometry }) => geometry) ?? []
  return geometries.length > 0
    ? getFlatGeometryMinimumWidth(geometries)
    : Number.POSITIVE_INFINITY
}

function intersectsGeometry(geometry: BufferGeometry, x: number, z: number) {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const mesh = new Mesh(geometry, material)
  const raycaster = new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0))
  const intersects = raycaster.intersectObject(mesh).length > 0
  material.dispose()
  return intersects
}

describe('bird’s-eye picking', () => {
  it.each([
    [Pieces.fortifiedWall, true],
    [Pieces.battlement, true],
    [Pieces.roadWall, true],
    [Pieces.laurWallLong, true],
    [Pieces.laurWallShort, true],
    [Pieces.grass1, false],
    [Pieces.grass24, false],
    [Pieces.water1, false],
  ] as const)('gets room for touch when %s is thin', (inventoryID, thin) => {
    expect(getFlatRecipeMinimumWidth(inventoryID) < 1.35).toBe(thin)
  })

  it('keeps the target hex when a piece hit is used for placement', () => {
    const targetHex = {
      q: 1,
      r: -1,
      s: 0,
      altitude: 2,
      boardPieceUID: 'support',
    } as BoardHex

    expect(getFlatTileClickHex(targetHex, 'wall', false)).toBe(targetHex)
    expect(getFlatTileClickHex(targetHex, 'wall', true)).toEqual({
      ...targetHex,
      boardPieceUID: 'wall',
    })
  })

  it('expands thin-shape triangles by the requested touch padding', () => {
    const expanded = expandFlatTriangleForTouch(
      [0, 0, 0, 1, 0, 0, 0, 0, 1],
      0.5,
    )
    const x = expanded.filter((_, index) => index % 3 === 0)
    const z = expanded.filter((_, index) => index % 3 === 2)

    expect(Math.min(...x)).toBe(-0.5)
    expect(Math.max(...x)).toBe(1.5)
    expect(Math.min(...z)).toBe(-0.5)
    expect(Math.max(...z)).toBe(1.5)
    expect(expanded.length % 9).toBe(0)
  })

  it('pads the real Fortified Wall stroke for touch, but not mouse', () => {
    const recipe = getFlatTileRecipe(Pieces.fortifiedWall)
    const wallGeometry = recipe?.decorations[0]?.geometry
    expect(wallGeometry).toBeDefined()
    if (!wallGeometry) return

    const strokeWidth = getFlatGeometryMinimumWidth([wallGeometry])
    const padding = Math.max(0, (1.35 - strokeWidth) / 2)
    const position = wallGeometry.getAttribute('position')
    const index = wallGeometry.getIndex()
    const expandedPositions: number[] = []
    const vertexCount = index?.count ?? position.count
    for (let vertex = 0; vertex < vertexCount; vertex += 3) {
      const triangle: number[] = []
      for (let corner = 0; corner < 3; corner += 1) {
        const vertexIndex = index
          ? index.getX(vertex + corner)
          : vertex + corner
        triangle.push(
          position.getX(vertexIndex),
          position.getY(vertexIndex),
          position.getZ(vertexIndex),
        )
      }
      expandedPositions.push(...expandFlatTriangleForTouch(triangle, padding))
    }
    const touchGeometry = new BufferGeometry()
    touchGeometry.setAttribute(
      'position',
      new Float32BufferAttribute(expandedPositions, 3),
    )

    const pointX = -Math.sqrt(3) / 2
    const pointZ = 1 + (8 * Math.sqrt(3)) / 27
    expect(intersectsGeometry(wallGeometry, pointX, pointZ)).toBe(false)
    expect(intersectsGeometry(touchGeometry, pointX, pointZ)).toBe(true)
    expect(
      shouldIgnoreBirdsEyeTouchHit(hit({ flatTileHitZone: 'touch' }), 'mouse'),
    ).toBe(true)
    expect(
      shouldIgnoreBirdsEyeTouchHit(hit({ flatTileHitZone: 'touch' }), 'touch'),
    ).toBe(false)
    expect(
      shouldIgnoreBirdsEyeTouchHit(hit({ flatTileHitZone: 'touch' }), 'pen'),
    ).toBe(true)

    touchGeometry.dispose()
  })

  it('resolves batched flat intersections to their face owner', () => {
    const intersection = hit(
      {
        flatTileVertexUIDs: [
          'first',
          'first',
          'first',
          'second',
          'second',
          'second',
        ],
      },
      1,
    )

    expect(getBirdsEyeIntersectionPieceUID(intersection)).toBe('second')
  })

  it('resolves piece ownership from a parent model group', () => {
    const intersection = hit({})
    const owner = new Group()
    owner.userData.boardPieceUID = 'piece'
    owner.add(intersection.object)

    expect(getBirdsEyeIntersectionPieceUID(intersection)).toBe('piece')
  })

  it('prioritizes drawn shapes over touch padding and legacy hit geometry', () => {
    const drawn = hit({
      birdsEyeVisibility: 'current',
      flatTileHitZone: 'drawn',
    })
    const touch = hit({
      birdsEyeVisibility: 'current',
      flatTileHitZone: 'touch',
    })
    const visibleFallback = hit({ birdsEyeVisibility: 'current' })
    const legacyHitTest = hit({ birdsEyeVisibility: 'current' })
    const hitTestGroup = new Group()
    hitTestGroup.userData.birdsEyeHitTestOnly = true
    hitTestGroup.add(legacyHitTest.object)
    const lower = hit({ birdsEyeVisibility: 'lower' })
    const ghost = hit({ birdsEyeVisibility: 'ghost' })
    const unclassified = hit({})

    expect(
      filterBirdsEyeIntersections([
        legacyHitTest,
        touch,
        lower,
        unclassified,
        drawn,
        visibleFallback,
        ghost,
      ]),
    ).toEqual([drawn, visibleFallback, touch, legacyHitTest, unclassified])
    expect(
      filterBirdsEyeIntersections(
        [
          legacyHitTest,
          touch,
          lower,
          unclassified,
          drawn,
          visibleFallback,
          ghost,
        ],
        false,
      ),
    ).toEqual([drawn, visibleFallback, legacyHitTest, unclassified])
  })
})
