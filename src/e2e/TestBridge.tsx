import { voidMatPoint } from '../world/models/voidMatGeometry'
import type { CameraControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import {
  Box3,
  DirectionalLight,
  InstancedMesh,
  Mesh,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
  type Intersection,
  type Object3D,
} from 'three'
import { getPieceIDForPenMode } from '../data/flatPieceSizes'
import { isPieceSeatedOnFluid } from '../data/hexGrid/pieceCells'
import { getDraggableSelectionGroup } from '../data/dragMove'
import {
  classifyBirdsEyeLevel,
  getBirdsEyeDisplayedLevels,
} from '../data/birdsEyeVisibility'
import { getLaurAddonFeaturePoint } from '../data/laurAddonPlacement'
import { piecesSoFar } from '../data/pieces'
import { rotateSelectedPiecesWithWheel } from '../controls/rotateSelectedPieces'
import {
  isRotationPivotEnabled,
  resolveRotationPivot,
} from '../data/rotationPivot'
import { isGlyphBoardPiece } from '../data/startZoneVisibility'
import { isVoidMatPieceID } from '../data/voidMat'
import { getVisibleSelectionPieces } from '../selection/selectionMenuActions'
import useBoundStore from '../store/store'
import { HexTerrain, type BoardHex, type BoardPiece, Pieces } from '../types'
import { getPortAddonEnds } from '../data/portPieces'
import { isLaurWallAddonPieceID } from '../utils/board-utils'
import {
  getFlatTileArtworkLabels,
  getFlatTileRecipe,
} from '../flat-tiles/converter'
import { filterBirdsEyeIntersections } from '../world/birdsEyePicking'
import {
  HEXGRID_HEXCAP_HEIGHT,
  HEXGRID_HEXCAP_FLUID_SCALE,
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
} from '../utils/constants'
import { cubeToPixel, hexUtilsGetNeighborForRotation } from '../utils/hex-utils'
import { getBoardHex3DCoords } from '../utils/map-utils'
import {
  getDragState,
  getLastDragCancelReason,
  isVoidMatDragging,
} from '../world/drag/dragController'
import { getLandRendererMode } from '../world/landRendererTier'
import { getLandSubterrainInstanceData } from '../world/models/LandSubterrainInstanced'
import { buildLandHexInstanceData } from '../world/models/landHexInstances'
import { getPieceMotionTransforms } from '../world/pieceMotionTransforms'
import {
  getObjectiveMarker3DPosition,
  isObjectiveMarkerVisibleAtLevel,
} from '../world/models/objectiveMarker3D'
import {
  getLadderBattlementOptions,
  getRoadWallOptions,
} from '../world/models/piece-adjustments'
import { getRoadWallHeightOffset } from '../world/roadWallHeight'
import { isE2E, isPerHexLandOverride } from './isE2E'
import { getPlacementPreview } from './placementPreviewStore'
import { getReady } from './readyStore'
import type {
  E2EDragFrame,
  E2EDragSnapshot,
  E2ESnapshot,
  E2ETestBridge,
  ScreenPoint,
} from './types'

const round1 = (n: number) => Math.round(n * 10) / 10
const round4 = (n: number) => Math.round(n * 1e4) / 1e4
const round4Vector = (v: Vector3): [number, number, number] => [
  round4(v.x),
  round4(v.y),
  round4(v.z),
]
const getDragSnapshot = (scene: Object3D): E2EDragSnapshot | null => {
  const dragState = getDragState()
  if (dragState.phase === 'idle') return null
  const preview = useBoundStore.getState().dragPreview
  const draggedMember = preview?.members?.find(
    (member) => member.uid === dragState.uid,
  )
  const ghostOffsets: number[] = []
  const flatTileSymbols: NonNullable<E2EDragSnapshot['flatTileSymbols']> = []
  const flatTileMapPieceUIDs: string[] = []
  scene.traverse((object) => {
    const symbol = object.userData.flatTileDragSymbol
    if (symbol) flatTileSymbols.push(symbol)
    const mapPieceUIDs = object.userData.flatTilePieceUIDs
    if (Array.isArray(mapPieceUIDs)) flatTileMapPieceUIDs.push(...mapPieceUIDs)
    if (!object.userData.dragGhost) return
    const { x, z } = object.position
    ghostOffsets.push(round4(Math.hypot(x, z) / HEXGRID_HEX_RADIUS))
  })
  return {
    state: dragState.phase,
    targetStatus: preview?.status ?? null,
    reason: preview?.reason ?? null,
    unsupported: draggedMember?.unsupported ?? false,
    footprintCount: preview?.footprintHexes.length ?? 0,
    targetHex: preview?.pointerHex ? { ...preview.pointerHex } : null,
    startHex: preview?.startHex ? { ...preview.startHex } : null,
    grabbedHex: preview?.grabbedHex ? { ...preview.grabbedHex } : null,
    ghostOffsets,
    flatTileSymbols,
    flatTileMapPieceUIDs,
  }
}

/**
 * Installs `window.__TEST__`, a view of the app plus test-only controls for
 * browser automation. See e2e/README.md.
 */
export function TestBridge() {
  if (!isE2E) return null
  return <TestBridgeInner />
}

/** The hex whose top surface best represents a piece, or null. */
const getPieceTopHex = (
  bp: BoardPiece,
  boardHexes: Record<string, BoardHex>,
): BoardHex | null => {
  const hexes = Object.values(boardHexes).filter(
    (hex) => hex.boardPieceUID === bp.uid,
  )
  if (!hexes.length) return null
  const solid = hexes.filter((hex) => !hex.isVerticalClearanceHex)
  const candidates = solid.length ? solid : hexes
  const atOrigin = (hex: BoardHex) =>
    hex.q === bp.pieceCoords.q && hex.r === bp.pieceCoords.r
  return [...candidates].sort(
    (a, b) =>
      Number(atOrigin(b)) - Number(atOrigin(a)) || b.altitude - a.altitude,
  )[0]
}

function TestBridgeInner() {
  const get = useThree((s) => s.get)

  useEffect(() => {
    const hasPerHexLandRenderer = () => {
      let found = false
      get().scene.traverse((object) => {
        if (object.userData.landHexRenderer === true) found = true
      })
      return found
    }

    const getLightingSnapshot = () => {
      const directionalLights: DirectionalLight[] = []
      get().scene.traverse((object) => {
        if (object instanceof DirectionalLight) directionalLights.push(object)
      })
      const keyLight = directionalLights[0]
      if (!keyLight) return null
      const source = keyLight.getWorldPosition(new Vector3())
      const target = keyLight.target.getWorldPosition(new Vector3())
      const keyDirection = source.sub(target).normalize()
      return {
        keyDirection: round4Vector(keyDirection),
        keyColor: `#${keyLight.color.getHexString()}`,
        keyIntensity: keyLight.intensity,
      }
    }

    const project = (x: number, y: number, z: number): ScreenPoint | null => {
      const { camera, size } = get()
      camera.updateMatrixWorld()
      const v = new Vector3(x, y, z).project(camera)
      // z outside [-1, 1] means behind the camera or past the far plane
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) return null
      if (v.z < -1 || v.z > 1) return null
      const point = {
        x: round1((v.x * 0.5 + 0.5) * size.width),
        y: round1((-v.y * 0.5 + 0.5) * size.height),
      }
      const isOnCanvas =
        point.x >= 0 &&
        point.x <= size.width &&
        point.y >= 0 &&
        point.y <= size.height
      return isOnCanvas ? point : null
    }

    // Frames as they are drawn: polling from a test misses most of them.
    let dragFrames: E2EDragFrame[] = []
    let stopDragFrames: (() => void) | null = null
    const getDragFrame = (): E2EDragFrame => {
      const { scene, camera, size } = get()
      const dragState = getDragState()
      const draggedUID = dragState.phase === 'idle' ? null : dragState.uid
      const visuals = new Set<string>()
      let held: ScreenPoint | null = null
      scene.traverseVisible((object) => {
        const data = object.userData
        if (data.flatTileDragSymbol) {
          visuals.add(`flat:${data.flatTileDragSymbol.inventoryID}`)
        }
        if (data.placementGhost && !data.flatGhost) {
          visuals.add(`land3d:${data.placementGhost.pieceID}`)
        }
        if (data.pieceGhost) {
          visuals.add(`model:${data.pieceGhost.inventoryID}`)
        }
        if (data.pieceMotionUID) visuals.add('motion')
        if (
          draggedUID &&
          Array.isArray(data.flatTilePieceUIDs) &&
          data.flatTilePieceUIDs.includes(draggedUID)
        ) {
          visuals.add('placed')
        }
        if (!data.dragGhost || !data.heldPoint) return
        // The held point goes through the turn, if one is playing
        let turned: Object3D = object
        object.traverse((child) => {
          if (child.userData.pieceRotationPresentation) turned = child
        })
        turned.updateWorldMatrix(true, false)
        const point = new Vector3(
          ...(data.heldPoint as [number, number, number]),
        )
          .applyMatrix4(turned.matrixWorld)
          .project(camera)
        held = {
          x: (point.x * 0.5 + 0.5) * size.width,
          y: (-point.y * 0.5 + 0.5) * size.height,
        }
      })
      return {
        state: dragState.phase,
        time: performance.now(),
        visuals: [...visuals].sort(),
        held,
      }
    }
    const startDragFrameLog = () => {
      stopDragFrames?.()
      dragFrames = []
      const { scene } = get()
      const previous = scene.onAfterRender
      scene.onAfterRender = (...args) => {
        previous.apply(scene, args)
        dragFrames.push(getDragFrame())
      }
      stopDragFrames = () => {
        scene.onAfterRender = previous
        stopDragFrames = null
      }
    }

    const screenPosOfModel = (
      matches: (object: Object3D) => boolean,
    ): ScreenPoint | null => {
      const { camera, scene, size } = get()
      camera.updateMatrixWorld()
      scene.updateMatrixWorld(true)
      const raycaster = new Raycaster()
      let point: ScreenPoint | null = null

      scene.traverse((object) => {
        if (point || !(object instanceof Mesh) || !matches(object)) return
        const bounds = new Box3().setFromObject(object)
        const modelSize = bounds.getSize(new Vector3())
        // The middle first: a model's edges can be in its own shade.
        for (const xRatio of [0.5, 0.25, 0.75]) {
          for (const yRatio of [0.35, 0.55, 0.75]) {
            for (const zRatio of [0.5, 0.25, 0.75]) {
              const candidate = new Vector3(
                bounds.min.x + modelSize.x * xRatio,
                bounds.min.y + modelSize.y * yRatio,
                bounds.min.z + modelSize.z * zRatio,
              )
              const ndc = candidate.project(camera)
              if (
                !Number.isFinite(ndc.x) ||
                !Number.isFinite(ndc.y) ||
                ndc.x < -1 ||
                ndc.x > 1 ||
                ndc.y < -1 ||
                ndc.y > 1 ||
                ndc.z < -1 ||
                ndc.z > 1
              ) {
                continue
              }
              raycaster.setFromCamera(new Vector2(ndc.x, ndc.y), camera)
              const hit = raycaster.intersectObjects(scene.children, true)[0]
              if (hit && matches(hit.object)) {
                point = {
                  x: round1((ndc.x * 0.5 + 0.5) * size.width),
                  y: round1((-ndc.y * 0.5 + 0.5) * size.height),
                }
                return
              }
            }
          }
        }
      })
      return point
    }

    const raycastPieceUIDsAt = (
      screenPoint: ScreenPoint,
      includeOccluded: boolean,
    ) => {
      const { camera, scene, size } = get()
      camera.updateMatrixWorld()
      scene.updateMatrixWorld(true)
      const raycaster = new Raycaster()
      raycaster.params.Line.threshold = 0.02
      raycaster.setFromCamera(
        new Vector2(
          (screenPoint.x / size.width) * 2 - 1,
          -(screenPoint.y / size.height) * 2 + 1,
        ),
        camera,
      )
      const rawIntersections = raycaster.intersectObject(scene, true)
      const flatTileIntersections: Intersection[] = []
      scene.traverse((object) => {
        if (
          object instanceof Mesh &&
          Array.isArray(object.userData.flatTileVertexUIDs)
        ) {
          Mesh.prototype.raycast.call(object, raycaster, flatTileIntersections)
        }
      })
      rawIntersections.push(...flatTileIntersections)
      rawIntersections.sort((first, second) => first.distance - second.distance)
      const state = useBoundStore.getState()
      const intersections =
        state.cameraMode === 'birdsEye'
          ? filterBirdsEyeIntersections(rawIntersections)
          : rawIntersections
      const pieceUIDs = new Set<string>()
      for (const intersection of intersections) {
        let current: Object3D | null = intersection.object
        let visible = true
        while (current) {
          if (
            !current.visible ||
            current.userData.placementGhost ||
            current.userData.pieceGhost ||
            current.userData.penPreviewPieceID
          ) {
            visible = false
            break
          }
          current = current.parent
        }
        if (!visible) continue

        const object = intersection.object
        if (
          object instanceof Mesh &&
          object.userData.landHexRenderer &&
          intersection.instanceId !== undefined &&
          intersection.face
        ) {
          const directions = object.geometry.getAttribute('landDirection')
          const visibility = object.geometry.getAttribute('landVisibility')
          if (directions && visibility) {
            const packedVisibility = visibility.getX(intersection.instanceId)
            const triangleIsVisible = [
              intersection.face.a,
              intersection.face.b,
              intersection.face.c,
            ].every((vertex) => {
              const direction = directions.getX(vertex)
              if (direction < 0) {
                return Math.floor(packedVisibility / 64) % 2 === 1
              }
              const sideMask = packedVisibility % 64
              return Math.floor(sideMask / 2 ** direction) % 2 === 1
            })
            if (!triangleIsVisible) continue
          }
        }
        let visibleMaterial = true
        for (
          let materialObject: Object3D | null = object;
          materialObject;
          materialObject = materialObject.parent
        ) {
          if (!(materialObject instanceof Mesh)) continue
          const materials = Array.isArray(materialObject.material)
            ? materialObject.material
            : [materialObject.material]
          const materialIndex = intersection.face?.materialIndex ?? 0
          const material = materials[materialIndex]
          if (
            !material?.visible ||
            !material.colorWrite ||
            material.opacity <= 0
          ) {
            visibleMaterial = false
            break
          }
        }
        if (!visibleMaterial) continue

        let uid: unknown
        current = object
        while (typeof uid !== 'string' && current) {
          const directInstanceUID = current.userData.boxSelectionPieceUID
          if (typeof directInstanceUID === 'string') {
            uid = directInstanceUID
            break
          }
          const instanceUIDs = current.userData.boxSelectionInstanceUIDs
          if (
            typeof intersection.instanceId === 'number' &&
            Array.isArray(instanceUIDs)
          ) {
            uid = instanceUIDs[intersection.instanceId]
          }
          if (
            typeof uid !== 'string' &&
            current.userData.flatTileVertexUIDs &&
            intersection.face
          ) {
            const vertexUIDs = current.userData.flatTileVertexUIDs
            uid = [
              intersection.face.a,
              intersection.face.b,
              intersection.face.c,
            ]
              .map((index) => vertexUIDs[index])
              .find((candidate) => typeof candidate === 'string')
          }
          const ownerUID = current.userData.boardPieceUID
          if (typeof uid !== 'string' && typeof ownerUID === 'string') {
            uid = ownerUID
          }
          current = current.parent
        }
        if (typeof uid !== 'string') continue
        pieceUIDs.add(uid)
        if (!includeOccluded) break
      }
      return [...pieceUIDs]
    }

    // Ruin origin hexes can be offset from the wall meshes, so target a
    // projected model triangle instead of the usual top-surface hex.
    const screenPosOfRuins = (uid: string): ScreenPoint | null => {
      const { camera, scene, size } = get()
      camera.updateMatrixWorld()
      scene.updateMatrixWorld(true)
      const raycaster = new Raycaster()
      let point: ScreenPoint | null = null
      let firstProjectedPoint: ScreenPoint | null = null

      scene.traverse((object) => {
        if (
          point ||
          !(object instanceof Mesh) ||
          object.userData.ruinsUID !== uid
        ) {
          return
        }
        const positions = object.geometry.getAttribute('position')
        if (!positions) return
        const index = object.geometry.index
        const vertexCount = index?.count ?? positions.count
        for (let triangle = 0; triangle + 2 < vertexCount; triangle += 3) {
          const worldPoint = new Vector3()
          for (let corner = 0; corner < 3; corner += 1) {
            const vertex = index?.getX(triangle + corner) ?? triangle + corner
            worldPoint.add(new Vector3().fromBufferAttribute(positions, vertex))
          }
          worldPoint.multiplyScalar(1 / 3)
          object.localToWorld(worldPoint)
          const ndc = worldPoint.clone().project(camera)
          if (
            !Number.isFinite(ndc.x) ||
            !Number.isFinite(ndc.y) ||
            ndc.x < -1 ||
            ndc.x > 1 ||
            ndc.y < -1 ||
            ndc.y > 1 ||
            ndc.z < -1 ||
            ndc.z > 1
          ) {
            continue
          }
          firstProjectedPoint ??= {
            x: round1((ndc.x * 0.5 + 0.5) * size.width),
            y: round1((-ndc.y * 0.5 + 0.5) * size.height),
          }
          raycaster.setFromCamera(new Vector2(ndc.x, ndc.y), camera)
          const firstHit = raycaster.intersectObject(scene, true)[0]
          if (firstHit?.object.userData.ruinsUID !== uid) continue
          const screenX = (ndc.x * 0.5 + 0.5) * size.width
          const screenY = (-ndc.y * 0.5 + 0.5) * size.height
          point = { x: round1(screenX), y: round1(screenY) }
          return
        }
      })
      return point ?? firstProjectedPoint
    }

    const bridge: E2ETestBridge = {
      flatTileRecipe: (inventoryID, rotation = 0) => {
        const recipe = getFlatTileRecipe(
          inventoryID,
          useBoundStore.getState().isShowBirdsEyeColorBorders,
        )
        if (!recipe) return null
        return {
          fillColor: recipe.fillColor,
          borderColor: recipe.borderColor,
          decorations: recipe.decorations.map(({ color }) => color),
          labels: getFlatTileArtworkLabels(inventoryID, rotation).map(
            ({ text }) => text,
          ),
        }
      },
      rotationPresentations: () => {
        const presentations: ReturnType<
          E2ETestBridge['rotationPresentations']
        > = []
        const sceneUIDs = new Set<string>()
        get().scene.traverse((object) => {
          const uid = object.userData.pieceMotionUID
          if (typeof uid === 'string') {
            sceneUIDs.add(uid)
            presentations.push({
              kind: 'placed',
              uid,
              matrix: object.matrix.elements.map(round4),
            })
          }
          if (object.userData.pieceRotationPresentation === true) {
            const offset: unknown = object.userData.presentationRotationOffset
            presentations.push({
              kind: 'preview',
              matrix: object.matrix.elements.map(round4),
              ...(typeof offset === 'number' ? { rotationOffset: offset } : {}),
            })
          }
        })
        for (const [uid, matrix] of getPieceMotionTransforms()) {
          if (sceneUIDs.has(uid)) continue
          presentations.push({
            kind: 'placed',
            uid,
            matrix: matrix.elements.map(round4),
          })
        }
        return presentations
      },
      pieceOutlineSample: (uid) => {
        let sample: number[] | null = null
        get().scene.traverse((object) => {
          if (
            sample ||
            !(object instanceof Mesh) ||
            !object.userData.pieceOutlineUIDs?.includes(uid)
          )
            return
          const positions = object.geometry.getAttribute('position')
          if (positions) {
            sample = Array.from(positions.array)
              .slice(0, 96)
              .map((value) => Number(value))
          }
        })
        return sample
      },
      flatBirdsEyeLayers: () => {
        const layers: ReturnType<E2ETestBridge['flatBirdsEyeLayers']> = {
          lower: null,
          current: null,
          ghost: null,
        }
        get().scene.traverse((object) => {
          const level: unknown = object.userData.birdsEyeVisibility
          const pieceUIDs = object.userData.flatTilePieceUIDs
          if (
            (level !== 'lower' && level !== 'current' && level !== 'ghost') ||
            !Array.isArray(pieceUIDs)
          ) {
            return
          }
          const layer = layers[level] ?? {
            pieceUIDs: [],
            pieceStyles: {},
            chunkCount: 0,
            materialOpacities: [],
            pieceOpacities: {},
          }
          const validUIDs = pieceUIDs.filter(
            (uid): uid is string => typeof uid === 'string',
          )
          layer.pieceUIDs.push(...validUIDs)
          const styles = object.userData.flatTilePieceStyles
          if (Array.isArray(styles)) {
            for (const style of styles) {
              if (
                typeof style?.uid === 'string' &&
                typeof style.color === 'string'
              ) {
                layer.pieceStyles[style.uid] = style.color
              }
            }
          }
          layer.chunkCount += 1
          if (object instanceof Mesh) {
            const opacities = (
              Array.isArray(object.material)
                ? object.material
                : [object.material]
            ).map((material) => round4(material.opacity))
            layer.materialOpacities.push(...opacities)
            for (const uid of validUIDs) {
              layer.pieceOpacities[uid] = opacities[0] ?? 1
            }
          }
          layers[level] = layer
        })
        return layers
      },
      birdsEyeLayers: () => {
        const layers: ReturnType<E2ETestBridge['birdsEyeLayers']> = {
          lower: null,
          current: null,
          ghost: null,
        }
        get().scene.traverse((object) => {
          const level: unknown = object.userData.birdsEyeVisibility
          if (level !== 'lower' && level !== 'current' && level !== 'ghost')
            return
          const opacity: unknown = object.userData.birdsEyeOpacity
          if (typeof opacity !== 'number') return
          const layer = layers[level] ?? {
            pieceUIDs: [],
            materialOpacities: [],
            instanceCount: 0,
            objectiveMarkerUIDs: [],
            pieceOpacities: {},
          }
          object.traverse((child) => {
            if (typeof child.userData.objectiveMarkerFaceUID === 'string') {
              layer.objectiveMarkerUIDs.push(
                child.userData.objectiveMarkerFaceUID,
              )
            }
            if (typeof child.userData.boardPieceUID === 'string') {
              const uid = child.userData.boardPieceUID
              layer.pieceUIDs.push(uid)
              layer.pieceOpacities[uid] = round4(opacity)
            }
            const flatUIDs = child.userData.flatTilePieceUIDs
            if (Array.isArray(flatUIDs)) {
              for (const uid of flatUIDs) {
                if (typeof uid !== 'string') continue
                layer.pieceUIDs.push(uid)
                layer.pieceOpacities[uid] = round4(opacity)
              }
            }
            if (!(child instanceof Mesh)) return
            for (const material of Array.isArray(child.material)
              ? child.material
              : [child.material]) {
              layer.materialOpacities.push(round4(material.opacity))
            }
            if (child instanceof InstancedMesh) {
              layer.instanceCount += child.count
            }
          })
          layers[level] = {
            ...layer,
            pieceUIDs: [...new Set(layer.pieceUIDs)],
          }
        })
        return layers
      },
      snapshot: () => {
        const s = useBoundStore.getState()
        const camera = get().camera
        const landRendererMode = getLandRendererMode(
          s.effectiveGraphicsTier,
          isPerHexLandOverride,
        )
        const landInstances =
          landRendererMode === 'per-hex'
            ? buildLandHexInstanceData(
                s.boardHexes,
                s.boardPieces,
                s.viewingLevel,
                {
                  genericSolidCapColor: s.genericSolidCapColor,
                  genericSolidSideColor: s.genericSolidSideColor,
                  genericFluidCapColor: s.genericFluidCapColor,
                  genericFluidSideColor: s.genericFluidSideColor,
                },
              )
            : getLandSubterrainInstanceData(
                s.boardPieces,
                s.boardHexes,
                s.viewingLevel,
              )
        const marroHiveMaterials: Array<{
          uid: string
          hasMap: boolean
          materialTypes: string[]
        }> = []
        const superfrogJungleMaterials: E2ESnapshot['superfrogJungleMaterials'] =
          []
        const evergreenTreeMaterials: Array<{
          uid: string
          part: 'tree' | 'boulders' | 'base'
          hasMap: boolean
          materialTypes: string[]
        }> = []
        const previewMeshes: E2ESnapshot['previewMeshes'] = []
        const ruinsMaterials: Array<{
          uid: string
          part: 'face' | 'columns'
          hasMap: boolean
          materialTypes: string[]
        }> = []
        const roadWallMaterials: Array<{
          uid: string
          part: 'wall' | 'road'
          hasMap: boolean
          materialTypes: string[]
        }> = []
        const marvelRuinMaterials: E2ESnapshot['marvelRuinMaterials'] = []
        const placementGhosts: E2ESnapshot['placementGhosts'] = []
        const objectiveMarkerPreviewUIDs: string[] = []
        get().scene.traverse((object) => {
          const markerPreviewUID = object.userData.objectiveMarkerPreviewUID
          if (typeof markerPreviewUID === 'string') {
            objectiveMarkerPreviewUIDs.push(markerPreviewUID)
          }
          const placementGhost = object.userData.placementGhost
          if (typeof placementGhost?.pieceID === 'string') {
            placementGhosts.push(placementGhost)
          }
          if (!(object instanceof Mesh)) return
          const materials = (
            Array.isArray(object.material) ? object.material : [object.material]
          ) as Array<{
            map?: unknown
            type?: string
            alphaTest?: number
            transparent?: boolean
            opacity?: number
          }>
          const hiveUID = object.userData.marroHiveUID
          if (typeof hiveUID === 'string') {
            marroHiveMaterials.push({
              uid: hiveUID,
              hasMap: materials.some((material) => Boolean(material?.map)),
              materialTypes: materials.map((material) => material?.type ?? ''),
            })
          }
          const firstMaterial = materials[0]
          const previewMaterial = {
            hasMap: materials.some((material) => Boolean(material?.map)),
            transparent: materials.some((material) => material?.transparent),
            opacity: firstMaterial?.opacity ?? 1,
          }
          const superfrogUID = object.userData.superfrogJungleUID
          const superfrogModel = object.userData.superfrogJungleModel
          if (typeof superfrogModel === 'string') {
            if (typeof superfrogUID === 'string') {
              superfrogJungleMaterials.push({
                uid: superfrogUID,
                model: superfrogModel,
                transparent: firstMaterial?.transparent ?? false,
                opacity: firstMaterial?.opacity ?? 1,
              })
            } else {
              previewMeshes.push({
                family: 'superfrogJungle',
                part: superfrogModel,
                ...previewMaterial,
              })
            }
          }
          if (hiveUID === null) {
            previewMeshes.push({
              family: 'marroHive',
              part: 'model',
              ...previewMaterial,
            })
          }
          const evergreenTreeUID = object.userData.evergreenTreeUID
          const part = object.userData.evergreenTreePart
          if (
            typeof evergreenTreeUID === 'string' &&
            (part === 'tree' || part === 'boulders' || part === 'base')
          ) {
            evergreenTreeMaterials.push({
              uid: evergreenTreeUID,
              part,
              hasMap: materials.some((material) => Boolean(material?.map)),
              materialTypes: materials.map((material) => material?.type ?? ''),
            })
          }
          if (
            evergreenTreeUID === null &&
            (part === 'tree' || part === 'boulders' || part === 'base')
          ) {
            previewMeshes.push({
              family: 'evergreenTree',
              part,
              ...previewMaterial,
            })
          }
          if (object.userData.snowEvergreenTreeUID === null) {
            previewMeshes.push({
              family: 'snowEvergreenTree',
              part: 'tree',
              ...previewMaterial,
            })
          }
          const ruinsUID = object.userData.ruinsUID
          const ruinsPart = object.userData.ruinsPart
          if (
            typeof ruinsUID === 'string' &&
            (ruinsPart === 'face' || ruinsPart === 'columns')
          ) {
            ruinsMaterials.push({
              uid: ruinsUID,
              part: ruinsPart,
              hasMap: materials.some((material) => Boolean(material?.map)),
              materialTypes: materials.map((material) => material?.type ?? ''),
            })
          }
          const roadWallUID = object.userData.roadWallUID
          const roadWallPart = object.userData.roadWallPart
          if (
            typeof roadWallUID === 'string' &&
            (roadWallPart === 'wall' || roadWallPart === 'road')
          ) {
            roadWallMaterials.push({
              uid: roadWallUID,
              part: roadWallPart,
              hasMap: materials.some((material) => Boolean(material?.map)),
              materialTypes: materials.map((material) => material?.type ?? ''),
            })
          }
          const marvelRuinUID = object.userData.marvelRuinUID
          const marvelRuinPart = object.userData.marvelRuinPart
          if (
            typeof marvelRuinUID === 'string' &&
            (marvelRuinPart === 'MarvelRuinLeft' ||
              marvelRuinPart === 'MarvelRuinFront' ||
              marvelRuinPart === 'MarvelRuinBack' ||
              marvelRuinPart === 'MarvelRuinFrontBroken' ||
              marvelRuinPart === 'MarvelRuinBackBroken' ||
              marvelRuinPart === 'MarvelRuinUpperFloor')
          ) {
            marvelRuinMaterials.push({
              uid: marvelRuinUID,
              part: marvelRuinPart,
              hasMap: materials.some((material) => Boolean(material?.map)),
              materialTypes: materials.map((material) => material?.type ?? ''),
            })
          }
          if (
            marvelRuinUID === null &&
            (marvelRuinPart === 'MarvelRuinLeft' ||
              marvelRuinPart === 'MarvelRuinFront' ||
              marvelRuinPart === 'MarvelRuinBack' ||
              marvelRuinPart === 'MarvelRuinFrontBroken' ||
              marvelRuinPart === 'MarvelRuinBackBroken' ||
              marvelRuinPart === 'MarvelRuinUpperFloor')
          ) {
            previewMeshes.push({
              family: 'marvelRuin',
              part: marvelRuinPart,
              ...previewMaterial,
            })
          }
        })
        const pieceOutlineUIDs: string[] = []
        const problemOutlineUIDs: string[] = []
        const inspectionPieceUIDs: string[] = []
        let tableHighlight: { q: number; r: number } | null = null
        get().scene.traverse((object) => {
          if (!object.visible) return
          if (Array.isArray(object.userData.pieceOutlineUIDs)) {
            pieceOutlineUIDs.push(...object.userData.pieceOutlineUIDs)
          }
          if (Array.isArray(object.userData.problemOutlineUIDs)) {
            problemOutlineUIDs.push(...object.userData.problemOutlineUIDs)
          }
          if (typeof object.userData.conflictInspectionUID === 'string') {
            inspectionPieceUIDs.push(object.userData.conflictInspectionUID)
          }
          if (!object.userData.tableHexHighlight) return
          const { q, r } = object.userData.tableHexHighlight
          tableHighlight = { q, r }
        })
        return {
          ready: getReady(),
          mapId: s.hexMap.id,
          mapName: s.hexMap.name,
          mapWidth: s.hexMap.width,
          mapLength: s.hexMap.length,
          mapOriginQ: s.hexMap.originQ ?? 0,
          mapOriginR: s.hexMap.originR ?? 0,
          conflictedPieceCount: s.conflictedPieceUIDs.length,
          undoCount: useBoundStore.temporal.getState().pastStates.length,
          pieceOutlineUIDs,
          problemOutlineUIDs,
          inspectionPieceUIDs,
          unsupportedPieceUIDs: [...s.unsupportedPieceUIDs],
          pieceCount: s.boardPieces.length,
          glyphs: s.boardPieces
            .filter(isGlyphBoardPiece)
            .map(({ uid, inventoryID, altitude, rotation, pieceCoords }) => ({
              uid,
              inventoryID,
              altitude,
              rotation,
              pieceCoords: { ...pieceCoords },
            })),
          roadWalls: s.boardPieces
            .filter(({ inventoryID }) => inventoryID === Pieces.roadWall)
            .map(({ uid, inventoryID, altitude, rotation, pieceCoords }) => ({
              uid,
              inventoryID,
              altitude,
              rotation,
              pieceCoords: { ...pieceCoords },
            })),
          objectiveMarkerCount: s.hexMap.objectiveMarkers?.length ?? 0,
          objectiveMarkerDraft: {
            size: s.objectiveMarkerDraft.size,
            style: s.objectiveMarkerDraft.style,
            content: { ...s.objectiveMarkerDraft.content },
            pinNumber: s.objectiveMarkerDraft.pinNumber,
          },
          objectiveMarkers: (s.hexMap.objectiveMarkers ?? []).map((marker) => ({
            ...marker,
            anchor: { ...marker.anchor },
            content: { ...marker.content },
          })),
          objectiveMarkerAnchors: (s.hexMap.objectiveMarkers ?? []).map(
            ({ uid, anchor }) => ({ uid, anchor: { ...anchor } }),
          ),
          objectiveMarkerPreviewUIDs,
          voidPieces: s.boardPieces
            .filter((piece) => isVoidMatPieceID(piece.inventoryID))
            .map((piece) => ({
              uid: piece.uid,
              inventoryID: piece.inventoryID,
              pieceCoords: { ...piece.pieceCoords },
              altitude: piece.altitude,
              rotation: piece.rotation,
            })),
          selectedObjectiveMarkerUID: s.selectedObjectiveMarkerUID,
          hexCount: Object.keys(s.boardHexes).length,
          landInstanceCounts: landInstances.reduce(
            (counts, item) => {
              counts[item.isFluid ? 'fluid' : 'solid'] += 1
              return counts
            },
            { solid: 0, fluid: 0 },
          ),
          landRenderer: hasPerHexLandRenderer() ? 'per-hex' : 'legacy',
          marroHiveMaterials,
          superfrogJungleMaterials,
          evergreenTreeMaterials,
          previewMeshes,
          ruinsMaterials,
          roadWallMaterials,
          marvelRuinMaterials,
          viewingLevel: s.viewingLevel,
          cameraMode: s.cameraMode,
          birdsEyeLook: s.birdsEyeLook,
          activePieceID: getPieceIDForPenMode(s.lastPenMode, s.lastPenSize),
          activeMode: s.lastPenMode,
          activeSize: s.lastPenSize,
          penMode: s.penMode,
          penPieceID: getPieceIDForPenMode(s.penMode, s.pieceSize),
          penModeRotation: s.penModeRotation,
          pieceSize: s.pieceSize,
          selectedPieceIDs: [...s.selectedPieceIDs],
          rotationPivot: isRotationPivotEnabled(s)
            ? (resolveRotationPivot(
                s.selectedPieceIDs,
                s.boardPieces,
                s.boardHexes,
                s.rotationPivot,
              ) ?? null)
            : null,
          hoveredPieceID: s.hoveredPieceID,
          isOrthoCam: s.isOrthoCam,
          cameraFov: camera instanceof PerspectiveCamera ? camera.fov : null,
          lighting: getLightingSnapshot(),
          placementPreview: getPlacementPreview(),
          hoveredHex: s.hoveredHex
            ? { q: s.hoveredHex.q, r: s.hoveredHex.r }
            : null,
          tableHighlight,
          placementGhosts,
          drag: getDragSnapshot(get().scene),
          dragCancelReason: getLastDragCancelReason(),
          ghostingOtherLevels: isVoidMatDragging(),
        }
      },
      isGraphicsTierReady: (tier) => {
        const state = useBoundStore.getState()
        if (
          state.graphicsTier !== tier ||
          state.textureLoadStatus === 'loading'
        ) {
          return false
        }
        const expectsPerHexRenderer =
          getLandRendererMode(
            state.effectiveGraphicsTier,
            isPerHexLandOverride,
          ) === 'per-hex'
        const { gl, size } = get()
        const bounds = gl.domElement.getBoundingClientRect()
        const canvasSizeMatches =
          Math.abs(bounds.width - size.width) < 0.5 &&
          Math.abs(bounds.height - size.height) < 0.5
        return (
          canvasSizeMatches && hasPerHexLandRenderer() === expectsPerHexRenderer
        )
      },
      listPieces: () =>
        useBoundStore.getState().boardPieces.map((bp) => ({
          uid: bp.uid,
          inventoryID: bp.inventoryID,
          altitude: bp.altitude,
          rotation: bp.rotation,
          pieceCoords: { ...bp.pieceCoords },
        })),
      startDragFrameLog,
      dragFrameLog: () => dragFrames,
      setSelectedPieceIDs: (ids) =>
        useBoundStore.getState().setSelectedPieceIDs(ids),
      rotateSelectedPieces: (direction) =>
        rotateSelectedPiecesWithWheel(direction),
      listMountedPieceGhosts: () => {
        const ghosts: Array<{
          inventoryID: string
          kind: 'drag' | 'operation' | 'pen'
          meshCount: number
        }> = []
        get().scene.traverse((object) => {
          const ghost = object.userData.pieceGhost
          const inventoryID =
            ghost?.inventoryID ?? object.userData.penPreviewPieceID
          if (!inventoryID) return
          let meshCount = 0
          object.traverse((child) => {
            if (child instanceof Mesh) meshCount += 1
          })
          ghosts.push({
            inventoryID,
            kind: ghost?.kind ?? 'pen',
            meshCount,
          })
        })
        return ghosts
      },
      shadowPreviewCasterCount: () => {
        let count = 0
        get().scene.traverse((object) => {
          if (!object.castShadow) return
          let current: Object3D | null = object
          while (current) {
            if (current.userData.shadowPreview || current.userData.pieceGhost) {
              count += 1
              return
            }
            current = current.parent
          }
        })
        return count
      },
      showPieceGhostCatalog: () => {
        const pieceCoords = { q: 0, r: 0, s: 0 }
        const catalogPieces = Object.keys(piecesSoFar).map(
          (inventoryID): BoardPiece => ({
            uid: `ghost-${inventoryID}`,
            inventoryID,
            altitude: 0,
            rotation: 0,
            pieceCoords,
          }),
        )
        const pointerHex = { ...pieceCoords, altitude: 0 }
        useBoundStore.setState({
          boardPieces: catalogPieces,
          piecePreviews: catalogPieces,
          dragPreview: {
            uid: catalogPieces[0].uid,
            startHex: pointerHex,
            grabbedHex: pointerHex,
            pointerHex,
            status: 'ok',
            reason: null,
            footprintHexes: [],
            previewBp: catalogPieces[0],
            members: catalogPieces.map((bp) => ({
              uid: bp.uid,
              pointerHex,
              status: 'ok',
              reason: null,
              footprintHexes: [],
              previewBp: bp,
              unsupported: false,
            })),
          },
        })
        return catalogPieces.map((bp) => bp.inventoryID)
      },
      dragPreviewMemberUIDs: () =>
        useBoundStore
          .getState()
          .dragPreview?.members?.map((member) => member.uid) ?? [],
      selectedDragMemberUIDs: (grabbedUID) => {
        const state = useBoundStore.getState()
        return (
          getDraggableSelectionGroup(
            state.selectedPieceIDs,
            grabbedUID,
            state.boardPieces,
            state.isShowStartZones,
            state.isShowGlyphs,
          )?.map((member) => member.uid) ?? []
        )
      },
      listPieceHexes: (uid) =>
        Object.values(useBoundStore.getState().boardHexes)
          .filter((hex) => hex.boardPieceUID === uid)
          .map(({ q, r, altitude, terrain }) => ({ q, r, altitude, terrain })),
      fortressBounds: (uid) => {
        const scene = get().scene
        scene.updateMatrixWorld(true)
        const box = new Box3()
        scene.traverse((object) => {
          if (object.userData.fortressUID !== uid) return
          object.traverse((child) => {
            if (!(child instanceof Mesh) || !child.visible) return
            const materials = Array.isArray(child.material)
              ? child.material
              : [child.material]
            if (materials.every((m) => m.colorWrite === false)) return
            box.expandByObject(child, true)
          })
        })
        if (box.isEmpty()) return null
        return {
          min: round4Vector(box.min),
          max: round4Vector(box.max),
        }
      },
      listRenderedObjectiveMarkerUIDs: () => {
        const uids: string[] = []
        get().scene.traverse((object) => {
          const uid = object.userData.objectiveMarkerUID
          if (typeof uid === 'string') uids.push(uid)
        })
        return uids
      },
      listRenderedGlyphUIDs: () => {
        const uids: string[] = []
        get().scene.traverse((object) => {
          const uid = object.userData.glyphPieceUID
          if (typeof uid === 'string') uids.push(uid)
        })
        return uids
      },
      getRenderedObjectiveMarkerTextQuaternion: (uid) => {
        let quaternion: [number, number, number, number] | null = null
        get().scene.traverse((object) => {
          if (object.userData.objectiveMarkerTextUID === uid) {
            object.updateWorldMatrix(true, false)
            const worldQuaternion = object.getWorldQuaternion(new Quaternion())
            quaternion = [
              round4(worldQuaternion.x),
              round4(worldQuaternion.y),
              round4(worldQuaternion.z),
              round4(worldQuaternion.w),
            ]
          }
        })
        return quaternion
      },
      getRenderedObjectiveMarkerTextLayout: (uid) => {
        const scene = get().scene
        scene.updateMatrixWorld(true)
        let text: (typeof scene.children)[number] | undefined
        let face: (typeof scene.children)[number] | undefined
        scene.traverse((object) => {
          if (object.userData.objectiveMarkerTextUID === uid) text = object
          if (object.userData.objectiveMarkerFaceUID === uid) face = object
        })
        if (!text || !face) return null
        const textBounds = new Box3().setFromObject(text)
        const faceBounds = new Box3().setFromObject(face)
        if (textBounds.isEmpty() || faceBounds.isEmpty()) return null
        return {
          isBillboard: text.userData.isBillboard === true,
          textBounds: {
            min: round4Vector(textBounds.min),
            max: round4Vector(textBounds.max),
          },
          markerFaceMaxY: round4(faceBounds.max.y),
        }
      },
      cameraQuaternion: () => {
        const camera = get().camera
        camera.updateMatrixWorld()
        const quaternion = camera.getWorldQuaternion(new Quaternion())
        return [
          round4(quaternion.x),
          round4(quaternion.y),
          round4(quaternion.z),
          round4(quaternion.w),
        ]
      },
      screenPosOfHex: ({ q, r, altitude, surface = 'solid' }) => {
        const {
          x,
          y: hexY,
          z,
        } = getBoardHex3DCoords({
          q,
          r,
          s: -q - r,
          altitude,
        })
        const y =
          surface === 'fluid'
            ? hexY -
              (HEXGRID_HEX_HEIGHT -
                HEXGRID_HEX_HEIGHT * HEXGRID_HEXCAP_FLUID_SCALE) +
              0.001
            : hexY
        return project(x, y, z)
      },
      screenPosOfHexEdge: ({ q, r, altitude, edge, surface = 'solid' }) => {
        const center = getBoardHex3DCoords({ q, r, s: -q - r, altitude })
        const neighbor = hexUtilsGetNeighborForRotation(edge)
        const offset = cubeToPixel(neighbor)
        const y =
          surface === 'fluid'
            ? center.y -
              (HEXGRID_HEX_HEIGHT -
                HEXGRID_HEX_HEIGHT * HEXGRID_HEXCAP_FLUID_SCALE) +
              0.001
            : center.y
        return project(
          center.x + offset.x * 0.35,
          y,
          center.z + offset.y * 0.35,
        )
      },
      screenPosOfShipDeck: (uid, section) => {
        const bounds = new Box3()
        get().scene.traverse((object) => {
          if (
            object instanceof Mesh &&
            object.userData.shipDeckUID === uid &&
            object.userData.shipDeckSection === section
          ) {
            bounds.union(new Box3().setFromObject(object))
          }
        })
        if (bounds.isEmpty()) return null
        const center = bounds.getCenter(new Vector3())
        // the deck's top surface, where a click lands on it from above
        return project(center.x, bounds.max.y, center.z)
      },
      screenPosOfVoidMatHalfHex: (uid) => {
        const bp = useBoundStore
          .getState()
          .boardPieces.find((piece) => piece.uid === uid)
        if (!bp || bp.inventoryID !== Pieces.voidMat) return null
        // Template (1, -1) is the middle of an outline edge: a half hex, and
        // nudged toward the mat so the point sits well inside the outline.
        const [dx, dz] = voidMatPoint(1, -0.7)
        const angle = (bp.rotation * -Math.PI) / 3
        const origin = getBoardHex3DCoords({ ...bp.pieceCoords, altitude: 0 })
        return project(
          origin.x + dx * Math.cos(angle) + dz * Math.sin(angle),
          0,
          origin.z - dx * Math.sin(angle) + dz * Math.cos(angle),
        )
      },
      screenPosOfPiece: (uid) => {
        const { boardPieces, boardHexes } = useBoundStore.getState()
        const bp = boardPieces.find((piece) => piece.uid === uid)
        if (!bp) return null
        if (bp.inventoryID === Pieces.deflectorShield) {
          // The middle of its span (the edge between the two hexes it passes
          // between), halfway up: away from the pylon tabs at its ends.
          const ends = getPortAddonEnds(bp)
          if (ends && ends.length === 2) {
            const from = cubeToPixel(ends[0].coords)
            const to = cubeToPixel(ends[1].coords)
            const { yBaseCap } = getBoardHex3DCoords({
              ...bp.pieceCoords,
              altitude: bp.altitude + 1,
            })
            return project(
              (from.x + to.x) / 2,
              yBaseCap + 4 * HEXGRID_HEX_HEIGHT,
              (from.y + to.y) / 2,
            )
          }
        }
        if (
          bp.inventoryID === Pieces.voidMat ||
          bp.inventoryID === Pieces.voidMarker
        ) {
          // The origin's exposed table hex represents either void piece.
          const { x, z } = getBoardHex3DCoords({
            ...bp.pieceCoords,
            altitude: 0,
          })
          return project(x, 0, z)
        }
        if (isLaurWallAddonPieceID(bp.inventoryID)) {
          const feature = getLaurAddonFeaturePoint(bp.pieceCoords, bp.rotation)
          if (feature) {
            const { yWithBase } = getBoardHex3DCoords({
              ...bp.pieceCoords,
              altitude: bp.altitude + 1,
            })
            return project(feature.x, yWithBase, feature.z)
          }
        }
        if (
          bp.inventoryID === Pieces.tree10 ||
          bp.inventoryID === Pieces.tree11 ||
          bp.inventoryID === Pieces.tree12
        ) {
          const point = screenPosOfModel(
            (object) =>
              object.userData.evergreenTreeUID === uid &&
              object.userData.evergreenTreePart === 'tree',
          )
          if (point) return point
        }
        if (bp.inventoryID === Pieces.palm14) {
          const point = screenPosOfModel(
            (object) => object.userData.superfrogJungleUID === uid,
          )
          if (point) return point
        }
        if (bp.inventoryID === Pieces.castleWallStraight) {
          const point = screenPosOfModel((object) => {
            let ancestor: Object3D | null = object
            while (ancestor) {
              if (ancestor.userData.fortressUID === uid) return true
              ancestor = ancestor.parent
            }
            return false
          })
          if (point) return point
        }
        if (bp.inventoryID === Pieces.glacier1) {
          const point = screenPosOfModel(
            (object) => object.userData.obstacleModelUID === uid,
          )
          if (point) return point
        }
        const anchor = getBoardHex3DCoords({
          ...bp.pieceCoords,
          altitude: bp.altitude + 1,
        })
        if (bp.inventoryID === Pieces.battlement) {
          // The battlement sits just inside the edge, not across it, so aim at
          // the middle of its rendered mesh.
          const vsBounds = new Box3()
          get().scene.updateMatrixWorld(true)
          get().scene.traverse((object) => {
            if (object.userData.fortressUID !== uid) return
            object.traverse((child) => {
              if (child instanceof Mesh && child.visible) {
                vsBounds.expandByObject(child, true)
              }
            })
          })
          if (!vsBounds.isEmpty()) {
            const center = vsBounds.getCenter(new Vector3())
            return project(center.x, center.y, center.z)
          }
          return null
        }
        if (bp.inventoryID === Pieces.roadWall) {
          const bounds = new Box3()
          get().scene.traverse((object) => {
            if (object instanceof Mesh && object.userData.roadWallUID === uid) {
              bounds.union(new Box3().setFromObject(object))
            }
          })
          if (!bounds.isEmpty()) {
            const center = bounds.getCenter(new Vector3())
            // Inset from the bounds edge so the projected point hits the wall.
            center.z = bounds.min.z + 0.01
            return project(center.x, center.y, center.z)
          }
          const offset = getRoadWallOptions(bp.rotation)
          const heightOffset = getRoadWallHeightOffset(
            isPieceSeatedOnFluid(bp, boardHexes, boardPieces),
          )
          return project(
            anchor.x + offset.xAdd,
            anchor.y - HEXGRID_HEX_HEIGHT + heightOffset,
            anchor.z + offset.zAdd,
          )
        }
        if (
          bp.inventoryID === Pieces.ladder ||
          bp.inventoryID === Pieces.ropeLadder
        ) {
          const bounds = new Box3()
          get().scene.traverse((object) => {
            if (
              object.userData.boardPieceUID === uid &&
              object.userData.inventoryID === bp.inventoryID
            ) {
              bounds.union(new Box3().setFromObject(object))
            }
          })
          if (!bounds.isEmpty()) {
            const center = bounds.getCenter(new Vector3())
            return project(center.x, center.y, center.z)
          }
        }
        if (
          bp.inventoryID === Pieces.ruins2 ||
          bp.inventoryID === Pieces.ruins3
        ) {
          return screenPosOfRuins(uid)
        }
        const hex = getPieceTopHex(bp, boardHexes)
        // Pieces with no grid expansion (e.g. Laur wall add-ons) render
        // straight from boardPieces: fall back to the placement hex.
        const { x, y, z } = getBoardHex3DCoords(
          hex ?? { ...bp.pieceCoords, altitude: bp.altitude + 1 },
        )
        return project(x, y, z)
      },
      raycastPieceUIDsAt,
      selectionEligibleUIDs: () => {
        const state = useBoundStore.getState()
        const visibleUIDs = new Set(
          getVisibleSelectionPieces(
            state.boardPieces,
            state.boardHexes,
            state.viewingLevel,
            state.isShowStartZones,
            state.isShowGlyphs,
          )
            .filter(
              (piece) =>
                piecesSoFar[piece.inventoryID]?.terrain !==
                HexTerrain.startZone,
            )
            .map((piece) => piece.uid),
        )
        for (const piece of state.boardPieces) {
          if (
            isVoidMatPieceID(piece.inventoryID) &&
            piece.altitude <= state.viewingLevel
          ) {
            visibleUIDs.add(piece.uid)
          }
        }
        const birdsEyeLevels =
          state.cameraMode === 'birdsEye'
            ? getBirdsEyeDisplayedLevels({
                boardPieces: state.boardPieces,
                boardHexes: state.boardHexes,
              })
            : undefined
        return state.boardPieces
          .filter((piece) => {
            if (!visibleUIDs.has(piece.uid)) return false
            if (
              piecesSoFar[piece.inventoryID]?.terrain === HexTerrain.startZone
            ) {
              return false
            }
            if (!birdsEyeLevels) return true
            const level = birdsEyeLevels.get(piece.uid)
            return (
              level !== undefined &&
              classifyBirdsEyeLevel(level, state.viewingLevel, false) ===
                'current'
            )
          })
          .map((piece) => piece.uid)
      },
      screenPosOfObjectiveMarker: (uid) => {
        const state = useBoundStore.getState()
        const marker = state.hexMap.objectiveMarkers?.find(
          (item) => item.uid === uid,
        )
        if (
          !marker ||
          !isObjectiveMarkerVisibleAtLevel(marker, state.viewingLevel)
        ) {
          return null
        }
        const position = getObjectiveMarker3DPosition(marker, state.boardHexes)
        return position ? project(position.x, position.y, position.z) : null
      },
      setCamera: async (position, target) => {
        const { controls, invalidate } = get()
        ;(controls as CameraControls | null)?.setLookAt(
          ...position,
          ...target,
          false, // no transition: land exactly where asked
        )
        invalidate()
        // The camera object only picks the move up on the next rendered frame.
        // Wait two, so the next screenPos call (and the ready signal) see it.
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        })
      },
      cameraPose: () => {
        const { controls, camera } = get()
        const cameraControls = controls as CameraControls | null
        if (!cameraControls) return null
        return {
          position: round4Vector(camera.position),
          target: round4Vector(cameraControls.getTarget(new Vector3())),
          zoom: round4(camera.zoom),
        }
      },
      shadowMapEnabled: () => get().gl.shadowMap.enabled,
      setPen: (penMode, size, rotation, preserveSelection) => {
        const store = useBoundStore.getState()
        store.togglePenMode(penMode, { preserveSelection })
        store.togglePieceSize(size)
        if (rotation !== undefined) {
          store.togglePenModeRotation(rotation)
        }
      },
      setObjectiveMarkerDragPreview: (uid) => {
        const state = useBoundStore.getState()
        const marker = state.hexMap.objectiveMarkers?.find(
          (item) => item.uid === uid,
        )
        if (marker) {
          state.setObjectiveMarkerDragPreview({ marker, status: 'ok' })
        }
      },
      paintPiece: (inventoryID, coords, altitude, rotation = 0) => {
        const piece = piecesSoFar[inventoryID]
        if (!piece) return false
        return !useBoundStore.getState().paintTile({
          piece,
          clickedHexCoords: coords,
          altitude,
          rotation,
        })
      },
      setLookBackgroundColor: (color) =>
        useBoundStore.getState().setLookSettings({ backgroundColor: color }),
      seedActionLog: (count) => {
        const state = useBoundStore.getState()
        for (
          let index = 0;
          index < Math.min(200, Math.max(0, count));
          index++
        ) {
          state.recordActionLog({
            type: 'place',
            pieceName: '1-hex Grass',
          })
        }
      },
      deselectObjectiveMarker: () =>
        useBoundStore.getState().setSelectedObjectiveMarkerUID(null),
      stats: () => {
        const { calls, triangles, frame: frames } = get().gl.info.render
        return { calls, triangles, frames }
      },
    }
    window.__TEST__ = bridge
    return () => {
      stopDragFrames?.()
      window.__TEST__ = undefined
    }
  }, [get])

  return null
}
