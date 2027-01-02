import { Text, useTexture } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { Suspense, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { getGlyphImageUrl } from '../../data/glyphs'
import { piecesSoFar } from '../../data/pieces'
import usePieceHoverState from '../../hooks/usePieceHoverState'
import useBoundStore from '../../store/store'
import { HexTerrain } from '../../types'
import { hexTerrainColor } from '../maphex/hexColors'
import { unlitModelMaterial } from './materials'
import {
  GLYPH_TOP_Y,
  glyphLetterFontSize,
  glyphNameFontSize,
  makeGlyphStickerGeometry,
  STICKER_HIGHLIGHT_TINT,
} from './glyphSticker'
import { useDisposableGLTF } from './useDisposableGLTF'
import { ModelErrorBoundary } from '../ModelErrorBoundary'

const glyphStickerGeometry = makeGlyphStickerGeometry()

function GlyphSticker({ url }: { url: string }) {
  const texture = useTexture(url)
  const material = useMemo(() => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return new THREE.MeshBasicMaterial({
      map: texture,
      alphaTest: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  }, [texture])
  useEffect(() => () => material.dispose(), [material])
  material.color.set('white')
  return (
    <mesh
      geometry={glyphStickerGeometry}
      material={material}
      position={[0, GLYPH_TOP_Y, 0]}
    />
  )
}

function GlyphText({
  children,
  fontSize,
  z = 0,
}: {
  children: string
  fontSize: number
  z?: number
}) {
  return (
    <Text
      font="/fonts/Inter_18pt-Bold.ttf"
      fontSize={fontSize}
      color={'white'}
      anchorX="center"
      anchorY="middle"
      textAlign="center"
      // Narrow enough to stay inside the hex below its middle.
      maxWidth={1.15}
      position={[0, GLYPH_TOP_Y + 0.002, z]}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      {children}
    </Text>
  )
}

/** The glyph's letter, with its name below if it has one. */
function GlyphLetter({ letter, name }: { letter: string; name?: string }) {
  return (
    <>
      <GlyphText fontSize={glyphLetterFontSize(letter)} z={name ? -0.14 : 0}>
        {letter}
      </GlyphText>
      {name && (
        <GlyphText fontSize={glyphNameFontSize(name)} z={0.32}>
          {name}
        </GlyphText>
      )}
    </>
  )
}

/**
 * What sits on a glyph's top face: its sticker art if it has some, otherwise
 * its letter and name ('?' alone for the generic power and treasure glyphs, as
 * in 2D).
 */
function GlyphTop({ inventoryID }: { inventoryID: string }) {
  const url = getGlyphImageUrl(inventoryID)
  const letter = piecesSoFar[inventoryID]?.glyphLetter ?? '?'
  const name = letter === '?' ? undefined : piecesSoFar[inventoryID]?.title
  const letterTop = <GlyphLetter letter={letter} name={name} />
  if (!url) return letterTop
  return (
    <ModelErrorBoundary
      name={piecesSoFar[inventoryID]?.title ?? 'a glyph'}
      fallback={letterTop}
    >
      <Suspense fallback={letterTop}>
        <GlyphSticker url={url} />
      </Suspense>
    </ModelErrorBoundary>
  )
}

export function GlyphModel({
  pid,
  inventoryID,
  terrain,
}: {
  pid: string
  inventoryID: string
  terrain: string
}) {
  // biome-ignore lint/suspicious/noExplicitAny: <mesh names from Blender>
  const { nodes } = useDisposableGLTF('/glyph-with-logo.glb') as any
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const { onPointerEnterPID, onPointerOut } = usePieceHoverState()
  const onPointerUp = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation() // prevent pass through
    // Early out right clicks(event.button=2), middle mouse clicks(1)
    if (event.button !== 0) {
      return
    }
    toggleSelectedPieceID(
      pid,
      event.shiftKey || event.ctrlKey || event.metaKey,
      { x: event.point.x, z: event.point.z },
    )
  }
  const glyphColor = hexTerrainColor[terrain as keyof typeof hexTerrainColor]
  const color = glyphColor
  return (
    <group
      userData={{ glyphPieceUID: pid }}
      onPointerUp={(e) => onPointerUp(e)}
      onPointerEnter={(e) => onPointerEnterPID(e, pid)}
      onPointerOut={(e) => onPointerOut(e)}
    >
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.Glyph.geometry}
        material={unlitModelMaterial(color)}
      />
      <GlyphTop inventoryID={inventoryID} />
    </group>
  )
}
export function GlyphModelPreview({ inventoryID }: { inventoryID: string }) {
  // biome-ignore lint/suspicious/noExplicitAny: <mesh names from Blender>
  const { nodes } = useDisposableGLTF('/glyph-with-logo.glb') as any
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  // Use the piece's terrain (if present) so named glyphs (inventory IDs like
  // `y<id>`) are colored correctly based on whether they're power or
  // treasure glyphs.
  const previewTerrain = piecesSoFar[inventoryID]?.terrain
  const color =
    previewTerrain === HexTerrain.glyphPower
      ? hexTerrainColor[HexTerrain.glyphPower]
      : hexTerrainColor[HexTerrain.glyphTreasure]
  return (
    <group>
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.Glyph.geometry}
        material={unlitModelMaterial(color)}
      />
      <GlyphTop inventoryID={inventoryID} />
    </group>
  )
}

// useGltf.preload('/glyph-with-logo.glb')
