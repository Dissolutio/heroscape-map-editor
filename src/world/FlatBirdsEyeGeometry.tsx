import type { ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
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
  updateFlatBirdsEyeColorAttribute,
  getChangedFlatBirdsEyeInstanceUIDs,
  getFlatBirdsEyeLabelFontSize,
  getFlatBirdsEyeLabelYaw,
  getFlatBirdsEyePieceColor,
  partitionFlatBirdsEyePieces,
  type FlatBirdsEyeInstanceState,
} from '../data/flatBirdsEye'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import {
  getFlatTileArtworkLabels,
  getFlatTileRecipe,
  getFlatTileTransform,
} from '../flat-tiles/converter'
import type { BoardHex, BoardHexes, BoardPiece } from '../types'
import useBoundStore from '../store/store'
import { HEXGRID_HEX_RADIUS } from '../utils/constants'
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
  instance: FlatBirdsEyeInstanceState
  colorSpans: Array<{ start: number; end: number; color: string }>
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
    const baseTint = getTint(instance.color)
    const colorSpans: FaceRange['colorSpans'] = []
    const appendGeometry = (
      geometry: BufferGeometry | undefined,
      baseColor: string,
      yOffset: number,
      rotatesWithPiece: boolean,
    ) => {
      if (!geometry) return
      const start = positions.length / 3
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
      )
    }
    if (colorSpans.length > 0) faceRanges.push({ instance, colorSpans })
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return { geometry, faceRanges }
}

function updateChunkColors(
  geometry: BufferGeometry,
  faceRanges: FaceRange[],
  instances: readonly FlatBirdsEyeInstanceState[],
  changedUIDs: ReadonlySet<string>,
) {
  if (changedUIDs.size === 0) return
  const instanceByUID = new Map(
    instances.map((instance) => [instance.uid, instance]),
  )
  const attribute = geometry.getAttribute('color')
  for (const range of faceRanges) {
    if (!changedUIDs.has(range.instance.uid)) continue
    const instance = instanceByUID.get(range.instance.uid)
    if (!instance) continue
    updateFlatBirdsEyeColorAttribute(
      attribute,
      range.colorSpans,
      getTint(instance.color),
    )
  }
}

function makeLabelBatch(instances: readonly FlatBirdsEyeInstanceState[]) {
  if (typeof document === 'undefined') return undefined
  const labels = instances.flatMap(({ piece, transform }) => {
    return getFlatTileArtworkLabels(piece.inventoryID, piece.rotation).map(
      (label) => ({
        text: label.text,
        fontSize:
          getFlatBirdsEyeLabelFontSize(piece.inventoryID, label.text) *
          HEXGRID_HEX_RADIUS,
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
  const fontPixels = 64
  const cellWidth = 288
  const cellHeight = 96
  const columns = 5
  const rows = Math.ceil(texts.length / columns)
  const canvas = document.createElement('canvas')
  canvas.width = columns * cellWidth
  canvas.height = rows * cellHeight
  const context = canvas.getContext('2d')
  if (!context) return undefined
  context.font = `600 ${fontPixels}px Inter, Arial, Helvetica, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const atlas = new Map<string, number>()
  texts.forEach((text, index) => {
    atlas.set(text, index)
    const x = (index % columns) * cellWidth
    const y = Math.floor(index / columns) * cellHeight
    context.lineWidth = 10
    context.lineJoin = 'round'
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
  // The label coordinates below count rows from the top of the canvas.
  texture.flipY = false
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
    const width = (label.fontSize * cellWidth) / fontPixels
    const height = (label.fontSize * cellHeight) / fontPixels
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
      raycast={() => null}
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
}: {
  pieces: BoardPiece[]
  boardHexes: BoardHexes
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
  selectedUIDs: ReadonlySet<string>
  hoveredUID: string
  conflictedUIDs: ReadonlySet<string>
  unsupportedUIDSet: ReadonlySet<string>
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
  const previous = useRef<FlatBirdsEyeInstanceState[]>([])
  const previousGeometry = useRef<BufferGeometry>()
  const renderData = useMemo(() => buildChunkGeometry(instances), [instances])
  const stylesByUID = new Map(
    styledInstances.map((instance) => [instance.uid, instance.color]),
  )

  useLayoutEffect(() => {
    const geometryChanged = previousGeometry.current !== renderData.geometry
    const changed = geometryChanged
      ? new Set(styledInstances.map(({ uid }) => uid))
      : getChangedFlatBirdsEyeInstanceUIDs(previous.current, styledInstances)
    previous.current = styledInstances
    previousGeometry.current = renderData.geometry
    updateChunkColors(
      renderData.geometry,
      renderData.faceRanges,
      styledInstances,
      changed,
    )
  }, [renderData, styledInstances])

  useLayoutEffect(
    () => () => renderData.geometry.dispose(),
    [renderData.geometry],
  )

  if (renderData.faceRanges.length === 0) return null

  return (
    <>
      <mesh
        geometry={renderData.geometry}
        material={materials[visibility]}
        raycast={() => null}
        frustumCulled={false}
        dispose={null}
        userData={{
          birdsEyeVisibility: visibility,
          flatTilePieceUIDs: renderData.faceRanges.map(
            ({ instance }) => instance.uid,
          ),
          flatTilePieceStyles: renderData.faceRanges.map(({ instance }) => ({
            uid: instance.uid,
            color: stylesByUID.get(instance.uid) ?? instance.color,
          })),
        }}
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
