import { Button } from '@/components/ui/button'
import type { CameraControls } from '@react-three/drei'
import { type RefObject, useCallback, useEffect, useRef } from 'react'
import { getPieceIDForPenMode } from '../data/flatPieceSizes'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import { piecesSoFar } from '../data/pieces'
import {
  getLaurAddonAim,
  getLaurAddonOpenRotations,
  getLaurAddonRotationChoices,
} from '../data/laurAddonPlacement'
import {
  isPortAddonPieceID,
  isPortPillarID,
  isSamePortFamily,
} from '../data/portPieces'
import useBoundStore from '../store/store'
import { HexTerrain } from '../types'
import { cubeToPixel } from '../utils/hex-utils'
import {
  FootprintPolygons,
  footprint,
  usePieceColor,
} from './PieceFootprintPreview'
import {
  doPenModeRotation,
  getPossibleRotationsForPenMode,
} from './getPossibleRotationsForPenMode'
import { arrowBaseAngle, sectorCenters, sectorClip } from './rotationSectors'

export default function RotationSelect({
  cameraControlsRef,
  compact = false,
}: {
  cameraControlsRef: RefObject<CameraControls>
  compact?: boolean
}) {
  const rotation = useBoundStore((s) => s.penModeRotation)
  const mode = useBoundStore((s) => s.penMode)
  const size = useBoundStore((s) => s.pieceSize)
  const birdsEye = useBoundStore((s) => s.cameraMode === 'birdsEye')
  const setPenModeRotation = useBoundStore((s) => s.togglePenModeRotation)
  const hoveredHex = useBoundStore((s) => s.hoveredHex)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const laurAddonAim = useBoundStore((s) => s.laurAddonAim)
  const id = getPieceIDForPenMode(mode, size)
  const piece = piecesSoFar[id]
  const color = usePieceColor(id)
  const grid = useRef<HTMLDivElement>(null)
  const marker = mode === OBJECTIVE_MARKER_PEN_MODE
  const activeAim =
    laurAddonAim?.pieceID === id && laurAddonAim.hexID === hoveredHex?.id
      ? laurAddonAim
      : null
  const rotations =
    isPortAddonPieceID(id) && activeAim
      ? activeAim.candidates
      : isPortAddonPieceID(id)
        ? getLaurAddonRotationChoices(id, hoveredHex, boardPieces, rotation)
        : getPossibleRotationsForPenMode(mode)
  const setRotation = useCallback(
    (next: number) => {
      if (activeAim?.candidates.includes(next)) {
        useBoundStore
          .getState()
          .setLaurAddonAim({ ...activeAim, rotation: next })
        return
      }
      if (
        isPortAddonPieceID(id) &&
        hoveredHex &&
        isPortPillarID(hoveredHex.inventoryID) &&
        isSamePortFamily(id, hoveredHex.inventoryID)
      ) {
        const current = useBoundStore.getState()
        const candidates = getLaurAddonOpenRotations(
          id,
          hoveredHex,
          hoveredHex.altitude,
          current.boardPieces,
        )
        const center = cubeToPixel(hoveredHex)
        const aim = getLaurAddonAim(
          null,
          id,
          hoveredHex,
          current.hoveredWorldPoint ?? { x: center.x, z: center.y },
          candidates,
          current.penModeRotation,
        )
        if (aim && candidates.includes(next)) {
          current.setLaurAddonAim({ ...aim, rotation: next })
          return
        }
      }
      setPenModeRotation(next)
    },
    [activeAim, hoveredHex, id, setPenModeRotation],
  )
  const terrain = piece?.terrain
  const edge =
    terrain === HexTerrain.ruin ||
    terrain === HexTerrain.fortifiedWall ||
    terrain === HexTerrain.laurWallAddon ||
    terrain === HexTerrain.roadWall
  const directional =
    marker ||
    edge ||
    Boolean(
      piece &&
        !piece.landPrefix &&
        !piece.isOverlayPiece &&
        piece.size === 1 &&
        ![HexTerrain.tree, HexTerrain.snowTree, HexTerrain.glacier].includes(
          terrain as HexTerrain,
        ),
    )
  const base = footprint(id, 0)
  const hidden = (!piece && !marker) || (!directional && base.length <= 1)
  const center =
    (Math.atan2(
      base.reduce((sum, p) => sum + p.y, 0),
      base.reduce((sum, p) => sum + p.x, 0),
    ) *
      180) /
    Math.PI

  useEffect(() => {
    if (hidden) return
    let frame = 0
    let last = Number.NaN
    const update = () => {
      const angle = birdsEye
        ? 0
        : (cameraControlsRef.current?.azimuthAngle ?? 0)
      if (angle !== last && grid.current) {
        grid.current.style.transform = `rotate(${angle}rad)`
        last = angle
      }
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [birdsEye, cameraControlsRef, hidden])

  useEffect(() => {
    if (!getPossibleRotationsForPenMode(mode).includes(rotation)) {
      doPenModeRotation(mode, rotation, setRotation)
    }
  }, [mode, rotation, setRotation])

  if (hidden) return null
  const angles = sectorCenters(
    directional ? arrowBaseAngle(id) : center,
    rotations.length,
  )
  const activeRotation = activeAim?.rotation ?? rotation
  const displayedRotation = rotations.includes(activeRotation)
    ? activeRotation
    : rotations[0]
  const layers = rotations.map((turn) => ({
    turn,
    centers: footprint(id, turn),
  }))
  const radius =
    directional && base.length <= 1
      ? 2.5
      : Math.max(
          2.5,
          ...layers.flatMap(({ centers }) =>
            centers.map(({ x, y }) => Math.hypot(x, y) + 1.1),
          ),
        )
  return (
    <fieldset
      aria-label="piece rotation for current pen mode"
      className="rotation-grid relative size-24 overflow-hidden rounded-full border"
    >
      <div ref={grid} className="absolute inset-0" data-testid="rotation-grid">
        <svg
          aria-hidden="true"
          className="pointer-events-none size-full"
          viewBox={`${-radius} ${-radius} ${2 * radius} ${2 * radius}`}
        >
          {[
            ...layers.filter(({ turn }) => turn !== displayedRotation),
            ...layers.filter(({ turn }) => turn === displayedRotation),
          ].map(({ turn, centers }) => (
            <g key={turn} opacity={turn === displayedRotation ? 1 : 0.16}>
              {directional ? (
                <path
                  d="M .25 -.34 L 1.25 -.34 L 1.25 -.72 L 2 0 L 1.25 .72 L 1.25 .34 L .25 .34 Z"
                  fill="currentColor"
                  transform={`rotate(${arrowBaseAngle(id) + turn * 60})`}
                />
              ) : (
                <FootprintPolygons centers={centers} fill={color} />
              )}
            </g>
          ))}
          <circle
            r=".23"
            fill="var(--foreground)"
            stroke="var(--background)"
            strokeWidth=".08"
          />
        </svg>
        {!compact &&
          rotations.map((turn, index) => (
            <Button
              key={turn}
              variant="plain"
              aria-label={`${turn}-times rotated 60 degrees`}
              aria-pressed={turn === displayedRotation}
              data-sector-angle={angles[index]}
              style={{
                clipPath: sectorClip(angles[index], rotations.length),
              }}
              className="absolute inset-0 size-full rounded-none bg-transparent hover:bg-primary/15 focus-visible:bg-primary/30 active:bg-primary/25"
              onClick={() => setRotation(turn)}
            />
          ))}
      </div>
      {compact && (
        <Button
          variant="plain"
          aria-label="Rotate piece"
          className="absolute inset-0 size-full bg-transparent hover:bg-primary/15 focus-visible:bg-primary/30 active:bg-primary/25"
          onClick={() =>
            doPenModeRotation(mode, displayedRotation, setRotation)
          }
        />
      )}
    </fieldset>
  )
}
