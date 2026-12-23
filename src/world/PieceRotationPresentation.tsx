import { useFrame } from '@react-three/fiber'
import { useCallback, useLayoutEffect, useRef, type ReactNode } from 'react'
import { type Group, Matrix4 } from 'three'
import type { CubeCoordinate } from '../types'
import {
  getShortestRotationDelta,
  PIECE_MOTION_DURATION_MS,
} from '../data/pieceMotion'
import { getBoardHex3DCoords } from '../utils/map-utils'

/**
 * Rotates already-rendered preview geometry between canonical angles. The
 * child remains on its latest canonical pose; only this private scene group
 * is mutated per frame.
 */
export function PieceRotationPresentation({
  targetRotation,
  pivot,
  children,
}: {
  targetRotation: number
  pivot: CubeCoordinate
  children: ReactNode
}) {
  const group = useRef<Group>(null)
  const canonicalRotation = useRef(targetRotation)
  const fromAngle = useRef(targetRotation)
  const currentAngle = useRef(targetRotation)
  const targetAngle = useRef(targetRotation)
  const startedAt = useRef<number | null>(null)
  const pivotRef = useRef(pivot)
  pivotRef.current = pivot

  const updateMatrix = useCallback((angle: number) => {
    const point = getBoardHex3DCoords({ ...pivotRef.current, altitude: 0 })
    const delta = -(((angle - targetAngle.current) * Math.PI) / 3)
    if (!group.current) return
    group.current.matrix
      .makeTranslation(point.x, 0, point.z)
      .multiply(new Matrix4().makeRotationY(delta))
      .multiply(new Matrix4().makeTranslation(-point.x, 0, -point.z))
    group.current.matrixWorldNeedsUpdate = true
    group.current.userData.presentationRotationOffset =
      angle - targetAngle.current
  }, [])

  useLayoutEffect(() => {
    if (targetRotation === canonicalRotation.current) return
    const previousCanonical = canonicalRotation.current
    canonicalRotation.current = targetRotation
    fromAngle.current = currentAngle.current
    targetAngle.current += getShortestRotationDelta(
      previousCanonical,
      targetRotation,
    )
    startedAt.current = null
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      fromAngle.current = targetAngle.current
      currentAngle.current = targetAngle.current
    }
    updateMatrix(currentAngle.current)
  }, [targetRotation, updateMatrix])

  useFrame(({ invalidate }) => {
    if (fromAngle.current === targetAngle.current) return
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      fromAngle.current = targetAngle.current
      currentAngle.current = targetAngle.current
      updateMatrix(currentAngle.current)
      return
    }
    if (startedAt.current === null) {
      startedAt.current = performance.now()
      updateMatrix(fromAngle.current)
      invalidate()
      return
    }
    const linear = Math.max(
      0,
      Math.min(
        1,
        (performance.now() - startedAt.current) / PIECE_MOTION_DURATION_MS,
      ),
    )
    const eased = linear * linear * (3 - 2 * linear)
    currentAngle.current =
      fromAngle.current + (targetAngle.current - fromAngle.current) * eased
    updateMatrix(currentAngle.current)
    if (linear >= 1) {
      fromAngle.current = targetAngle.current
      currentAngle.current = targetAngle.current
    } else {
      invalidate()
    }
  })

  return (
    <group
      ref={group}
      matrixAutoUpdate={false}
      userData={{ pieceRotationPresentation: true }}
    >
      {children}
    </group>
  )
}
