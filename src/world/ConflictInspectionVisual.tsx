import type CameraControls from 'camera-controls'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  BufferGeometry,
  Float32BufferAttribute,
  Raycaster,
  Vector3,
  type Group,
  type Material,
  type Mesh,
} from 'three'
import type { ConflictContact } from '../data/conflictContact'
import {
  nodesForEdge,
  nodeToWorldPoint,
  type HexEdgeId,
  type HexNodeId,
} from '../data/hexGrid/edgesAndNodes'
import useBoundStore from '../store/store'
import { HEXGRID_HEX_HEIGHT, HEXGRID_HEX_RADIUS } from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'
import {
  closeConflictInspection,
  getConflictInspection,
  INSPECTION_DURATION_MS,
  type InspectionPiece,
} from './conflictInspection'
import { getPieceOutlineEdges } from './pieceOutlineGeometry'
import { getSurfaceAltitudeByPieceUID } from '../utils/map-utils'

const noRaycast = () => undefined

let dismissingPointer: number | undefined

export function isConflictInspectionButton(event: Event) {
  return (
    event.target instanceof Element &&
    Boolean(event.target.closest('[data-conflict-inspection-button]'))
  )
}

export function consumeInspectionPointerEvent(event: Event) {
  if (event.type === 'pointerdown') {
    dismissingPointer = undefined
    if (!getConflictInspection() || isConflictInspectionButton(event))
      return false
    dismissingPointer = (event as PointerEvent).pointerId
  } else if (isConflictInspectionButton(event)) {
    return false
  } else if (
    !getConflictInspection() &&
    (dismissingPointer === undefined ||
      (event.type === 'click' && (event as MouseEvent).detail === 0) ||
      (event.type === 'pointerup' &&
        (event as PointerEvent).pointerId !== dismissingPointer))
  ) {
    return false
  }
  event.preventDefault()
  event.stopImmediatePropagation()
  closeConflictInspection()
  return true
}

export function useConflictInspectionInput() {
  useEffect(() => {
    const pointerEvents = ['pointerdown', 'pointerup', 'click', 'contextmenu']
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !getConflictInspection()) return
      event.preventDefault()
      event.stopImmediatePropagation()
      closeConflictInspection()
    }
    const unsubscribe = useBoundStore.subscribe((next, previous) => {
      if (
        next.boardPieces !== previous.boardPieces ||
        next.hexMap !== previous.hexMap ||
        next.penMode !== previous.penMode ||
        next.cameraMode !== previous.cameraMode
      )
        closeConflictInspection()
    })
    for (const type of pointerEvents) {
      window.addEventListener(type, consumeInspectionPointerEvent, true)
    }
    window.addEventListener('keydown', dismissOnEscape, true)
    return () => {
      unsubscribe()
      closeConflictInspection()
      dismissingPointer = undefined
      for (const type of pointerEvents) {
        window.removeEventListener(type, consumeInspectionPointerEvent, true)
      }
      window.removeEventListener('keydown', dismissOnEscape, true)
    }
  }, [])
}

function contactSegments(
  { cell, bottom, top }: ConflictContact,
  flat: boolean,
) {
  const height = (flat ? top : (bottom + top) / 2) * HEXGRID_HEX_HEIGHT + 0.045
  if (cell.startsWith('edge:')) {
    const [a, b] = nodesForEdge(cell as HexEdgeId).map((node) =>
      nodeToWorldPoint(node),
    )
    return [a.x, height, a.z, b.x, height, b.z]
  }
  let radius = HEXGRID_HEX_RADIUS * 0.53
  let point: { x: number; z: number }
  if (cell.startsWith('node:')) {
    point = nodeToWorldPoint(cell as HexNodeId)
    radius *= 0.34
  } else {
    const [q, r, s] = cell.slice(4).split(',').map(Number)
    point = getBoardHex3DCoords({ q, r, s, altitude: 0 })
  }
  const rim = Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI * index) / 3 - Math.PI / 2
    return [
      point.x + radius * Math.cos(angle),
      height,
      point.z + radius * Math.sin(angle),
    ]
  })
  return rim.flatMap((start, index) => [...start, ...rim[(index + 1) % 6]])
}

export function ConflictContactMarks({
  contacts,
  flat,
  alwaysVisible = false,
}: {
  contacts: readonly ConflictContact[]
  flat: boolean
  alwaysVisible?: boolean
}) {
  const theme = useBoundStore((s) => s.theme)
  const model = useMemo(() => {
    const color = getComputedStyle(document.documentElement)
      .getPropertyValue('--destructive')
      .trim()
    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(
        contacts.flatMap((contact) =>
          contactSegments(contact, flat || !alwaysVisible),
        ),
        3,
      ),
    )
    return { geometry, color, theme }
  }, [contacts, flat, alwaysVisible, theme])
  useEffect(() => () => model.geometry.dispose(), [model])
  return (
    <lineSegments
      geometry={model.geometry}
      renderOrder={35}
      raycast={noRaycast}
      userData={{ conflictContacts: true, boxSelectionIgnore: true }}
    >
      <lineBasicMaterial
        color={model.color}
        depthTest={!alwaysVisible}
        depthWrite={false}
        toneMapped={false}
      />
    </lineSegments>
  )
}

export function InspectionPieceVisual({
  item,
  closing,
  flat,
  children,
}: {
  item: InspectionPiece
  closing: boolean
  flat: boolean
  children: ReactNode
}) {
  const group = useRef<Group>(null)
  const phase = useRef({
    closing,
    start: performance.now(),
    from: 0,
    progress: 0,
  })
  const outline = useMemo(() => {
    const geometry = new BufferGeometry()
    const edges = getPieceOutlineEdges(
      item.piece,
      getSurfaceAltitudeByPieceUID(item.boardHexes),
      flat,
    )
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(
        edges.flatMap(({ start, end }) => [
          ...start.toArray(),
          ...end.toArray(),
        ]),
        3,
      ),
    )
    return geometry
  }, [item, flat])
  useEffect(() => () => outline.dispose(), [outline])
  useFrame(({ invalidate }) => {
    const now = performance.now()
    const state = phase.current
    if (closing !== state.closing) {
      state.closing = closing
      state.from = state.progress
      state.start = now
    }
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    const t = reduced
      ? 1
      : Math.min(1, (now - state.start) / INSPECTION_DURATION_MS)
    const ease = t * t * (3 - 2 * t)
    if (t < 1) invalidate()
    state.progress = state.from + ((closing ? 0 : 1) - state.from) * ease
    const { x, y, z } = item.offset
    group.current?.position.set(
      x * state.progress,
      y * state.progress,
      z * state.progress,
    )
  })
  const color = getComputedStyle(document.documentElement)
    .getPropertyValue('--destructive')
    .trim()
  return (
    <group
      ref={group}
      userData={{
        conflictInspectionUID: item.piece.uid,
        boxSelectionIgnore: true,
      }}
    >
      {children}
      <ConflictContactMarks
        contacts={item.contacts}
        flat={flat}
        alwaysVisible
      />
      <lineSegments geometry={outline} renderOrder={35} raycast={noRaycast}>
        <lineBasicMaterial
          color={color}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>
    </group>
  )
}

export function ConflictInspectionContext({
  items,
  closing,
}: {
  items: InspectionPiece[]
  closing: boolean
}) {
  const { camera, scene, controls } = useThree()
  const startPoints = useMemo(
    () =>
      items.map(({ piece }) => {
        const p = getBoardHex3DCoords({
          ...piece.pieceCoords,
          altitude: piece.altitude + 1,
        })
        return new Vector3(p.x, p.y, p.z)
      }),
    [items],
  )
  useEffect(() => {
    const point = startPoints[0]
    const projected = point.clone().project(camera)
    if (
      Math.abs(projected.x) > 1 ||
      Math.abs(projected.y) > 1 ||
      Math.abs(projected.z) > 1
    ) {
      const cameraControls = controls as CameraControls | null
      if (cameraControls?.moveTo) {
        void cameraControls.moveTo(point.x, point.y, point.z, false)
      }
    }
  }, [camera, controls, startPoints])
  useEffect(() => {
    if (closing) return
    const restored = new Map<Mesh, Material | Material[]>()
    const fades = new Map<Material, Material>()
    const timer = setTimeout(() => {
      const origin = new Vector3()
      const target = new Vector3()
      const direction = new Vector3()
      const ray = new Raycaster()
      for (const [index, point] of startPoints.entries()) {
        const { x, y, z } = items[index].offset
        target.copy(point).add(new Vector3(x, y, z))
        const screen = target.clone().project(camera)
        ray.setFromCamera(
          { x: screen.x, y: screen.y } as Parameters<
            Raycaster['setFromCamera']
          >[0],
          camera,
        )
        origin.copy(ray.ray.origin)
        direction.copy(target).sub(origin)
        ray.far = direction.length() - 0.15
        for (const { object } of ray.intersectObject(scene, true)) {
          const mesh = object as Mesh
          if (!mesh.isMesh || restored.has(mesh) || !mesh.visible) continue
          let ancestor: typeof object | null = object
          while (ancestor && !ancestor.userData.conflictInspectionUID)
            ancestor = ancestor.parent
          if (ancestor) continue
          const originals = Array.isArray(mesh.material)
            ? mesh.material
            : [mesh.material]
          if (
            originals.every(
              (material) => !material.visible || !material.colorWrite,
            )
          )
            continue
          restored.set(mesh, mesh.material)
          const faded = originals.map((material) => {
            let result = fades.get(material)
            if (!result) {
              result = material.clone()
              result.onBeforeCompile = material.onBeforeCompile
              result.customProgramCacheKey = material.customProgramCacheKey
              result.transparent = true
              result.depthWrite = false
              result.opacity *= 0.23
              fades.set(material, result)
            }
            return result
          })
          mesh.material = Array.isArray(mesh.material) ? faded : faded[0]
        }
      }
    }, INSPECTION_DURATION_MS)
    return () => {
      clearTimeout(timer)
      for (const [mesh, material] of restored) mesh.material = material
      for (const material of fades.values()) material.dispose()
    }
  }, [camera, scene, startPoints, items, closing])

  return null
}
