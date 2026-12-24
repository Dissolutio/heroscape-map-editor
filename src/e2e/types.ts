/** A point in CSS pixels, relative to the canvas's top-left corner. */
export type ScreenPoint = { x: number; y: number }

export type E2ESnapshot = {
  ready: boolean
  mapId: string
  mapName: string
  mapWidth: number
  mapLength: number
  mapOriginQ: number
  mapOriginR: number
  conflictedPieceCount: number
  undoCount: number
  pieceOutlineUIDs: string[]
  problemOutlineUIDs: string[]
  inspectionPieceUIDs: string[]
  /** The derived amber (unsupported) set, in board order. Read-only. */
  unsupportedPieceUIDs: string[]
  pieceCount: number
  glyphs: E2EPieceSummary[]
  roadWalls: E2EPieceSummary[]
  objectiveMarkerCount: number
  objectiveMarkerDraft: {
    size: 1 | 2
    style: 'black' | 'white'
    content: { kind: 'number'; value: number } | { kind: 'text'; value: string }
    pinNumber: boolean
  }
  objectiveMarkers: Array<{
    uid: string
    anchor: { q: number; r: number; s: number; altitude: number }
    size: 1 | 2
    rotation: 0 | 1 | 2 | 3 | 4 | 5
    style: 'black' | 'white'
    content: { kind: 'number'; value: number } | { kind: 'text'; value: string }
    name?: string
  }>
  objectiveMarkerAnchors: Array<{
    uid: string
    anchor: { q: number; r: number; s: number; altitude: number }
  }>
  objectiveMarkerPreviewUIDs: string[]
  voidPieces: Array<{
    uid: string
    inventoryID: string
    pieceCoords: { q: number; r: number; s: number }
    altitude: number
    rotation: number
  }>
  selectedObjectiveMarkerUID: string | null
  hexCount: number
  landInstanceCounts: { solid: number; fluid: number }
  landRenderer: 'legacy' | 'per-hex'
  marroHiveMaterials: Array<{
    uid: string
    hasMap: boolean
    materialTypes: string[]
  }>
  superfrogJungleMaterials: Array<{
    uid: string
    model: string
    transparent: boolean
    opacity: number
  }>
  evergreenTreeMaterials: Array<{
    uid: string
    part: 'tree' | 'boulders' | 'base'
    hasMap: boolean
    materialTypes: string[]
  }>
  previewMeshes: Array<{
    family:
      | 'marroHive'
      | 'superfrogJungle'
      | 'evergreenTree'
      | 'snowEvergreenTree'
      | 'marvelRuin'
    part: string
    hasMap: boolean
    transparent: boolean
    opacity: number
  }>
  ruinsMaterials: Array<{
    uid: string
    part: 'face' | 'columns'
    hasMap: boolean
    materialTypes: string[]
  }>
  roadWallMaterials: Array<{
    uid: string
    part: 'wall' | 'road'
    hasMap: boolean
    materialTypes: string[]
  }>
  marvelRuinMaterials: Array<{
    uid: string
    part:
      | 'MarvelRuinLeft'
      | 'MarvelRuinFront'
      | 'MarvelRuinBack'
      | 'MarvelRuinFrontBroken'
      | 'MarvelRuinBackBroken'
      | 'MarvelRuinUpperFloor'
    hasMap: boolean
    materialTypes: string[]
  }>
  viewingLevel: number
  cameraMode: 'free' | 'birdsEye'
  birdsEyeLook: 'models' | 'flatTiles'
  activePieceID: string
  activeMode: string
  activeSize: number
  penMode: string
  penPieceID: string
  penModeRotation: number
  pieceSize: number
  selectedPieceIDs: string[]
  rotationPivot: {
    coords: { q: number; r: number; s: number }
    surfaceAltitude: number
  } | null
  hoveredPieceID: string
  isOrthoCam: boolean
  cameraFov: number | null
  lighting: {
    keyDirection: [number, number, number]
    keyColor: string
    keyIntensity: number
  } | null
  placementPreview: {
    status: 'ok' | 'conflict' | 'blocked'
    reason: string | null
    footprintCount: number
    unsupported: boolean
    altitude: number | null
    rotation: number | null
  } | null
  hoveredHex: { q: number; r: number } | null
  /** Infinite maps: the empty table hex that is lit under the pointer. */
  tableHighlight: { q: number; r: number } | null
  placementGhosts: Array<{
    pieceID: string
    coords: { q: number; r: number; s: number }
    altitude: number
  }>
  ghostingOtherLevels: boolean
  /** A piece press or drag in progress (drag-to-move), or null. */
  drag: E2EDragSnapshot | null
  /** Why the last press ended without a drop, or null. */
  dragCancelReason: string | null
}

/** One rendered frame of a drag, from startDragFrameLog. */
export type E2EDragFrame = {
  state: 'idle' | 'pressed' | 'dragging'
  time: number
  /** What draws the moving piece: `flat:`, `land3d:`, `model:`, `motion`. */
  visuals: string[]
  /** Where the held point of the drag ghost is drawn, in canvas pixels. */
  held: { x: number; y: number } | null
}

export type E2EDragSnapshot = {
  /** 'pressed' until the pointer moves past the click tolerance. */
  state: 'pressed' | 'dragging'
  /** The drop's status at the current target, or null with no target. */
  targetStatus: 'ok' | 'conflict' | 'blocked' | null
  reason: string | null
  /** Whether the dragged Laur add-on lacks required support ports. */
  unsupported: boolean
  /** Hexes in the target footprint, off-map ones included (0: no target). */
  footprintCount: number
  /** The hex under the pointer (the dragged piece itself is see-through). */
  targetHex: { q: number; r: number; s: number; altitude: number } | null
  /** The grabbed hex, where the blue ring and the arrow start. */
  startHex: { q: number; r: number; s: number; altitude: number } | null
  /** That hex of the piece where it would land, where the arrow ends. */
  grabbedHex: { q: number; r: number; s: number; altitude: number } | null
  /** How far each drawn ghost is from its footprint, in hex radii. */
  ghostOffsets: number[]
  flatTileMapPieceUIDs: string[]
  flatTileSymbols: Array<{
    uid: string
    inventoryID: string
    rotation: number
    fillColor: string
    borderColor: string
    decorations: string[]
    labels: string[]
  }>
}

export type E2ECameraPose = {
  position: [number, number, number]
  target: [number, number, number]
  zoom: number
}

export type E2EPieceSummary = {
  uid: string
  inventoryID: string
  altitude: number
  rotation: number
  pieceCoords: { q: number; r: number; s: number }
}

/**
 * Browser-automation hooks installed on `window.__TEST__` only in e2e mode.
 * Every return value is JSON-serializable so it can cross `page.evaluate`.
 */
export type E2ETestBridge = {
  snapshot: () => E2ESnapshot
  flatTileRecipe: (
    inventoryID: string,
    rotation?: number,
  ) => {
    fillColor: string
    borderColor: string
    decorations: string[]
    labels: string[]
  } | null
  flatBirdsEyeLayers: () => Record<
    'lower' | 'current' | 'ghost',
    {
      pieceUIDs: string[]
      pieceStyles: Record<string, string>
      chunkCount: number
      materialOpacities: number[]
      pieceOpacities: Record<string, number>
    } | null
  >
  birdsEyeLayers: () => Record<
    'lower' | 'current' | 'ghost',
    {
      pieceUIDs: string[]
      materialOpacities: number[]
      instanceCount: number
      pieceOpacities: Record<string, number>
      /** One entry per drawn marker, so a marker drawn twice shows up. */
      objectiveMarkerUIDs: string[]
    } | null
  >
  /** Whether the requested tier's texture load and renderer switch are done. */
  isGraphicsTierReady: (tier: 'low' | 'medium' | 'high') => boolean
  listPieces: () => E2EPieceSummary[]
  setSelectedPieceIDs: (ids: string[]) => void
  rotateSelectedPieces: (direction: 1 | -1) => boolean
  listMountedPieceGhosts: () => Array<{
    inventoryID: string
    kind: 'drag' | 'operation' | 'pen'
    meshCount: number
  }>
  shadowPreviewCasterCount: () => number
  /** Active scene transforms used for short, presentation-only turns. */
  rotationPresentations: () => Array<{
    kind: 'placed' | 'preview'
    uid?: string
    matrix: number[]
    rotationOffset?: number
  }>
  pieceOutlineSample: (uid: string) => number[] | null
  /** Start recording every rendered frame; restarts an earlier log. */
  startDragFrameLog: () => void
  dragFrameLog: () => E2EDragFrame[]
  /** Show every catalogue piece as a drag ghost and an operation preview. */
  showPieceGhostCatalog: () => string[]
  dragPreviewMemberUIDs: () => string[]
  selectedDragMemberUIDs: (grabbedUID: string) => string[]
  listPieceHexes: (
    uid: string,
  ) => Array<{ q: number; r: number; altitude: number; terrain: string }>
  /**
   * World bounds of a fortress piece's visible 3D model (castle base, wall,
   * arch, ladder or battlement), rounded to 4
   * places, or null when none is mounted. Invisible click targets are left
   * out.
   */
  fortressBounds: (uid: string) => {
    min: [number, number, number]
    max: [number, number, number]
  } | null
  /** UIDs mounted in the 3D objective-marker layer. */
  listRenderedObjectiveMarkerUIDs: () => string[]
  /** UIDs whose 3D glyph models are mounted. */
  listRenderedGlyphUIDs: () => string[]
  /** The rendered objective-marker text's world quaternion, or null. */
  getRenderedObjectiveMarkerTextQuaternion: (
    uid: string,
  ) => [number, number, number, number] | null
  /** Text and marker-face world bounds, for verifying billboard clearance. */
  getRenderedObjectiveMarkerTextLayout: (uid: string) => {
    isBillboard: boolean
    textBounds: { min: [number, number, number]; max: [number, number, number] }
    markerFaceMaxY: number
  } | null
  /** The camera's world quaternion. */
  cameraQuaternion: () => [number, number, number, number]
  /** Where to click the canvas to hit a placed piece, or null. */
  screenPosOfPiece: (uid: string) => ScreenPoint | null
  /** Piece UIDs hit by a screen-space ray, nearest first. */
  raycastPieceUIDsAt: (point: ScreenPoint, includeOccluded: boolean) => string[]
  /** Pieces eligible for selection at the current viewing level. */
  selectionEligibleUIDs: () => string[]
  /**
   * A point on a Void Mat's printed half hexes (outside its full hexes, inside
   * its outline), or null. Follows the mat's rotation.
   */
  screenPosOfVoidMatHalfHex: (uid: string) => ScreenPoint | null
  /**
   * Where to point at a placed ship's deck section (its own mesh, the top of
   * the notch hex), or null.
   */
  screenPosOfShipDeck: (
    uid: string,
    section: 'forward' | 'aft',
  ) => ScreenPoint | null
  /** Where to click the canvas to hit a rendered objective marker, or null. */
  screenPosOfObjectiveMarker: (uid: string) => ScreenPoint | null
  /** Where to click the canvas to hit a hex's top surface, or null. */
  screenPosOfHex: (hex: {
    q: number
    r: number
    altitude: number
    surface?: 'solid' | 'fluid'
  }) => ScreenPoint | null
  /** A point just inside one of a hex's six edges. */
  screenPosOfHexEdge: (hex: {
    q: number
    r: number
    altitude: number
    edge: number
    surface?: 'solid' | 'fluid'
  }) => ScreenPoint | null
  /**
   * Instantly (no animation) move the camera. Resolves once the move has been
   * rendered, so await it. Needs the tab visible (rAF does not run in hidden
   * tabs).
   */
  setCamera: (
    position: [number, number, number],
    target: [number, number, number],
  ) => Promise<void>
  /** Where the camera is and looks (rounded), to check it did not move. */
  cameraPose: () => E2ECameraPose | null
  shadowMapEnabled: () => boolean
  /** Set pen controls for test setup only. */
  setPen: (
    penMode: string,
    size: number,
    rotation?: number,
    preserveSelection?: boolean,
  ) => void
  setObjectiveMarkerDragPreview: (uid: string) => void
  /** Place a piece through the paint action when pointer hit-testing is occluded. */
  paintPiece: (
    inventoryID: string,
    coords: { q: number; r: number; s: number },
    altitude: number,
    rotation?: number,
  ) => boolean
  setLookBackgroundColor: (color: string) => void
  seedActionLog: (count: number) => void
  deselectObjectiveMarker: () => void
  stats: () => { calls: number; triangles: number; frames: number }
}
