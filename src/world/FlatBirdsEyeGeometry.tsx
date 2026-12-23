import type { ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
} from 'three'
import {
  updateFlatBirdsEyeColorAttribute,
  getChangedFlatBirdsEyeInstanceUIDs,
  getFlatBirdsEyePieceColor,
  partitionFlatBirdsEyePieces,
  type FlatBirdsEyeInstanceState,
} from '../data/flatBirdsEye'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import {
  type FlatTileLabel,
  getFlatTileArtworkLabels,
  getFlatTileRecipe,
  getFlatTileTransform,
} from '../flat-tiles/converter'
import type { BoardHex, BoardHexes, BoardPiece } from '../types'
import useBoundStore from '../store/store'
import { FlatLabelMesh } from './FlatLabelMesh'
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

function buildChunkGeometry(
  instances: readonly FlatBirdsEyeInstanceState[],
  showColorBorders: boolean,
) {
  const positions: number[] = []
  const colors: number[] = []
  const vertexUIDs: string[] = []
  const faceRanges: FaceRange[] = []
  for (const instance of instances) {
    const recipe = getFlatTileRecipe(instance.inventoryID, showColorBorders)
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
        vertexUIDs.push(instance.uid)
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
  return { geometry, faceRanges, vertexUIDs }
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
  const showColorBorders = useBoundStore(
    (state) => state.isShowBirdsEyeColorBorders,
  )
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
  const renderData = useMemo(
    () => buildChunkGeometry(instances, showColorBorders),
    [instances, showColorBorders],
  )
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
          flatTileVertexUIDs: renderData.vertexUIDs,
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
        <group key={piece.uid} userData={{ boardPieceUID: piece.uid }}>
          <MapBoardPiece3D
            bp={piece}
            forceVisible
            isUnsupported={
              props.unsupportedUIDSet.has(piece.uid) &&
              !props.dragUIDSet.has(piece.uid)
            }
            onPointerUpPaintPiece={props.onPointerUpPaintPiece}
          />
        </group>
      ))}
    </>
  )
}
