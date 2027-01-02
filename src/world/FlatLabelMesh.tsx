import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  SRGBColorSpace,
  Texture,
} from 'three'
import { getFlatBirdsEyeLabelYaw } from '../data/flatBirdsEye'
import type { FlatTileLabel } from '../flat-tiles/converter'

const FONT_PIXELS = 64
const CELL_WIDTH = 320
const CELL_HEIGHT = 96
const COLUMNS = 5
const FONT = `600 ${FONT_PIXELS}px Inter, Arial, Helvetica, sans-serif`

const cellKey = ({
  text,
  color,
  noOutline,
}: Pick<FlatTileLabel, 'text' | 'color' | 'noOutline'>) =>
  `${color} ${noOutline ? 'plain' : 'outlined'} ${text}`

/** Light text gets a dark edge and dark text a light one. */
const edgeColorFor = (color: string) => {
  const { l } = new Color(color).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace)
  return l > 0.5 ? 'rgba(0, 0, 0, 0.55)' : 'rgba(255, 255, 255, 0.7)'
}

/**
 * Draws each text once per color, with its printed letters centered in its
 * cell.
 */
function makeLabelAtlas(labels: readonly FlatTileLabel[]) {
  const texts = [
    ...new Map(labels.map((label) => [cellKey(label), label])).values(),
  ]
  const canvas = document.createElement('canvas')
  canvas.width = COLUMNS * CELL_WIDTH
  canvas.height = Math.ceil(texts.length / COLUMNS) * CELL_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) return undefined
  context.font = FONT
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  // Thin: it only shows where a selected or conflicted piece is recolored.
  context.lineWidth = 5
  context.lineJoin = 'round'
  const cells = new Map<string, { index: number; widthInEms: number }>()
  texts.forEach(({ text, color, noOutline }, index) => {
    // Fonts leave room under the baseline and beside letters, so center what
    // is printed rather than the text's line box.
    const ink = context.measureText(text)
    const x =
      ((index % COLUMNS) + 0.5) * CELL_WIDTH +
      (ink.actualBoundingBoxLeft - ink.actualBoundingBoxRight) / 2
    const y =
      (Math.floor(index / COLUMNS) + 0.5) * CELL_HEIGHT +
      (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2
    if (!noOutline) {
      context.strokeStyle = edgeColorFor(color)
      context.strokeText(text, x, y)
    }
    context.fillStyle = color
    context.fillText(text, x, y)
    cells.set(cellKey({ text, color, noOutline }), {
      index,
      widthInEms:
        (ink.actualBoundingBoxLeft + ink.actualBoundingBoxRight) / FONT_PIXELS,
    })
  })
  const texture = new Texture(canvas)
  // The label coordinates below count rows from the top of the canvas.
  texture.flipY = false
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  texture.needsUpdate = true
  return { texture, cells, rows: canvas.height / CELL_HEIGHT }
}

function makeLabelBatch(labels: readonly FlatTileLabel[]) {
  if (typeof document === 'undefined' || labels.length === 0) return undefined
  const atlas = makeLabelAtlas(labels)
  if (!atlas) return undefined

  const positions: number[] = []
  const uvs: number[] = []
  const centers: number[] = []
  const wallAngles: number[] = []
  for (const label of labels) {
    const cell = atlas.cells.get(cellKey(label))
    if (!cell) continue
    const column = cell.index % COLUMNS
    const row = Math.floor(cell.index / COLUMNS)
    const fontSize = Math.min(label.fontSize, label.maxWidth / cell.widthInEms)
    const halfWidth = (fontSize * CELL_WIDTH) / FONT_PIXELS / 2
    const halfHeight = (fontSize * CELL_HEIGHT) / FONT_PIXELS / 2
    const [x, y, z] = label.position
    for (const [right, down] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      positions.push(
        x + (right * 2 - 1) * halfWidth,
        y,
        z + (down * 2 - 1) * halfHeight,
      )
      uvs.push((column + right) / COLUMNS, (row + down) / atlas.rows)
      centers.push(x, y, z)
      wallAngles.push(
        label.wallAngle === undefined ? 0 : 1,
        label.wallAngle ?? 0,
      )
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setAttribute(
    'flatLabelCenter',
    new Float32BufferAttribute(centers, 3),
  )
  // x: 1 when the text follows a wall; y: that wall's angle.
  geometry.setAttribute(
    'flatLabelWall',
    new Float32BufferAttribute(wallAngles, 2),
  )
  return { geometry, texture: atlas.texture }
}

/** Counts up when the label font arrives, so labels drawn before are redone. */
function useLabelFontVersion() {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (document.fonts.check(FONT)) return
    let isCurrent = true
    document.fonts.load(FONT).then(
      () => isCurrent && setVersion((current) => current + 1),
      () => undefined,
    )
    return () => {
      isCurrent = false
    }
  }, [])
  return version
}

/** All labels in one draw call. The editor and `/flat-preview` share this. */
export function FlatLabelMesh({
  labels,
  userData,
}: {
  labels: readonly FlatTileLabel[]
  userData?: Record<string, unknown>
}) {
  const fontVersion = useLabelFontVersion()
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new font needs a new atlas
  const labelBatch = useMemo(
    () => makeLabelBatch(labels),
    [labels, fontVersion],
  )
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
    nextMaterial.userData.keepsAlpha = true
    nextMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uFlatLabelYaw = labelYaw.current
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
            attribute vec3 flatLabelCenter;
            attribute vec2 flatLabelWall;
            uniform float uFlatLabelYaw;`,
        )
        .replace(
          '#include <begin_vertex>',
          // The same sum as getFlatLabelAngle in flatBirdsEye.ts.
          `#include <begin_vertex>
              float flatLabelAngle = -uFlatLabelYaw;
              if (flatLabelWall.x > 0.5) {
                bool isUpsideDown =
                  cos(flatLabelWall.y - flatLabelAngle) < -0.001;
                flatLabelAngle =
                  flatLabelWall.y + (isUpsideDown ? 3.14159265359 : 0.0);
              }
              vec3 flatLabelOffset = transformed - flatLabelCenter;
              float flatLabelCos = cos(flatLabelAngle);
              float flatLabelSin = sin(flatLabelAngle);
              transformed = flatLabelCenter + vec3(
                flatLabelOffset.x * flatLabelCos - flatLabelOffset.z * flatLabelSin,
                flatLabelOffset.y,
                flatLabelOffset.x * flatLabelSin + flatLabelOffset.z * flatLabelCos
              );`,
        )
    }
    nextMaterial.customProgramCacheKey = () => 'flat-label'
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
      userData={{ ...userData, boxSelectionIgnore: true }}
      dispose={null}
    />
  )
}
