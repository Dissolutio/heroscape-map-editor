import { Html, MapControls, OrthographicCamera } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DoubleSide } from 'three'
import { piecesSoFar } from '../data/pieces'
import {
  getFlatTileArtworkLabels,
  getFlatTileCatalogueCoverage,
  getFlatTileRecipe,
} from './converter'

const PREVIEW_COLUMNS = 20
const PREVIEW_SPACING = 13

type PreviewEntry = {
  inventoryID: string
  title: string
  x: number
  z: number
}

const TopDownCamera = ({
  centerX,
  centerZ,
}: {
  centerX: number
  centerZ: number
}) => {
  const { camera } = useThree()
  useEffect(() => {
    camera.up.set(0, 0, -1)
    camera.position.set(centerX, 80, centerZ)
    camera.lookAt(centerX, 0, centerZ)
    camera.updateProjectionMatrix()
  }, [camera, centerX, centerZ])
  return null
}

const PreviewRenderSignal = () => {
  const { gl, scene } = useThree()
  const signalled = useRef(false)
  useFrame(() => {
    if (signalled.current) return
    let meshCount = 0
    scene.traverse((object) => {
      if (object.type === 'Mesh') meshCount += 1
    })
    gl.domElement.dataset.previewRenderedMeshes = String(meshCount)
    let pathMeshCount = 0
    scene.traverse((object) => {
      if (object.userData.flatTileDecoration) pathMeshCount += 1
    })
    gl.domElement.dataset.previewPathMeshes = String(pathMeshCount)
    signalled.current = true
  })
  return null
}

const FlatTile = ({
  inventoryID,
  title,
  x,
  z,
  rotation,
}: PreviewEntry & { rotation: number }) => {
  const recipe = getFlatTileRecipe(inventoryID)
  const labels = getFlatTileArtworkLabels(inventoryID, rotation)
  if (
    !recipe ||
    ((!recipe.fillGeometry || !recipe.borderGeometry) &&
      recipe.decorations.length === 0)
  ) {
    return null
  }

  return (
    <group position={[x, 0, z]}>
      <group rotation={[0, (-rotation * Math.PI) / 3, 0]}>
        {recipe.fillGeometry && (
          <mesh geometry={recipe.fillGeometry} position={[0, 0.006, 0]}>
            <meshBasicMaterial color={recipe.fillColor} side={DoubleSide} />
          </mesh>
        )}
        {recipe.borderGeometry && (
          <mesh geometry={recipe.borderGeometry} position={[0, 0.008, 0]}>
            <meshBasicMaterial color={recipe.borderColor} side={DoubleSide} />
          </mesh>
        )}
        {recipe.decorations.map((geometry, index) => (
          <mesh
            key={`${inventoryID}-decoration-${index}`}
            geometry={geometry.geometry}
            position={[0, 0.01, 0]}
            userData={{ flatTileDecoration: true }}
          >
            <meshBasicMaterial color={geometry.color} side={DoubleSide} />
          </mesh>
        ))}
      </group>
      <Html
        center
        position={[0, 0.025, 0]}
        distanceFactor={1}
        style={{ pointerEvents: 'none' }}
      >
        <div
          style={{
            color: '#111',
            fontSize: 9,
            lineHeight: 1.15,
            textAlign: 'center',
            whiteSpace: 'nowrap',
            textShadow: '0 0 2px white, 0 0 4px white',
            pointerEvents: 'none',
          }}
        >
          <div>{title}</div>
          <strong>{inventoryID}</strong>
          {recipe.coverage === 'partial' && (
            <div style={{ color: '#8a4b00' }}>partial</div>
          )}
        </div>
      </Html>
      {labels.map((label, index) => (
        <Html
          key={`${inventoryID}-label-${index}`}
          center
          position={[label.position[0], 0.03, label.position[2]]}
          distanceFactor={1}
          style={{ pointerEvents: 'none' }}
        >
          <strong
            style={{
              color: '#111',
              fontSize: 10,
              lineHeight: 1,
              whiteSpace: 'nowrap',
              textShadow: '0 0 2px white, 0 0 4px white',
              pointerEvents: 'none',
            }}
          >
            {label.text}
          </strong>
        </Html>
      ))}
    </group>
  )
}

export default function FlatPreviewPage() {
  const [rotation, setRotation] = useState(0)
  const [nameFilter, setNameFilter] = useState('')
  const [terrainFilter, setTerrainFilter] = useState('')
  const terrains = useMemo(
    () =>
      Array.from(
        new Set(
          getFlatTileCatalogueCoverage()
            .filter((row) => row.coverage !== 'none')
            .map((row) => piecesSoFar[row.inventoryID]?.terrain)
            .filter((terrain): terrain is string => !!terrain),
        ),
      ).sort(),
    [],
  )
  const entries = useMemo(() => {
    const covered = getFlatTileCatalogueCoverage().filter(
      (row) => row.coverage !== 'none',
    )
    const filtered = covered.filter((row) => {
      const terrain = piecesSoFar[row.inventoryID]?.terrain ?? ''
      const matchesName = `${row.title} ${row.inventoryID}`
        .toLowerCase()
        .includes(nameFilter.trim().toLowerCase())
      return (
        matchesName && (!terrainFilter || terrain === terrainFilter)
      )
    })
    const rows = Math.max(1, Math.ceil(filtered.length / PREVIEW_COLUMNS))
    const centerX = ((PREVIEW_COLUMNS - 1) * PREVIEW_SPACING) / 2
    const centerZ = ((rows - 1) * PREVIEW_SPACING) / 2
    const gridWidth = PREVIEW_COLUMNS * PREVIEW_SPACING + 6
    const gridHeight = rows * PREVIEW_SPACING + 6
    const viewHeight = Math.max(gridHeight, gridWidth / (16 / 9)) * 1.08
    const viewWidth = viewHeight * (16 / 9)
    return {
      centerX,
      centerZ,
      viewWidth,
      viewHeight,
      entries: filtered.map((row, index) => ({
        inventoryID: row.inventoryID,
        title: row.title,
        x: (index % PREVIEW_COLUMNS) * PREVIEW_SPACING - centerX,
        z: Math.floor(index / PREVIEW_COLUMNS) * PREVIEW_SPACING - centerZ,
      })),
    }
  }, [nameFilter, terrainFilter])

  return (
    <main
      aria-label="Flat tile preview"
      style={{ height: '100dvh', width: '100vw', background: '#e9e9e9' }}
    >
      <header
        style={{
          position: 'absolute',
          zIndex: 2,
          top: 8,
          left: 8,
          padding: 8,
          background: 'rgba(255,255,255,.92)',
          borderRadius: 4,
          font: '14px sans-serif',
        }}
      >
        <strong>Flat tile SVG preview</strong>
        <label style={{ marginInline: 12 }}>
          Name
          <input
            aria-label="Filter by name"
            value={nameFilter}
            onChange={(event) => setNameFilter(event.target.value)}
            style={{ marginLeft: 4, width: 120 }}
          />
        </label>
        <label>
          Terrain
          <select
            aria-label="Filter by terrain"
            value={terrainFilter}
            onChange={(event) => setTerrainFilter(event.target.value)}
            style={{ marginLeft: 4 }}
          >
            <option value="">All</option>
            {terrains.map((terrain) => (
              <option key={terrain} value={terrain}>
                {terrain}
              </option>
            ))}
          </select>
        </label>
        <span style={{ marginInline: 12 }}>
          Rotation:{' '}
          <output data-testid="flat-preview-rotation">{rotation}</output>
        </span>
        <button
          type="button"
          aria-label="Previous rotation"
          onClick={() => setRotation((value) => (value + 5) % 6)}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Next rotation"
          onClick={() => setRotation((value) => (value + 1) % 6)}
          style={{ marginLeft: 4 }}
        >
          +
        </button>
        <span style={{ marginLeft: 12 }}>
          {entries.entries.length} matching catalogue pieces
        </span>
      </header>
      <div
        data-testid="flat-preview-ready"
        data-preview-piece-count={entries.entries.length}
        style={{ display: 'none' }}
      />
      <Canvas gl={{ antialias: true }}>
        <OrthographicCamera
          makeDefault
          manual
          left={-entries.viewWidth / 2}
          right={entries.viewWidth / 2}
          top={entries.viewHeight / 2}
          bottom={-entries.viewHeight / 2}
          near={0.1}
          far={200}
          position={[entries.centerX, 80, entries.centerZ]}
          up={[0, 0, -1]}
        />
        <TopDownCamera centerX={entries.centerX} centerZ={entries.centerZ} />
        <PreviewRenderSignal />
        <color attach="background" args={['#e9e9e9']} />
        {entries.entries.map((entry) => (
          <FlatTile key={entry.inventoryID} {...entry} rotation={rotation} />
        ))}
        <MapControls
          target={[entries.centerX, 0, entries.centerZ]}
          enableRotate={false}
          enableDamping={false}
        />
      </Canvas>
    </main>
  )
}
