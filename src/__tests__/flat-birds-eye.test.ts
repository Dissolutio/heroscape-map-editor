import { describe, expect, it } from 'vitest'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import {
  getChangedFlatBirdsEyeInstanceUIDs,
  getFlatBirdsEyeLabelYaw,
  getFlatLabelAngle,
  getFlatBirdsEyePieceColor,
  partitionFlatBirdsEyePieces,
  type FlatBirdsEyeInstanceState,
  updateFlatBirdsEyeColorAttribute,
} from '../data/flatBirdsEye'
import type { BoardPiece } from '../types'

const piece = (uid: string, inventoryID: string): BoardPiece => ({
  uid,
  inventoryID,
  altitude: 0,
  rotation: 0,
  pieceCoords: { q: 0, r: 0, s: 0 },
})

const instance = (source: BoardPiece, x = 0): FlatBirdsEyeInstanceState => ({
  uid: source.uid,
  inventoryID: source.inventoryID,
  piece: source,
  transform: { position: [x, 0, 0], rotationY: 0 },
  color: '#ffffff',
})

describe('flat Bird’s-eye batches', () => {
  it('keeps partial recipes, omits hidden pieces, and includes only visible levels', () => {
    const voidMat = piece('void', 'vc1')
    const startZone = piece('zone', 'z1')
    const hidden = piece('hidden', 'g1')
    const boardPieces = [voidMat, startZone, hidden]
    const visibility = new Map([
      ['void', 'lower'],
      ['zone', 'current'],
      ['hidden', 'ghost'],
    ] as const)

    const result = partitionFlatBirdsEyePieces(
      boardPieces,
      visibility,
      new Set(['hidden']),
      true,
      true,
    )

    // A void mat is drawn with its printed texture, not as a flat tile.
    expect(result.fallback).toEqual([voidMat])
    expect(
      result.batches.map(({ inventoryID, visibility, pieces }) => [
        inventoryID,
        visibility,
        pieces.map(({ uid }) => uid),
      ]),
    ).toEqual([['z1', 'current', ['zone']]])
  })

  it('omits start zones when their display preference is off', () => {
    const zone = piece('zone', 'z1')
    const result = partitionFlatBirdsEyePieces(
      [zone],
      new Map([['zone', 'current']]),
      new Set(),
      false,
      true,
    )

    expect(result.batches).toEqual([])
    expect(result.fallback).toEqual([])
  })

  it('marks only the changed piece instance for a single edit', () => {
    const first = piece('first', 'g1')
    const second = piece('second', 'g1')
    const movedSecond = {
      ...second,
      pieceCoords: { q: 1, r: -1, s: 0 },
    }

    expect(
      getChangedFlatBirdsEyeInstanceUIDs(
        [instance(first), instance(second, 2)],
        [instance(first), instance(movedSecond, 3)],
      ),
    ).toEqual(new Set(['second']))
  })

  it('updates hover color without touching geometry positions', () => {
    const geometry = new BufferGeometry()
    const positions = new Float32BufferAttribute([0, 1, 2, 3, 4, 5], 3)
    const colors = new Float32BufferAttribute([1, 1, 1, 1, 1, 1], 3)
    geometry.setAttribute('position', positions)
    geometry.setAttribute('color', colors)
    const before = positions.array.slice()

    updateFlatBirdsEyeColorAttribute(
      colors,
      [{ start: 1, end: 2, color: '#ffffff' }],
      new Color('#fff176'),
    )

    expect(geometry.getAttribute('position')).toBe(positions)
    expect(positions.array).toEqual(before)
    expect(colors.getX(0)).toBe(1)
    expect(colors.getZ(1)).not.toBe(1)
  })

  it('uses the established red, amber, hover, and selected colors', () => {
    expect(
      getFlatBirdsEyePieceColor(
        'piece',
        new Set(['piece']),
        'piece',
        new Set(['piece']),
        new Set(['piece']),
      ),
    ).toBe('#f44336')
    expect(
      getFlatBirdsEyePieceColor(
        'piece',
        new Set(['piece']),
        'piece',
        new Set(),
        new Set(['piece']),
      ),
    ).toBe('#ffa726')
    expect(
      getFlatBirdsEyePieceColor(
        'piece',
        new Set(['piece']),
        'piece',
        new Set(),
        new Set(),
      ),
    ).toBe('#fff176')
    expect(
      getFlatBirdsEyePieceColor(
        'piece',
        new Set(['piece']),
        '',
        new Set(),
        new Set(),
      ),
    ).toBe('#fff59d')
  })

  it.each([0, 1, 2, 3, 4, 5])(
    'keeps labels screen-upright at camera rotation %s',
    (rotation) => {
      const yaw = (rotation * Math.PI) / 3
      const wrappedYaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))

      expect(
        getFlatBirdsEyeLabelYaw(Math.cos(yaw), -Math.sin(yaw)),
      ).toBeCloseTo(wrappedYaw)
    },
  )

  it.each([0, 1, 2, 3, 4, 5, 0.5, 1.5, 2.5, 3.5, 4.5, 5.5])(
    'keeps wall words along the wall and never upside down (rotation %s)',
    (rotation) => {
      const wallAngle = (rotation * Math.PI) / 3
      for (const yaw of [0, 0.4, Math.PI / 2, Math.PI, -2]) {
        const angle = getFlatLabelAngle(wallAngle, yaw)
        // Parallel to the wall, in one direction or the other.
        expect(Math.abs(Math.cos(angle - wallAngle))).toBeCloseTo(1)
        // The angle on screen points right, or straight up or down.
        expect(Math.cos(angle + yaw)).toBeGreaterThan(-0.002)
      }
    },
  )

  it('keeps other text upright on screen', () => {
    for (const yaw of [0, 0.4, Math.PI, -2]) {
      expect(getFlatLabelAngle(undefined, yaw) + yaw).toBeCloseTo(0)
    }
  })
})
