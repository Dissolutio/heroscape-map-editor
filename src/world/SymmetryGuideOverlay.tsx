import { useThree } from '@react-three/fiber'
import { useSnackbar } from 'notistack'
import { useEffect, useMemo, useRef } from 'react'
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
} from 'three'
import {
  getLandHexesBySurface,
  getAllowedSymmetryCentersNear,
  getMissingSymmetryGroups,
  getSymmetryGuideSettingsForMap,
  getSymmetryGuideLineLength,
  type SymmetryCenter,
  type SymmetryGuideSettings,
} from '../data/symmetryGuide'
import { mapTableHexes } from '../data/fitMapToPieces'
import { isPointerReleaseMoved } from '../utils/pointerGesture'
import { cubeToPixel } from '../utils/hex-utils'
import {
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
  HEXGRID_SPACING,
} from '../utils/constants'
import { useResolvedTheme } from '../hooks/useResolvedTheme'
import useBoundStore, {
  cancelSymmetryCenterPick as cancelCenterPick,
} from '../store/store'
import type { CubeCoordinate, HexMap } from '../types'

type Point3 = { x: number; y: number; z: number }
type TriangleGeometryData = {
  vertices: number[]
  indices: number[]
}

const hexKey = ({ q, r }: SymmetryCenter) => `${q}~${r}`

function finishGeometry({ vertices, indices }: TriangleGeometryData) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  return geometry
}

function addQuad(
  data: TriangleGeometryData,
  a: Point3,
  b: Point3,
  c: Point3,
  d: Point3,
) {
  const start = data.vertices.length / 3
  data.vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z)
  data.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
}

function addDashedStrip(
  data: TriangleGeometryData,
  start: Point3,
  end: Point3,
  width: number,
  dashScale = 1,
) {
  const dx = end.x - start.x
  const dz = end.z - start.z
  const length = Math.hypot(dx, dz)
  if (length === 0) return
  const normalX = (-dz / length) * width * 0.5
  const normalZ = (dx / length) * width * 0.5
  const dashLength = HEXGRID_HEX_RADIUS * HEXGRID_SPACING * 0.25 * dashScale
  const gapLength = dashLength * 0.55
  for (
    let distance = 0;
    distance < length;
    distance += dashLength + gapLength
  ) {
    const endDistance = Math.min(distance + dashLength, length)
    const from = distance / length
    const to = endDistance / length
    const x1 = start.x + dx * from
    const z1 = start.z + dz * from
    const x2 = start.x + dx * to
    const z2 = start.z + dz * to
    addQuad(
      data,
      { x: x1 + normalX, y: start.y, z: z1 + normalZ },
      { x: x2 + normalX, y: start.y, z: z2 + normalZ },
      { x: x2 - normalX, y: start.y, z: z2 - normalZ },
      { x: x1 - normalX, y: start.y, z: z1 - normalZ },
    )
  }
}

function getWorldCenter(hex: SymmetryCenter) {
  const pixel = cubeToPixel({
    q: hex.q,
    r: hex.r,
    s: -hex.q - hex.r,
  })
  return {
    x: pixel.x * HEXGRID_SPACING,
    z: pixel.y * HEXGRID_SPACING,
  }
}

function createFillGeometry(hexes: CubeCoordinate[], y: number) {
  const data: TriangleGeometryData = { vertices: [], indices: [] }
  const radius = HEXGRID_HEX_RADIUS * HEXGRID_SPACING
  for (const hex of hexes) {
    const center = getWorldCenter(hex)
    for (let side = 0; side < 6; side++) {
      const firstAngle = Math.PI / 6 + (side * Math.PI) / 3
      const secondAngle = Math.PI / 6 + ((side + 1) * Math.PI) / 3
      const first = {
        x: center.x + Math.cos(firstAngle) * radius,
        y,
        z: center.z + Math.sin(firstAngle) * radius,
      }
      const second = {
        x: center.x + Math.cos(secondAngle) * radius,
        y,
        z: center.z + Math.sin(secondAngle) * radius,
      }
      const start = data.vertices.length / 3
      data.vertices.push(
        center.x,
        y,
        center.z,
        first.x,
        first.y,
        first.z,
        second.x,
        second.y,
        second.z,
      )
      data.indices.push(start, start + 1, start + 2)
    }
  }
  return finishGeometry(data)
}

function createOutlineGeometry(groups: CubeCoordinate[][], y: number) {
  const data: TriangleGeometryData = { vertices: [], indices: [] }
  const radius = HEXGRID_HEX_RADIUS * HEXGRID_SPACING
  const edgeWidth = radius * 0.1
  const directions = [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [0, -1],
    [1, -1],
  ] as const
  for (const group of groups) {
    const groupKeys = new Set(group.map(hexKey))
    for (const hex of group) {
      const worldCenter = getWorldCenter(hex)
      for (let side = 0; side < directions.length; side++) {
        const [dq, dr] = directions[side]
        if (groupKeys.has(`${hex.q + dq}~${hex.r + dr}`)) continue
        const angle = (side * Math.PI) / 3
        const firstAngle = angle - Math.PI / 6
        const secondAngle = angle + Math.PI / 6
        addDashedStrip(
          data,
          {
            x: worldCenter.x + Math.cos(firstAngle) * radius,
            y,
            z: worldCenter.z + Math.sin(firstAngle) * radius,
          },
          {
            x: worldCenter.x + Math.cos(secondAngle) * radius,
            y,
            z: worldCenter.z + Math.sin(secondAngle) * radius,
          },
          edgeWidth,
        )
      }
    }
  }
  return finishGeometry(data)
}

/** The mirror lines, dotted, through the center. */
function createAxisGeometry(
  y: number,
  axisRadius: number,
  center: SymmetryCenter,
  layout: SymmetryGuideSettings['layout'],
) {
  const data: TriangleGeometryData = { vertices: [], indices: [] }
  const width = HEXGRID_HEX_RADIUS * HEXGRID_SPACING * 0.09
  const centerWorld = getWorldCenter(center)
  const axes =
    layout === 'leftRight'
      ? ['vertical']
      : layout === 'topBottom'
        ? ['horizontal']
        : layout === 'bothMirrors'
          ? ['vertical', 'horizontal']
          : []
  for (const axis of axes) {
    addDashedStrip(
      data,
      axis === 'vertical'
        ? {
            x: centerWorld.x,
            y,
            z: centerWorld.z - axisRadius,
          }
        : {
            x: centerWorld.x - axisRadius,
            y,
            z: centerWorld.z,
          },
      axis === 'vertical'
        ? {
            x: centerWorld.x,
            y,
            z: centerWorld.z + axisRadius,
          }
        : {
            x: centerWorld.x + axisRadius,
            y,
            z: centerWorld.z,
          },
      width,
      0.55,
    )
  }
  return finishGeometry(data)
}

export function SymmetryGuideOverlay() {
  const savedGuide = useBoundStore((state) => state.symmetryGuide)
  const hexMap = useBoundStore((state) => state.hexMap)
  const isPickingCenter = useBoundStore(
    (state) => state.isPickingSymmetryCenter,
  )
  const guide = useMemo(
    () => getSymmetryGuideSettingsForMap(savedGuide, hexMap),
    [hexMap, savedGuide],
  )
  if (!guide.isOn && !isPickingCenter) return null
  return <SymmetryGuideOverlayScene guide={guide} hexMap={hexMap} />
}

function SymmetryGuideOverlayScene({
  guide,
  hexMap,
}: {
  guide: SymmetryGuideSettings
  hexMap: HexMap
}) {
  const canvas = useThree((state) => state.gl.domElement)
  const camera = useThree((state) => state.camera)
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const viewingLevel = useBoundStore((state) => state.viewingLevel)
  const cameraMode = useBoundStore((state) => state.cameraMode)
  const is3D = cameraMode !== 'birdsEye'
  const isTakingPicture = useBoundStore((state) => state.isTakingPicture)
  const isPickingCenter = useBoundStore(
    (state) => state.isPickingSymmetryCenter,
  )
  const theme = useResolvedTheme()
  const setCenter = useBoundStore((state) => state.setSymmetryGuideCenter)
  const setPreviewCenter = useBoundStore(
    (state) => state.setSymmetryGuidePreviewCenter,
  )
  const previewCenter = useBoundStore(
    (state) => state.symmetryGuidePreviewCenter,
  )
  const touchDrag = useRef<{
    pointerId: number
    offset: SymmetryCenter
  } | null>(null)
  const { closeSnackbar } = useSnackbar()
  const allowedHexes = useMemo(() => {
    if (hexMap.shape === 'infinite') return undefined
    return new Set(
      [...mapTableHexes(hexMap)].map((id) => {
        const [, q, r] = id.split('~')
        return `${Number(q)}~${Number(r)}`
      }),
    )
  }, [hexMap])
  const landSurfaces = useMemo(
    () =>
      guide.isOn && !isTakingPicture
        ? getLandHexesBySurface(boardHexes, viewingLevel, is3D)
        : [],
    [boardHexes, guide.isOn, is3D, isTakingPicture, viewingLevel],
  )
  const allLandSurfaces = useMemo(
    () =>
      guide.isOn && !isTakingPicture
        ? getLandHexesBySurface(boardHexes, Number.POSITIVE_INFINITY, true)
        : [],
    [boardHexes, guide.isOn, isTakingPicture],
  )
  const effectiveGuide = useMemo(
    () => (previewCenter ? { ...guide, center: previewCenter } : guide),
    [guide, previewCenter],
  )
  const groupsBySurface = useMemo(
    () =>
      guide.isOn && !isTakingPicture
        ? landSurfaces.map(({ level, hexes }) => ({
            level,
            groups: getMissingSymmetryGroups(
              hexes,
              effectiveGuide.layout,
              effectiveGuide.center,
              allowedHexes,
            ),
          }))
        : [],
    [allowedHexes, effectiveGuide, guide.isOn, isTakingPicture, landSurfaces],
  )
  const y = viewingLevel * HEXGRID_HEX_HEIGHT + 0.015
  const centerWorld = getWorldCenter(effectiveGuide.center)
  const outlinedHexes = useMemo(
    () => groupsBySurface.flatMap(({ groups }) => groups.flat()),
    [groupsBySurface],
  )
  const axisRadius = useMemo(() => {
    if (hexMap.shape === 'infinite') {
      return Math.max(
        8,
        getSymmetryGuideLineLength(effectiveGuide.center, [
          ...allLandSurfaces.flatMap(({ hexes }) => hexes),
          ...outlinedHexes,
        ]) *
          Math.sqrt(3) *
          HEXGRID_HEX_RADIUS *
          HEXGRID_SPACING,
      )
    }
    const coords = [...mapTableHexes(hexMap)].map((id) => {
      const [, q, r] = id.split('~').map(Number)
      return { q, r }
    })
    return Math.max(
      4,
      ...coords.map((hex) => {
        const point = getWorldCenter(hex)
        return Math.hypot(point.x - centerWorld.x, point.z - centerWorld.z)
      }),
    )
  }, [
    centerWorld.x,
    centerWorld.z,
    effectiveGuide.center,
    hexMap,
    allLandSurfaces,
    outlinedHexes,
  ])
  const surfaceGeometries = useMemo(
    () =>
      groupsBySurface.map(({ level, groups }) => ({
        level,
        fill: createFillGeometry(
          groups.flat(),
          level * HEXGRID_HEX_HEIGHT + 0.015,
        ),
        outline: createOutlineGeometry(
          groups,
          level * HEXGRID_HEX_HEIGHT + 0.023,
        ),
      })),
    [groupsBySurface],
  )
  const axisGeometry = useMemo(
    () =>
      createAxisGeometry(
        y + 0.02,
        axisRadius,
        effectiveGuide.center,
        effectiveGuide.layout,
      ),
    [axisRadius, effectiveGuide.center, effectiveGuide.layout, y],
  )
  const allowedCenters = useMemo(
    () =>
      isPickingCenter
        ? getAllowedSymmetryCentersNear(effectiveGuide.center, guide.layout)
        : [],
    [effectiveGuide.center, guide.layout, isPickingCenter],
  )
  const centerPickGuide = useRef({
    center: effectiveGuide.center,
    savedCenter: guide.center,
  })
  centerPickGuide.current = {
    center: effectiveGuide.center,
    savedCenter: guide.center,
  }
  // The mirror lines and the center cross land of any color, so they are
  // neutral. The outline is lighter in the dark theme, whose table is green.
  const isDark = theme === 'dark'
  const guideColor = isDark ? '#6ee7a0' : '#15803d'
  const lineColor = isDark ? '#ffffff' : '#20342c'
  const markFill = isDark ? '#20342c' : '#ffffff'

  useEffect(() => {
    if (isPickingCenter && !isTakingPicture) return
    if (isPickingCenter) cancelCenterPick()
    closeSnackbar('symmetry-guide-center')
  }, [closeSnackbar, isPickingCenter, isTakingPicture])

  useEffect(() => {
    if (!isPickingCenter || isTakingPicture) return
    const raycaster = new Raycaster()
    const pointer = new Vector2()
    const planeY = viewingLevel * HEXGRID_HEX_HEIGHT
    const plane = new Plane(new Vector3(0, 1, 0), -planeY)
    const activeTouches = new Set<number>()
    const getMapCoords = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return undefined
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      )
      camera.updateMatrixWorld()
      raycaster.setFromCamera(pointer, camera)
      const point = raycaster.ray.intersectPlane(plane, new Vector3())
      if (!point) return undefined
      const scale = HEXGRID_HEX_RADIUS * HEXGRID_SPACING
      const r = (2 * point.z) / (3 * scale)
      const q = point.x / (Math.sqrt(3) * scale) - r / 2
      return { q, r }
    }
    const isNearCenter = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return false
      const world = centerPickGuide.current.center
      const projected = new Vector3(
        getWorldCenter(world).x,
        planeY + 0.03,
        getWorldCenter(world).z,
      ).project(camera)
      const centerX = rect.left + ((projected.x + 1) * rect.width) / 2
      const centerY = rect.top + ((1 - projected.y) * rect.height) / 2
      return Math.hypot(event.clientX - centerX, event.clientY - centerY) <= 22
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      activeTouches.add(event.pointerId)
      if (activeTouches.size > 1) {
        touchDrag.current = null
        setPreviewCenter(centerPickGuide.current.savedCenter)
        return
      }
      if (!isNearCenter(event)) return
      const point = getMapCoords(event)
      if (!point) return
      const center = centerPickGuide.current.center
      touchDrag.current = {
        pointerId: event.pointerId,
        offset: { q: center.q - point.q, r: center.r - point.r },
      }
    }
    const onPointerMove = (event: PointerEvent) => {
      const drag = touchDrag.current
      if (
        drag &&
        drag.pointerId === event.pointerId &&
        activeTouches.size === 1
      ) {
        const point = getMapCoords(event)
        if (point) {
          setPreviewCenter({
            q: point.q + drag.offset.q,
            r: point.r + drag.offset.r,
          })
        }
        event.preventDefault()
        event.stopImmediatePropagation()
        return
      }
      if (event.pointerType !== 'mouse' || event.buttons !== 0) return
      const point = getMapCoords(event)
      if (point) setPreviewCenter(point)
    }
    const onPointerUp = (event: PointerEvent) => {
      if (
        !useBoundStore.getState().isPickingSymmetryCenter ||
        event.button !== 0
      ) {
        return
      }
      const drag = touchDrag.current
      if (drag?.pointerId === event.pointerId) {
        const point = getMapCoords(event)
        if (point) {
          setPreviewCenter({
            q: point.q + drag.offset.q,
            r: point.r + drag.offset.r,
          })
        }
        const center =
          useBoundStore.getState().symmetryGuidePreviewCenter ??
          centerPickGuide.current.center
        touchDrag.current = null
        activeTouches.delete(event.pointerId)
        setCenter(center, true)
        event.preventDefault()
        return
      }
      activeTouches.delete(event.pointerId)
      if (isPointerReleaseMoved()) return
      const point = getMapCoords(event)
      if (!point) return
      setCenter(point, event.pointerType === 'touch')
      // The click after this release would clear the selection
      const swallowClick = (click: MouseEvent) =>
        click.stopImmediatePropagation()
      window.addEventListener('click', swallowClick, {
        capture: true,
        once: true,
      })
      window.setTimeout(
        () => window.removeEventListener('click', swallowClick, true),
        50,
      )
    }
    const onPointerCancel = (event: PointerEvent) => {
      activeTouches.delete(event.pointerId)
      if (touchDrag.current?.pointerId === event.pointerId) {
        touchDrag.current = null
        setPreviewCenter(centerPickGuide.current.savedCenter)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        !useBoundStore.getState().isPickingSymmetryCenter
      ) {
        return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      cancelCenterPick()
      closeSnackbar('symmetry-guide-center')
    }
    canvas.addEventListener('pointerdown', onPointerDown, true)
    canvas.addEventListener('pointermove', onPointerMove, true)
    canvas.addEventListener('pointerup', onPointerUp, true)
    canvas.addEventListener('pointercancel', onPointerCancel, true)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown, true)
      canvas.removeEventListener('pointermove', onPointerMove, true)
      canvas.removeEventListener('pointerup', onPointerUp, true)
      canvas.removeEventListener('pointercancel', onPointerCancel, true)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [
    camera,
    canvas,
    closeSnackbar,
    isPickingCenter,
    isTakingPicture,
    setPreviewCenter,
    setCenter,
    viewingLevel,
  ])

  useEffect(
    () => () => {
      for (const { fill, outline } of surfaceGeometries) {
        fill.dispose()
        outline.dispose()
      }
      axisGeometry.dispose()
    },
    [axisGeometry, surfaceGeometries],
  )

  if (!guide.isOn || isTakingPicture) return null
  const hexRadius = HEXGRID_HEX_RADIUS * HEXGRID_SPACING
  return (
    <group>
      {surfaceGeometries.map(({ level, fill, outline }, index) => (
        <group key={level}>
          <mesh
            geometry={fill}
            raycast={() => null}
            renderOrder={100 + index * 2}
          >
            <meshBasicMaterial
              color={guideColor}
              transparent
              opacity={0.12}
              depthWrite={false}
              side={DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh
            geometry={outline}
            raycast={() => null}
            renderOrder={101 + index * 2}
          >
            <meshBasicMaterial
              color={guideColor}
              transparent
              opacity={0.95}
              depthWrite={false}
              side={DoubleSide}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
      <mesh geometry={axisGeometry} raycast={() => null} renderOrder={102}>
        <meshBasicMaterial
          color={lineColor}
          transparent
          opacity={0.75}
          depthWrite={false}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>
      {(
        [
          [0.34, lineColor],
          [0.25, markFill],
          [0.1, lineColor],
        ] as const
      ).map(([radius, color], index) => (
        <mesh
          key={radius}
          position={[centerWorld.x, y + 0.03 + index * 0.002, centerWorld.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={() => null}
          renderOrder={104 + index}
        >
          <circleGeometry args={[hexRadius * radius, 24]} />
          <meshBasicMaterial color={color} transparent toneMapped={false} />
        </mesh>
      ))}
      {allowedCenters.map((center) => {
        const point = getWorldCenter(center)
        return (
          <mesh
            key={`${center.q}~${center.r}`}
            position={[point.x, y + 0.028, point.z]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={() => null}
            renderOrder={103}
          >
            <circleGeometry args={[hexRadius * 0.09, 12]} />
            <meshBasicMaterial
              color={lineColor}
              transparent
              opacity={0.45}
              toneMapped={false}
            />
          </mesh>
        )
      })}
    </group>
  )
}
