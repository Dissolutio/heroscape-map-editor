import type { ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  SRGBColorSpace,
  Texture,
} from 'three'
import {
  getChangedFlatBirdsEyeInstanceUIDs,
  getFlatBirdsEyeLabelYaw,
  getFlatBirdsEyePieceColor,
  partitionFlatBirdsEyePieces,
  type FlatBirdsEyeInstanceState,
} from '../data/flatBirdsEye'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import { worldToCube } from '../data/dragMove'
import { piecesSoFar } from '../data/pieces'
import { isPortPillarID } from '../data/portPieces'
import {
  getFlatTileArtworkLabels,
  getFlatTileRecipe,
  getFlatTileTransform,
} from '../flat-tiles/converter'
import type { BoardHex, BoardHexes, BoardPiece } from '../types'
import { genBoardHexID } from '../utils/map-utils'
import { reportObjectiveMarkerDragTarget } from './drag/objectiveMarkerDragController'
import {
  isDragging,
  pressPieceForDrag,
  reportDragTargetHex,
} from './drag/dragController'
import useBoundStore from '../store/store'
import { MapBoardPiece3D } from './MapBoardPiece3D'

const FLAT_GEOMETRY_CHUNK_SIZE = 128
const DESTRUCTIVE = new Color('#f44336')
const WARNING = new Color('#ffa726')
const SELECTED = new Color('#fff59d')
const HOVERED = new Color('#fff176')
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

type Props = {
  boardHexes: BoardHexes
  pieces: BoardPiece[]
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
  hiddenPieceUIDs: ReadonlySet<string>
  unsupportedUIDSet: ReadonlySet<string>
  dragUIDSet: ReadonlySet<string>
  isShowStartZones: boolean
  isShowGlyphs: boolean
  onPointerUpPaintPiece: (
    event: ThreeEvent<PointerEvent>,
    hex: BoardHex,
  ) => void
}

type FaceRange = {
  start: number
  end: number
  instance: FlatBirdsEyeInstanceState
}

const transformCache = new WeakMap<
  BoardPiece,
  ReturnType<typeof getFlatTileTransform>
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

function getTint(color: string) {
  if (color === '#f44336') return DESTRUCTIVE
  if (color === '#ffa726') return WARNING
  if (color === '#fff59d') return SELECTED
  if (color === '#fff176') return HOVERED
  return undefined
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

function buildChunkGeometry(instances: readonly FlatBirdsEyeInstanceState[]) {
  const positions: number[] = []
  const colors: number[] = []
  const faceRanges: FaceRange[] = []
  for (const instance of instances) {
    const recipe = getFlatTileRecipe(instance.inventoryID)
    if (!recipe) continue
    const start = positions.length / 9
    const baseTint = getTint(instance.color)
    const appendGeometry = (
      geometry: BufferGeometry | undefined,
      baseColor: string,
      yOffset: number,
      rotatesWithPiece: boolean,
    ) => {
      if (!geometry) return
      const position = geometry.getAttribute('position')
      const index = geometry.getIndex()
      const rotationY = rotatesWithPiece ? instance.transform.rotationY : 0
      const cos = Math.cos(rotationY)
      const sin = Math.sin(rotationY)
      const tileColor = new Color(baseColor)
      if (baseTint) tileColor.lerp(baseTint, 0.68)
      const appendVertex = (vertexIndex: number) => {
        const x = position.getX(vertexIndex)
        const z = position.getZ(vertexIndex)
        positions.push(
          instance.transform.position[0] + x * cos + z * sin,
          instance.transform.position[1] + position.getY(vertexIndex) + yOffset,
          instance.transform.position[2] - x * sin + z * cos,
        )
        colors.push(tileColor.r, tileColor.g, tileColor.b)
      }
      if (index) {
        for (let vertex = 0; vertex < index.count; vertex += 1) {
          appendVertex(index.getX(vertex))
        }
      } else {
        for (let vertex = 0; vertex < position.count; vertex += 1) {
          appendVertex(vertex)
        }
      }
    }

    appendGeometry(recipe.fillGeometry, recipe.fillColor, 0.006, true)
    appendGeometry(recipe.borderGeometry, recipe.borderColor, 0.008, true)
    for (const decoration of recipe.decorations) {
      appendGeometry(
        decoration.geometry,
        decoration.color,
        0.01,
        decoration.rotatesWithPiece !== false,
      )
    }
    const end = positions.length / 9
    if (end > start) faceRanges.push({ start, end, instance })
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return { geometry, faceRanges }
}

function getInstanceForFace(
  faceIndex: number | null | undefined,
  ranges: FaceRange[],
) {
  if (faceIndex == null) return undefined
  return ranges.find(({ start, end }) => faceIndex >= start && faceIndex < end)
    ?.instance
}

function makeLabelBatch(instances: readonly FlatBirdsEyeInstanceState[]) {
  if (typeof document === 'undefined') return undefined
  const labels = instances.flatMap(({ piece, transform }) => {
    return getFlatTileArtworkLabels(piece.inventoryID, piece.rotation).map(
      (label) => ({
        text: label.text,
        position: [
          transform.position[0] + label.position[0],
          transform.position[1] + label.position[1] + 0.035,
          transform.position[2] + label.position[2],
        ] as const,
      }),
    )
  })
  if (labels.length === 0) return undefined

  const texts = [...new Set(labels.map(({ text }) => text))]
  const cellWidth = 128
  const cellHeight = 48
  const columns = 8
  const rows = Math.ceil(texts.length / columns)
  const canvas = document.createElement('canvas')
  canvas.width = columns * cellWidth
  canvas.height = rows * cellHeight
  const context = canvas.getContext('2d')
  if (!context) return undefined
  context.font = 'bold 24px sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const atlas = new Map<string, number>()
  texts.forEach((text, index) => {
    atlas.set(text, index)
    const x = (index % columns) * cellWidth
    const y = Math.floor(index / columns) * cellHeight
    context.lineWidth = 6
    context.strokeStyle = '#ffffff'
    context.fillStyle = '#111111'
    context.strokeText(
      text,
      x + cellWidth / 2,
      y + cellHeight / 2,
      cellWidth - 8,
    )
    context.fillText(text, x + cellWidth / 2, y + cellHeight / 2, cellWidth - 8)
  })
  const texture = new Texture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true

  const positions: number[] = []
  const uvs: number[] = []
  const centers: number[] = []
  for (const label of labels) {
    const index = atlas.get(label.text) ?? 0
    const column = index % columns
    const row = Math.floor(index / columns)
    const u0 = (column * cellWidth) / canvas.width
    const u1 = ((column + 1) * cellWidth) / canvas.width
    const v0 = (row * cellHeight) / canvas.height
    const v1 = ((row + 1) * cellHeight) / canvas.height
    const width = Math.min(1.1, Math.max(0.2, label.text.length * 0.105))
    const height = 0.14
    const [x, y, z] = label.position
    centers.push(x, y, z, x, y, z, x, y, z, x, y, z, x, y, z, x, y, z)
    positions.push(
      x - width / 2,
      y,
      z - height / 2,
      x + width / 2,
      y,
      z - height / 2,
      x + width / 2,
      y,
      z + height / 2,
      x - width / 2,
      y,
      z - height / 2,
      x + width / 2,
      y,
      z + height / 2,
      x - width / 2,
      y,
      z + height / 2,
    )
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setAttribute(
    'flatLabelCenter',
    new Float32BufferAttribute(centers, 3),
  )
  return { geometry, texture }
}

function FlatTileLabels({
  instances,
  visibility,
}: {
  instances: readonly FlatBirdsEyeInstanceState[]
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
}) {
  const labelBatch = useMemo(() => makeLabelBatch(instances), [instances])
  const labelYaw = useRef({ value: 0 })
  const material = useMemo(() => {
    if (!labelBatch) return undefined
    const nextMaterial = new MeshBasicMaterial({
      map: labelBatch.texture,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    })
    nextMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uFlatLabelYaw = labelYaw.current
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 flatLabelCenter;\nuniform float uFlatLabelYaw;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
              vec3 flatLabelOffset = transformed - flatLabelCenter;
              float flatLabelCos = cos(uFlatLabelYaw);
              float flatLabelSin = sin(uFlatLabelYaw);
              transformed = flatLabelCenter + vec3(
                flatLabelOffset.x * flatLabelCos + flatLabelOffset.z * flatLabelSin,
                flatLabelOffset.y,
                -flatLabelOffset.x * flatLabelSin + flatLabelOffset.z * flatLabelCos
              );`,
        )
    }
    nextMaterial.customProgramCacheKey = () =>
      'flat-birds-eye-label-screen-upright'
    return nextMaterial
  }, [labelBatch])

  useFrame(({ camera }) => {
    const cameraRight = camera.matrixWorld.elements
    labelYaw.current.value = getFlatBirdsEyeLabelYaw(
      cameraRight[0],
      cameraRight[2],
    )
  })

  useLayoutEffect(
    () => () => {
      labelBatch?.geometry.dispose()
      labelBatch?.texture.dispose()
      material?.dispose()
    },
    [labelBatch, material],
  )
  if (!labelBatch || !material) return null
  return (
    <mesh
      geometry={labelBatch.geometry}
      material={material}
      raycast={() => undefined}
      frustumCulled={false}
      renderOrder={12}
      userData={{ birdsEyeVisibility: visibility }}
      dispose={null}
    />
  )
}

function FlatTileChunk({
  pieces,
  boardHexes,
  visibility,
  selectedUIDs,
  hoveredUID,
  conflictedUIDs,
  unsupportedUIDSet,
  onPointerUpPaintPiece,
}: {
  pieces: BoardPiece[]
  boardHexes: BoardHexes
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
  selectedUIDs: ReadonlySet<string>
  hoveredUID: string
  conflictedUIDs: ReadonlySet<string>
  unsupportedUIDSet: ReadonlySet<string>
  onPointerUpPaintPiece: Props['onPointerUpPaintPiece']
}) {
  const boardHexesRef = useRef(boardHexes)
  boardHexesRef.current = boardHexes
  const instances = useMemo(
    () => buildInstanceStates(pieces, boardHexesRef.current),
    [pieces],
  )
  const styledInstances = useMemo(
    () =>
      instances.map((instance) => ({
        ...instance,
        color: getFlatBirdsEyePieceColor(
          instance.uid,
          selectedUIDs,
          hoveredUID,
          conflictedUIDs,
          unsupportedUIDSet,
        ),
      })),
    [instances, selectedUIDs, hoveredUID, conflictedUIDs, unsupportedUIDSet],
  )
  const previous = useRef(styledInstances)
  const [renderData, setRenderData] = useState(() =>
    buildChunkGeometry(styledInstances),
  )

  useLayoutEffect(() => {
    const changed = getChangedFlatBirdsEyeInstanceUIDs(
      previous.current,
      styledInstances,
    )
    previous.current = styledInstances
    if (changed.size === 0) return
    setRenderData(buildChunkGeometry(styledInstances))
  }, [styledInstances])

  useLayoutEffect(
    () => () => renderData.geometry.dispose(),
    [renderData.geometry],
  )

  if (renderData.faceRanges.length === 0) return null

  const onPointerDown = (event: ThreeEvent<PointerEvent>) => {
    const instance = getInstanceForFace(event.faceIndex, renderData.faceRanges)
    if (instance) pressPieceForDrag(event, instance.uid)
  }
  const onPointerMove = (event: ThreeEvent<PointerEvent>) => {
    if (event.intersections[0]?.eventObject !== event.eventObject) return
    event.stopPropagation()
    const instance = getInstanceForFace(event.faceIndex, renderData.faceRanges)
    if (!instance) return
    const state = useBoundStore.getState()
    if (state.hoveredPieceID !== instance.uid) {
      state.toggleHoveredPieceID(instance.uid)
    }
    const { piece } = instance
    const support = isPortPillarID(piece.inventoryID)
      ? ({
          ...piece.pieceCoords,
          altitude: piece.altitude,
          boardPieceUID: piece.uid,
          inventoryID: piece.inventoryID,
          pieceID: '',
          pieceRotation: piece.rotation,
          terrain: piecesSoFar[piece.inventoryID]?.terrain ?? 'unknown',
        } as BoardHex)
      : boardHexes[
          genBoardHexID({ ...piece.pieceCoords, altitude: piece.altitude })
        ]
    if (support) {
      const coords = worldToCube(event.point.x, event.point.z)
      const targetHex = boardHexes[
        genBoardHexID({ ...coords, altitude: support.altitude })
      ] ?? { ...support, ...coords }
      if (reportObjectiveMarkerDragTarget(targetHex, event)) return
    }
    if (isDragging()) {
      reportDragTargetHex(
        support,
        piece.uid,
        { x: event.point.x, z: event.point.z },
        { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY },
      )
    }
  }
  const onPointerUp = (event: ThreeEvent<PointerEvent>) => {
    const instance = getInstanceForFace(event.faceIndex, renderData.faceRanges)
    if (!instance) return
    const coords = worldToCube(event.point.x, event.point.z)
    const candidates = Object.values(boardHexes).filter(
      (hex) => hex.q === coords.q && hex.r === coords.r,
    )
    const sourceHex =
      candidates.find((hex) => hex.boardPieceUID === instance.uid) ??
      candidates[0] ??
      Object.values(boardHexes).find(
        (hex) => hex.boardPieceUID === instance.uid,
      )
    const hitHex: BoardHex = {
      ...(sourceHex ?? {
        altitude: instance.piece.altitude,
        id: genBoardHexID({
          ...coords,
          altitude: instance.piece.altitude,
        }),
        pieceID: '',
        terrain: piecesSoFar[instance.inventoryID]?.terrain ?? 'unknown',
        pieceRotation: instance.piece.rotation,
      }),
      ...coords,
      id: genBoardHexID({
        ...coords,
        altitude: sourceHex?.altitude ?? instance.piece.altitude,
      }),
      boardPieceUID: instance.uid,
      inventoryID: instance.inventoryID,
      pieceRotation: instance.piece.rotation,
    }
    onPointerUpPaintPiece(event, hitHex)
  }
  const onPointerOver = (event: ThreeEvent<PointerEvent>) => {
    if (event.intersections[0]?.eventObject !== event.eventObject) return
    event.stopPropagation()
    const instance = getInstanceForFace(event.faceIndex, renderData.faceRanges)
    if (instance) useBoundStore.getState().toggleHoveredPieceID(instance.uid)
  }
  const onPointerOut = () => {
    const state = useBoundStore.getState()
    if (
      renderData.faceRanges.some(
        ({ instance }) => instance.uid === state.hoveredPieceID,
      )
    ) {
      state.toggleHoveredPieceID('')
    }
  }

  return (
    <>
      <mesh
        geometry={renderData.geometry}
        material={materials[visibility]}
        frustumCulled={false}
        dispose={null}
        userData={{
          birdsEyeVisibility: visibility,
          flatTilePieceUIDs: renderData.faceRanges.map(
            ({ instance }) => instance.uid,
          ),
          flatTilePieceStyles: renderData.faceRanges.map(({ instance }) => ({
            uid: instance.uid,
            color: instance.color,
          })),
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerOver={onPointerOver}
        onPointerOut={onPointerOut}
      />
      <FlatTileLabels instances={instances} visibility={visibility} />
    </>
  )
}

export function FlatBirdsEyeGeometry(props: Props) {
  const selectedPieceIDs = useBoundStore((state) => state.selectedPieceIDs)
  const hoveredPieceID = useBoundStore((state) => state.hoveredPieceID)
  const conflictedPieceUIDs = useBoundStore(
    (state) => state.conflictedPieceUIDs,
  )
  const selectedUIDs = useMemo(
    () => new Set(selectedPieceIDs),
    [selectedPieceIDs],
  )
  const conflictedUIDs = useMemo(
    () => new Set(conflictedPieceUIDs),
    [conflictedPieceUIDs],
  )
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
          visibility={props.visibility}
          selectedUIDs={selectedUIDs}
          hoveredUID={hoveredPieceID}
          conflictedUIDs={conflictedUIDs}
          unsupportedUIDSet={props.unsupportedUIDSet}
          onPointerUpPaintPiece={props.onPointerUpPaintPiece}
        />
      ))}
      {partitioned.fallback.map((piece) => (
        <MapBoardPiece3D
          key={piece.uid}
          bp={piece}
          forceVisible
          isUnsupported={
            props.unsupportedUIDSet.has(piece.uid) &&
            !props.dragUIDSet.has(piece.uid)
          }
          onPointerUpPaintPiece={props.onPointerUpPaintPiece}
        />
      ))}
    </>
  )
}
