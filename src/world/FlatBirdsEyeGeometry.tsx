import type { ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  Plane,
  Vector3,
} from 'three'
import {
  partitionFlatBirdsEyePieces,
  type FlatBirdsEyeInstanceState,
} from '../data/flatBirdsEye'
import { worldToCube } from '../data/dragMove'
import { getTableHex } from '../data/tableHex'
import usePieceHoverState from '../hooks/usePieceHoverState'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import {
  type FlatTileLabel,
  getFlatTileArtworkLabels,
  getFlatTileRecipe,
  getFlatTileTransform,
} from '../flat-tiles/converter'
import {
  PICK_PEN_MODE,
  SELECT_PEN_MODE,
  type BoardHex,
  type BoardHexes,
  type BoardPiece,
} from '../types'
import { HEXGRID_HEX_HEIGHT, HEXGRID_HEX_RADIUS } from '../utils/constants'
import { createEmptyBoardHex } from '../utils/hex-gen'
import { getBoardHex3DCoords } from '../utils/map-utils'
import useBoundStore from '../store/store'
import {
  expandFlatTriangleForTouch,
  getFlatGeometryMinimumWidth,
  getBirdsEyeIntersectionPieceUID,
  getFlatTileClickHex,
  shouldIgnoreBirdsEyeTouchHit,
} from './birdsEyePicking'
import { FlatLabelMesh } from './FlatLabelMesh'
import { MapBoardPiece3D } from './MapBoardPiece3D'
import { pressPieceForDrag, reportDragTargetHex } from './drag/dragController'

const FLAT_GEOMETRY_CHUNK_SIZE = 128
const FLAT_TOUCH_TARGET_WIDTH = HEXGRID_HEX_RADIUS * 1.35
const touchShapeCache = new WeakMap<BufferGeometry, number>()
const placementPlane = new Plane(new Vector3(0, 1, 0), 0)
const placementPlanePoint = new Vector3()
const materials: Record<BirdsEyeVisibility, MeshBasicMaterial> = {
  current: new MeshBasicMaterial({
    side: DoubleSide,
    toneMapped: false,
    vertexColors: true,
  }),
  lower: makeLowerMaterial(),
  ghost: new MeshBasicMaterial({
    side: DoubleSide,
    toneMapped: false,
    vertexColors: true,
  }),
  hidden: new MeshBasicMaterial({
    side: DoubleSide,
    toneMapped: false,
    vertexColors: true,
  }),
}
const touchMaterial = new MeshBasicMaterial({
  side: DoubleSide,
  colorWrite: false,
  depthWrite: false,
})

type Props = {
  boardHexes: BoardHexes
  pickBoardHexes?: BoardHexes
  pieces: BoardPiece[]
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
  hiddenPieceUIDs: ReadonlySet<string>
  isShowStartZones: boolean
  isShowGlyphs: boolean
  onPointerUpPaintPiece: (
    event: ThreeEvent<PointerEvent>,
    hex: BoardHex,
  ) => void
}

type FaceRange = {
  instance: FlatBirdsEyeInstanceState
  colorSpans: Array<{ start: number; end: number; color: string }>
}

const transformCache = new WeakMap<
  BoardPiece,
  ReturnType<typeof getFlatTileTransform>
>()
const pickIndexCache = new WeakMap<
  BoardHexes,
  {
    hexesByCell: Map<string, BoardHex[]>
    hexesByUID: Map<string, BoardHex[]>
  }
>()

function getPieceTransform(piece: BoardPiece, boardHexes: BoardHexes) {
  let transform = transformCache.get(piece)
  if (!transform) {
    transform = getFlatTileTransform({
      inventoryID: piece.inventoryID,
      rotation: piece.rotation,
      pieceCoords: piece.pieceCoords,
      altitude: piece.altitude,
      boardHexes,
    })
    transformCache.set(piece, transform)
  }
  return transform
}

function getPickIndex(boardHexes: BoardHexes) {
  let index = pickIndexCache.get(boardHexes)
  if (!index) {
    const hexesByCell = new Map<string, BoardHex[]>()
    const hexesByUID = new Map<string, BoardHex[]>()
    for (const hex of Object.values(boardHexes)) {
      const cellKey = `${hex.q},${hex.r}`
      const cell = hexesByCell.get(cellKey)
      if (cell) cell.push(hex)
      else hexesByCell.set(cellKey, [hex])
      if (!hex.boardPieceUID) continue
      const pieceHexes = hexesByUID.get(hex.boardPieceUID)
      if (pieceHexes) pieceHexes.push(hex)
      else hexesByUID.set(hex.boardPieceUID, [hex])
    }
    index = { hexesByCell, hexesByUID }
    pickIndexCache.set(boardHexes, index)
  }
  return index
}

function makeLowerMaterial() {
  const material = new MeshBasicMaterial({
    side: DoubleSide,
    toneMapped: false,
    vertexColors: true,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vFlatWorldPosition;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFlatWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vFlatWorldPosition;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float flatHatch = 1.0 - smoothstep(
          0.04,
          0.12,
          abs(fract((vFlatWorldPosition.x + vFlatWorldPosition.z) * 5.0) - 0.5)
        );
        diffuseColor.rgb = mix(
          diffuseColor.rgb,
          diffuseColor.rgb * 0.48,
          flatHatch * 0.55
        );`,
      )
  }
  material.customProgramCacheKey = () => 'flat-birds-eye-lower-hatch'
  return material
}

function buildInstanceStates(
  pieces: readonly BoardPiece[],
  boardHexes: BoardHexes,
) {
  return pieces.map((piece) => ({
    uid: piece.uid,
    inventoryID: piece.inventoryID,
    piece,
    transform: getPieceTransform(piece, boardHexes),
    color: '#ffffff',
  }))
}

function getTouchPadding(geometry: BufferGeometry) {
  const cached = touchShapeCache.get(geometry)
  if (cached !== undefined) return cached
  const padding = Math.max(
    0,
    (FLAT_TOUCH_TARGET_WIDTH - getFlatGeometryMinimumWidth([geometry])) / 2,
  )
  touchShapeCache.set(geometry, padding)
  return padding
}

function buildChunkGeometry(
  instances: readonly FlatBirdsEyeInstanceState[],
  showColorBorders: boolean,
) {
  const positions: number[] = []
  const colors: number[] = []
  const vertexUIDs: string[] = []
  const touchPositions: number[] = []
  const touchVertexUIDs: string[] = []
  const faceRanges: FaceRange[] = []
  for (const instance of instances) {
    const recipe = getFlatTileRecipe(instance.inventoryID, showColorBorders)
    if (!recipe) continue
    const colorSpans: FaceRange['colorSpans'] = []
    const appendGeometry = (
      geometry: BufferGeometry | undefined,
      baseColor: string,
      yOffset: number,
      rotatesWithPiece: boolean,
      padForTouch = false,
    ) => {
      if (!geometry) return
      const padding = padForTouch ? getTouchPadding(geometry) : 0
      const start = positions.length / 3
      const position = geometry.getAttribute('position')
      const index = geometry.getIndex()
      const rotationY = rotatesWithPiece ? instance.transform.rotationY : 0
      const cos = Math.cos(rotationY)
      const sin = Math.sin(rotationY)
      const tileColor = new Color(baseColor)
      const getVertex = (vertexIndex: number) => {
        const x = position.getX(vertexIndex)
        const z = position.getZ(vertexIndex)
        return [
          instance.transform.position[0] + x * cos + z * sin,
          instance.transform.position[1] + position.getY(vertexIndex) + yOffset,
          instance.transform.position[2] - x * sin + z * cos,
        ]
      }
      const vertexCount = index?.count ?? position.count
      for (let vertex = 0; vertex < vertexCount; vertex += 3) {
        const triangle: number[] = []
        for (let corner = 0; corner < 3; corner += 1) {
          const vertexIndex = index
            ? index.getX(vertex + corner)
            : vertex + corner
          const point = getVertex(vertexIndex)
          triangle.push(...point)
          positions.push(...point)
          colors.push(tileColor.r, tileColor.g, tileColor.b)
          vertexUIDs.push(instance.uid)
        }
        if (padding > 0) {
          const expanded = expandFlatTriangleForTouch(triangle, padding)
          for (let index = 0; index < expanded.length; index += 3) {
            touchPositions.push(
              expanded[index],
              expanded[index + 1],
              expanded[index + 2],
            )
            touchVertexUIDs.push(instance.uid)
          }
        }
      }
      const end = positions.length / 3
      if (end > start) colorSpans.push({ start, end, color: baseColor })
    }

    appendGeometry(recipe.fillGeometry, recipe.fillColor, 0.006, true)
    appendGeometry(recipe.borderGeometry, recipe.borderColor, 0.008, true)
    for (const decoration of recipe.decorations) {
      appendGeometry(
        decoration.geometry,
        decoration.color,
        0.01,
        decoration.rotatesWithPiece !== false,
        true,
      )
    }
    if (colorSpans.length > 0) faceRanges.push({ instance, colorSpans })
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const touchGeometry = new BufferGeometry()
  touchGeometry.setAttribute(
    'position',
    new Float32BufferAttribute(touchPositions, 3),
  )
  touchGeometry.computeVertexNormals()
  return { geometry, touchGeometry, faceRanges, vertexUIDs, touchVertexUIDs }
}

function FlatTileLabels({
  instances,
  visibility,
}: {
  instances: readonly FlatBirdsEyeInstanceState[]
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
}) {
  const labels = useMemo(
    () =>
      instances.flatMap(({ piece, transform }) =>
        getFlatTileArtworkLabels(piece.inventoryID, piece.rotation).map(
          (label): FlatTileLabel => ({
            ...label,
            position: [
              transform.position[0] + label.position[0],
              transform.position[1] + label.position[1] + 0.035,
              transform.position[2] + label.position[2],
            ],
          }),
        ),
      ),
    [instances],
  )
  return (
    <FlatLabelMesh
      labels={labels}
      userData={{ birdsEyeVisibility: visibility }}
    />
  )
}

function FlatTileChunk({
  pieces,
  boardHexes,
  pickBoardHexes = boardHexes,
  visibility,
  onPointerUpPaintPiece,
}: {
  pieces: BoardPiece[]
  boardHexes: BoardHexes
  pickBoardHexes?: BoardHexes
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
  onPointerUpPaintPiece: Props['onPointerUpPaintPiece']
}) {
  const showColorBorders = useBoundStore(
    (state) => state.isShowBirdsEyeColorBorders,
  )
  const penMode = useBoundStore((state) => state.penMode)
  const {
    onPointerEnter,
    onPointerMove: onHoverPointerMove,
    onPointerOut,
  } = usePieceHoverState({ trackIsHovered: false })
  const activeUID = useRef<string | null>(null)
  const boardHexesRef = useRef(boardHexes)
  boardHexesRef.current = boardHexes
  const { hexesByCell, hexesByUID } = useMemo(
    () => getPickIndex(pickBoardHexes),
    [pickBoardHexes],
  )
  const getHitHex = (
    uid: string,
    event: ThreeEvent<PointerEvent>,
    allowPieceFallback = true,
    usePlacementPlane = false,
  ) => {
    const state = useBoundStore.getState()
    let point = event.point
    if (usePlacementPlane && state.cameraMode === 'birdsEye') {
      placementPlane.constant = -state.viewingLevel * HEXGRID_HEX_HEIGHT
      point =
        event.ray.intersectPlane(placementPlane, placementPlanePoint) ??
        event.point
    }
    const cube = worldToCube(point.x, point.z)
    const candidates = hexesByCell.get(`${cube.q},${cube.r}`) ?? []
    let closest: BoardHex | undefined
    let closestDistance = Number.POSITIVE_INFINITY
    for (const hex of candidates) {
      const distance = Math.abs(getBoardHex3DCoords(hex).y - point.y)
      if (distance < closestDistance) {
        closest = hex
        closestDistance = distance
      }
    }
    if (closest) return closest
    if (state.hexMap.shape === 'infinite') {
      return (
        getTableHex(state.hexMap, state.boardHexes, cube) ??
        createEmptyBoardHex(cube)
      )
    }
    if (!allowPieceFallback) return undefined
    return hexesByUID.get(uid)?.reduce<BoardHex | undefined>((best, hex) => {
      if (!best) return hex
      return Math.abs(getBoardHex3DCoords(hex).y - event.point.y) <
        Math.abs(getBoardHex3DCoords(best).y - event.point.y)
        ? hex
        : best
    }, undefined)
  }
  const enterPiece = (event: ThreeEvent<PointerEvent>, uid: string) => {
    const hex = getHitHex(uid, event)
    if (!hex) return
    activeUID.current = uid
    onPointerEnter(event, { ...hex, boardPieceUID: uid })
  }
  const ignoreMouseTouchPadding = (event: ThreeEvent<PointerEvent>) => {
    if (!shouldIgnoreBirdsEyeTouchHit(event, event.nativeEvent.pointerType)) {
      return false
    }
    event.stopPropagation()
    return true
  }
  const handlePointerEnter = (event: ThreeEvent<PointerEvent>) => {
    if (ignoreMouseTouchPadding(event)) return
    const uid = getBirdsEyeIntersectionPieceUID(event)
    if (uid) enterPiece(event, uid)
  }
  const handlePointerLeave = (event: ThreeEvent<PointerEvent>) => {
    activeUID.current = null
    onPointerOut(event)
  }
  const handlePointerMove = (event: ThreeEvent<PointerEvent>) => {
    if (ignoreMouseTouchPadding(event)) return
    const uid = getBirdsEyeIntersectionPieceUID(event)
    if (!uid) return
    if (activeUID.current !== uid) enterPiece(event, uid)
    const hex = getHitHex(uid, event)
    if (hex) {
      onHoverPointerMove(event, hex)
      if (
        reportDragTargetHex(
          hex,
          uid,
          { x: event.point.x, z: event.point.z },
          {
            x: event.nativeEvent.clientX,
            y: event.nativeEvent.clientY,
          },
        )
      ) {
        event.stopPropagation()
      }
    }
  }
  const handlePointerDown = (event: ThreeEvent<PointerEvent>) => {
    if (ignoreMouseTouchPadding(event)) return
    const uid = getBirdsEyeIntersectionPieceUID(event)
    if (uid) pressPieceForDrag(event, uid, getHitHex(uid, event))
  }
  const handlePointerUp = (event: ThreeEvent<PointerEvent>) => {
    if (ignoreMouseTouchPadding(event)) return
    const uid = getBirdsEyeIntersectionPieceUID(event)
    if (!uid) return
    const isPieceHit = penMode === SELECT_PEN_MODE || penMode === PICK_PEN_MODE
    const hex = getHitHex(uid, event, isPieceHit, !isPieceHit)
    if (!hex) return
    onPointerUpPaintPiece(event, getFlatTileClickHex(hex, uid, isPieceHit))
  }
  const pointerHandlers = {
    onPointerEnter: handlePointerEnter,
    onPointerLeave: handlePointerLeave,
    onPointerMove: handlePointerMove,
    onPointerDown: handlePointerDown,
    onPointerUp: handlePointerUp,
  }
  const instances = useMemo(
    () => buildInstanceStates(pieces, boardHexesRef.current),
    [pieces],
  )
  const renderData = useMemo(
    () => buildChunkGeometry(instances, showColorBorders),
    [instances, showColorBorders],
  )
  useLayoutEffect(
    () => () => {
      renderData.geometry.dispose()
      renderData.touchGeometry.dispose()
    },
    [renderData.geometry, renderData.touchGeometry],
  )

  if (renderData.faceRanges.length === 0) return null

  return (
    <>
      <mesh
        geometry={renderData.geometry}
        material={materials[visibility]}
        frustumCulled={false}
        dispose={null}
        {...pointerHandlers}
        userData={{
          birdsEyeVisibility: visibility,
          flatTileHitZone: 'drawn',
          flatTileVertexUIDs: renderData.vertexUIDs,
          flatTilePieceUIDs: renderData.faceRanges.map(
            ({ instance }) => instance.uid,
          ),
          flatTilePieceStyles: renderData.faceRanges.map(({ instance }) => ({
            uid: instance.uid,
            color: instance.color,
          })),
        }}
      />
      {renderData.touchVertexUIDs.length > 0 && (
        <mesh
          geometry={renderData.touchGeometry}
          material={touchMaterial}
          frustumCulled={false}
          dispose={null}
          {...pointerHandlers}
          userData={{
            birdsEyeVisibility: visibility,
            flatTileHitZone: 'touch',
            flatTileVertexUIDs: renderData.touchVertexUIDs,
          }}
        />
      )}
      <FlatTileLabels instances={instances} visibility={visibility} />
    </>
  )
}

export function FlatBirdsEyeGeometry(props: Props) {
  const partitioned = useMemo(
    () =>
      partitionFlatBirdsEyePieces(
        props.pieces,
        new Map(props.pieces.map((piece) => [piece.uid, props.visibility])),
        props.hiddenPieceUIDs,
        props.isShowStartZones,
        props.isShowGlyphs,
      ),
    [
      props.pieces,
      props.visibility,
      props.hiddenPieceUIDs,
      props.isShowStartZones,
      props.isShowGlyphs,
    ],
  )
  const renderableUIDs = useMemo(
    () =>
      new Set(
        partitioned.batches.flatMap(({ pieces }) =>
          pieces.map((piece) => piece.uid),
        ),
      ),
    [partitioned.batches],
  )
  const previousChunks = useRef<BoardPiece[][]>([])
  const chunks = useMemo(() => {
    const previous = previousChunks.current
    const result: BoardPiece[][] = []
    let current: BoardPiece[] = []
    for (const piece of props.pieces) {
      if (!renderableUIDs.has(piece.uid)) continue
      current.push(piece)
      if (current.length === FLAT_GEOMETRY_CHUNK_SIZE) {
        result.push(current)
        current = []
      }
    }
    if (current.length > 0) result.push(current)
    return result.map((chunk, index) => {
      const previousChunk = previous[index]
      return previousChunk &&
        previousChunk.length === chunk.length &&
        previousChunk.every((piece, pieceIndex) => piece === chunk[pieceIndex])
        ? previousChunk
        : chunk
    })
  }, [props.pieces, renderableUIDs])
  useLayoutEffect(() => {
    previousChunks.current = chunks
  }, [chunks])

  return (
    <>
      {chunks.map((pieces, index) => (
        <FlatTileChunk
          key={`${props.visibility}-${index}`}
          pieces={pieces}
          boardHexes={props.boardHexes}
          pickBoardHexes={props.pickBoardHexes}
          visibility={props.visibility}
          onPointerUpPaintPiece={props.onPointerUpPaintPiece}
        />
      ))}
      {partitioned.fallback.map((piece) => (
        <group key={piece.uid} userData={{ boardPieceUID: piece.uid }}>
          <MapBoardPiece3D
            bp={piece}
            forceVisible
            onPointerUpPaintPiece={props.onPointerUpPaintPiece}
          />
        </group>
      ))}
    </>
  )
}
