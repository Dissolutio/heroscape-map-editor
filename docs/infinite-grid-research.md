# Infinite grid research

Research against `dev` at `e518266eadfe75a58a2e137bb9fa63072008ee75`
(2026-12-21). This is a design recommendation, not an implementation or a
performance claim.

## Conclusion

Yes, Hexoscape can offer a grid with no visible map boundary and derive a
finite extent from its contents. It is not just a rendering change: empty
table hexes currently supply both the pick targets and the placement boundary,
and several print and camera paths derive their geometry from them.

Recommend **(a), a sparse logical board with a virtual table**, introduced
incrementally behind the existing bounded behavior. Keep piece and marker
coordinates fixed in world space. Compute separate, finite content, print,
camera and lighting bounds; never continuously fit the camera while editing.
Keep an explicit legacy boundary when opening an old file until the user opts
into the new behavior. This avoids silently changing existing maps, their
padding, and the documented Resize / Shift behavior. The exact product choice
of whether old boundaries remain editable after conversion needs owner review.

The desktop and mobile mockups show an unbounded-looking background, not a
proof that the current grid can be made unbounded. The HTML mockup draws a
finite 41-by-31 canvas loop, with muted background cells
(`docs/mockups/editor.html:24-25`). Its flat 2D drawing does not exercise R3F
picking, shadows, or perspective. No prototype or frame-time measurement was
made for the initial research spike; the follow-up characterization run is
recorded below. Shader performance and visual quality remain open.

## Today: source and consumers

The references below identify the relevant contracts and their entry points,
not every indirect call to `boardHexes`. Line numbers refer to the revision
above. `width` and `length` are hex counts, not world-space dimensions.

### Map, coordinates and placement

- `src/types.ts:5-28,30-34,39-67`: a persisted `MapFileState` has `hexMap`,
  `boardPieces`, and optional saved selections. `HexMap` requires shape,
  length and width; rectangle `originQ`/`originR` are optional. `boardHexes`
  is derived, indexed by altitude and cube coordinates. Objective markers
  live in `hexMap`, not in `boardPieces`; bounds based only on pieces would
  omit them.
- `src/store/map-slice.ts:210-225` starts with rectangle metadata 20 by 20.
  `src/layout/CreateMapFormDialog.tsx:81-90,140-149,171-184,238-285`
  offers rectangle length/width or hexagon size. The generators in
  `src/utils/map-gen.tsx:20-53,67-102` create the metadata and table.
  UI limits are 40 per rectangle dimension and hexagon size 32
  (`src/utils/constants.ts:52-54`).
- `src/utils/hex-gen.ts:5-47` generates an **empty altitude-zero `BoardHex`
  for every table cell**. `src/utils/hex-utils.ts:98-137` generates an odd-r
  rectangle or a radius-based hexagon, with origins. Despite parameter names
  in the generator, callers pass length as the row count and width as the
  column count. `src/utils/map-utils.ts:273-278` keys cells as
  `altitude~q~r`.
- Cube coordinates are signed, satisfy `q+r+s=0`, and are already routinely
  negative even on an origin-zero rectangle. Odd-r is an offset coordinate,
  not cube q (`src/utils/hex-utils.ts:31-45,124-137`); odd/even and negative
  rows matter when translating a rectangle. World X/Z come from
  `cubeToPixel`, Y from altitude times 0.35
  (`src/utils/map-utils.ts:129-135`, `src/utils/constants.ts:36`).
  Preserve absolute integer coordinates and piece rotations; don't clamp q,
  r or world X/Z to zero.
- `src/data/placement.ts:150-191,354-391,585-620` requires a usable
  `BoardHex` pointer target and rejects footprints without level-zero table
  hexes. Battlements and road walls are special: their stored anchor can be
  outside the table. `src/data/addPiece.ts:87,139-168,300-309,947-974` writes
  derived occupancy and detects displacement; start zones and some add-ons
  are represented by pieces, not ordinary occupied hexes. Movement,
  removal and conflict rebuild use this same board
  (`src/data/movePieces.ts:48-177`, `src/data/removePiece.ts:23-46,126-150`,
  `src/store/map-slice.ts:231-243,245-270`).
- `src/data/hexGrid/edgesAndNodes.ts:20-33,52-69,92-118` canonicalizes
  signed integer cube-based edge/node IDs independently of map dimensions.
  `src/data/hexGrid/pieceFootprints.ts:8-16` and
  `src/data/hexGrid/pieceFeatures.ts:150-180,539-566` define footprints and
  features. `src/data/hexGrid/pieceCells.ts:251-258,367-403,452-518,774-833`
  connects them to occupancy and a cached piece index; it still consults
  `boardHexes` for support and conflicts. A sparse table must preserve those
  semantics, including empty table support, walls, Laur add-ons, fluid
  seating, clearance and displaced owners. It must not infer bounds from
  ordinary occupied hexes alone.
- `src/data/fitMapToPieces.ts:19-24,453-470,542-557` fits complete table
  footprints, including markers and special pieces. Existing load growth
  preserves piece coordinates, but has bounded expansion and can drop
  outliers (`src/data/buildupMap.ts:407-424`); rectangle fit cap is normally
  48 and hexagon fit radius 35, with existing larger dimensions respected
  (`src/data/fitMapToPieces.ts:22-24,227-242,287-296`). This protection
  cannot simply be removed in favor of allocating a huge rectangle.
- `src/data/resizeMap.ts:14-34,70-78`,
  `src/data/shiftAllPieces.ts:15-65`,
  `src/data/convertMapShape.ts:108-127,321-382`, and
  `src/controls/ResizeShiftPanel.tsx:95-106,125-180,188-205,218-295`
  implement resizing, guarded shifts, trim and normalization. Shift moves
  markers as well as pieces, refuses the whole operation if either leaves
  the boundary, and rebuilds the board. Trim can translate coordinates;
  it is not merely hiding empty cells. Shape conversion is exposed in
  `src/hooks/useConvertMapShape.ts:15-40` and
  `src/layout/EditMapFormDialog.tsx:150-157`.
- Marker placement has its own boundary check using `mapTableHexes`:
  `src/world/MapDisplay3D.tsx:168-171,232-242`,
  `src/world/ObjectiveMarkerPlacementPreview.tsx:41`, and
  `src/world/drag/objectiveMarkerDragController.ts:99`. Marker controls use
  it at `src/controls/ObjectiveMarkerControls.tsx:51`, as do store actions
  at `src/store/map-slice.ts:1022,1064,1107`. Change these with ordinary
  piece placement, including the marker's whole footprint.

### View, picking and shadows

- `src/world/MapDisplay3D.tsx:150-153,221-227,243-270` sorts the derived
  hexes, sizes the table and renders empty hex instances inside the map
  group. `src/world/maphex/instance/EmptyHex.tsx:36-62,96-146` provides
  hover, click, painting, void-mat selection and drag targets. A decorative
  shader alone does not provide any of those interactions. Piece picking,
  previews and drag also use the existing board:
  `src/world/mapDisplayClickHandler.tsx:186-200`,
  `src/world/drag/dragController.ts` and `src/world/PiecePreview.tsx`.
- `src/utils/map-utils.ts:33-81` calculates world dimensions and height from
  all board hexes, including empty table cells. `src/world/World.tsx:307,358,
  581-592` uses those dimensions; `src/world/TableSurfaceMesh.tsx:6-46`
  creates a finite, dimension-sized shadow receiver positioned relative to
  zero. Nonzero/negative origins need an actual center, not just width and
  length. The receiver is hidden with lights off, hidden tabletop, or a
  transparent picture.
- `src/utils/camera-utils.ts:24-49` refreshes instance bounds then fits the
  map group; `src/world/camera/AutoZoomToMap.tsx:11-17,26-53` auto-fits on
  mount or map ID change, not on every placement. Explicit zoom also comes
  from `src/controls/useApplyHotkeys.tsx:190,250-251` and the camera pill
  (`src/controls/CameraPill.tsx:46`). Piece and selection zoom
  use occupancy and dimensions (`src/utils/camera-utils.ts:71-104,108-163`,
  `src/controls/SelectedPieceControls.tsx:324,588-589`,
  `src/layout/PiecesGridDialog.tsx:103,124-137`). Empty, overlay-only and
  distant add-on bounds need deliberate handling.
- `src/world/Lights.tsx:74-76,89-102` fits the directional shadow camera to
  board/piece bounds. An infinite visible ground must not become an infinite
  shadow or zoom-to-map bound. `src/world/camera/MyCameraControls.tsx:66-73`
  also imposes a maximum distance of 100; very large maps need an explicit
  framing/clipping policy, not just bigger bounds.

### Persistence, import and export

- JSON and gzip downloads serialize `hexMap`, `boardPieces`, and saved
  selections, not `boardHexes` (`src/layout/DownloadMapFileButtons.tsx:15-24,
  40-55`). Autosave does likewise (`src/local-storage/mapAutosave.ts:71-74,
  173-177,191-209`); local loading validates a `HexMap`
  (`src/local-storage/get-local-item.ts:32-46`). The current validator requires
  the dimension keys (`src/utils/type-checker.ts:3-11`).
- `src/data/buildupMap.ts:358-440,463-479` migrates old hexagon version
  semantics, normalizes legacy origin, drops unknown/duplicate/out-of-fit
  pieces, fits the map, generates the table, and replays pieces. It also
  handles seated base merges and reports dropped markers/pieces and adjusted
  dimensions. Load entry points include `src/hooks/useAutoLoadMapFile.tsx:61,
  86,179-186`, `src/layout/LoadFileHiddenInputs.tsx:105`,
  `src/layout/LoadMapFromUrlDialog.tsx:65`, and local storage. Preserve
  warnings, IDs, replay ordering, markers, saved selections and undo state.
- Share payloads are `[hexMap, ...encodedPieces]`; `isHexMap` identifies the
  metadata, so old links require the existing fields
  (`src/data/jsonCrush.ts:14-31,87-106`, `docs/share-links.md:21-27`).
  Portrait and notes are stripped, and input over 20,000 characters is
  rejected (`src/data/jsonCrush.ts:6-12,32-45`); 5,000 pieces are not
  guaranteed shareable. File download must remain the explicit fallback.
- `.hsc` import reads signed 32-bit odd-r X/Y and altitude per tile
  (`src/data/readVirtualscapeMapFile.ts:85-94,141-143`). It creates a padded
  rectangle from tile extents, builds pieces and trims it
  (`src/data/buildupMap.ts:99-107,483-518,520-563`). PDF import recovers
  tile coordinates from printed geometry and passes through that same
  buildup (`src/pdf-import/readVirtualscapePdf.ts:591-617,1265-1268`,
  `src/pdf-import/loadVirtualscapePdf.ts:10-35`); its ambiguous/incomplete
  reconstruction warnings must remain visible.
- **Correction to the premise:** the current `.hsc` writer does not write
  Hexoscape's width/length or a rectangle. It converts each piece anchor to
  odd-r and writes signed 32-bit coordinates and a tile count
  (`src/data/writeVirtualscapeMapFile.ts:98-127,136-149,234-277,295-297,
  336-342`). External VirtualScape behavior for negative coordinates and
  practical limits is not established by this code. Test actual
  interoperability before deciding whether export needs translation or a
  rectangle; check ranges explicitly before `setInt32`, rather than silently
  overflowing. Preserve anchor/rotation transforms and report skipped pieces.
- SVG and PDF do need finite viewports. `src/utils/map-utils.ts:83-127`
  derives SVG size from the board; `src/svg-map/SvgMapDisplay.tsx:127-154,
  218-224,249-264` uses it for the viewBox, empties and legends.
  `src/pdf-map/PdfMap6LevelsPerPage.tsx:72-81,133-138,177-178` and
  `src/pdf-map/ReactPdfSvgMapDisplay.tsx:57-63,107,169` use the same kind
  of extent for printed levels. `src/pdf-map/ReactPdfRoot.tsx:39-45,70,94-101`
  supplies board and marker state. Export bounds must include actual rotated
  footprints, overlays, off-grid edge features, labels and markers, with
  padding; use consistent transforms for every level and the legend. Don't
  accidentally draw a giant empty grid or crop geometry.

### Templates and tests

- The default bundled map comes from
  `src/hooks/useAutoLoadMapFile.tsx:179-186`; other saved maps are in
  `public/json-maps/`. Their dimensions and empty margins are real input,
  not a derivation that can be discarded silently. Owner physical test maps
  are in `src/__tests__/fixtures/physical-templates/`; e.g.
  `src/__tests__/attached-blocked-cells.test.ts:80` and
  `src/__tests__/unsupported-attached.test.ts:119` use them as conflict
  oracles. Other old-format and HSC fixtures are under
  `src/__tests__/fixtures/`.
- Existing focused coverage includes `src/__tests__/hex-grid.test.ts`,
  `fit-map-to-pieces.test.ts:38-52,114-174,212-230`,
  `hexagon-fit.test.ts`, `legacy-map-origin.test.ts:81`,
  `map-load-growth-cap.test.ts:53,106-117`, `convert-map-shape.test.ts`,
  `shift-all-pieces.test.ts`, `edges-and-nodes.test.ts:126-150,235-298`,
  `store-undo-redo.test.ts`, `map-roundtrip.test.ts`,
  `share-link-contract.test.ts`, `virtualscape-export.test.ts:76-77,678-698`,
  `virtualscape-import.test.ts:713-731`, the VirtualScape PDF import tests,
  and SVG/PDF render and export tests. Placement and collision tests using
  `src/__tests__/helpers/board.ts` also rely on generated table hexes.
- `e2e/fixture-map.ts:1-33` pins a 6-by-6 rectangle and a hexagon fixture;
  `e2e/fixtures.ts:14-24` makes share URLs from them and
  `src/__tests__/e2e-fixture-map.test.ts:19-38` verifies them.
  `e2e/map-size-display.spec.ts:1-23,145-220`,
  `e2e/load-fits-map.spec.ts:3-40`, `e2e/convert-map-shape.spec.ts`,
  `e2e/drag-move.spec.ts`, `e2e/objective-marker-editing.spec.ts`,
  `e2e/shadow-invalidation.spec.ts`, and `e2e/share-url-fallback.spec.ts`
  exercise size, origins, loading, movement or presentation. The bridge
  exposes dimensions and origins (`src/e2e/TestBridge.tsx:464-469`).
  Preserve legacy fixture expectations; add new-mode cases rather than
  weakening old tests.

## Options

All three need a finite empty-board default for initial framing and print,
limits on imported data and output area, and signed-coordinate validation.
“Unbounded” means no user-visible rectangular edge, not unlimited memory,
numeric precision, or export size.

|                    | (a) Sparse virtual table                                                                                                                                                                                                                                         | (b) Automatically grow/shrink current bounds                                                                                                                                                                                                                                     | (c) Large fixed canvas, crop on save                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Data               | Keep pieces and sparse occupied cells; synthesize table cells and separate finite content bounds. Remove boundary tests only in new mode.                                                                                                                        | Keep `HexMap` and dense level-zero table; grow before placement and shrink after removal, with padding/hysteresis.                                                                                                                                                               | Preallocate a large bounded dense table and keep existing edge checks; save a derived crop.                                                                                                                  |
| Files/migration    | Retain legacy dimensions as compatibility metadata or add a versioned mode; load old files/links and retain their margins and shape. A compatibility rectangle must include full footprints and markers. Old clients cannot be assumed to understand a new mode. | Existing shape/dimensions can encode the current grown table, but derived resizing changes round trips and legacy padding unless old maps remain bounded. Pre-grow preview/drag, not just after committing.                                                                      | Files stay familiar if crop preserves coordinates and marker/edge footprints, but reopening may restore a smaller boundary. Old readers may reject or drop outliers above fit caps; never silently truncate. |
| Signed coordinates | Native cube IDs already support them; synthetic targets and all consumers must do so.                                                                                                                                                                            | Negative origins work today; preserve odd-r parity and don't translate pieces on each growth/shrink. Hexagon growth is more complicated than rectangle growth.                                                                                                                   | A centered canvas supports negative positions until its hard edge. Cropping/normalization must preserve relative odd-r parity and all ancillary coordinates.                                                 |
| 5,000 pieces       | Memory scales with occupied cells, index and visible grid rather than area, but copying/replay, conflict scans, instancing and exports still need profiling. Sparse far-apart pieces don't force allocation of intervening empties.                              | Cost scales with bounding **area**, not piece count; sparse distant pieces can create enormous tables. Current generation repeatedly spreads the accumulator (`src/utils/hex-gen.ts:27-45`), and replay/copies add cost. Incremental strips and a hard budget are prerequisites. | Fixed area paid up front even for one piece; a large enough canvas is expensive and still has an edge. Cropping on save does not reduce runtime memory, picking, or shadows.                                 |
| Centering          | Keep camera and target unchanged during edits; fit finite content only on load or explicit action.                                                                                                                                                               | Same camera rule; changing stored origin or bounds must not move existing world coordinates.                                                                                                                                                                                     | Same camera rule; excluding the oversized table from fit is mandatory.                                                                                                                                       |

(b) is a useful **transitional compatibility mode**, not a scalable final
infinite grid. It needs a hard area cap and an actionable refusal before
allocation, including drag, markers, undo and loading. (c) is the lowest
conceptual change but the worst sparse-map scaling and can never satisfy a
truly boundary-free interaction.

No option has a measured 5,000-piece frame time here. The existing opt-in
synthetic 5,000-piece support benchmark is Node-only
(`src/__tests__/unsupported-land.bench.test.ts:6-11,107-116`); it is not a
browser rendering result. Existing browser instrumentation and its caveats
are described in `docs/performance.md:4-10,89-98`.

## Rendering and camera design

Use a **camera-relative finite patch**, visually continuous over pan, with
the hex pattern computed in stable world coordinates. Candidate A: a ground
plane shader that computes hex lines and antialiases using screen derivatives.
Candidate B: pooled instanced hex outlines in visible chunks. Both keep draw
work tied to the viewport, not total map extent; cap visible chunks/instances,
handle nearly horizontal perspective rays, and fade by screen distance or
view footprint so there is no visible rectangular patch edge. Confirm the
chosen fade against both light/dark mockups; fade must not obscure pieces or
make the click target unpredictable. Keep the receiver separately bounded to
relevant content and respect transparent captures and tabletop settings.

For picking, intersect a ray with the logical table plane, invert the existing
world transform, cube-round consistently, and synthesize the same empty
`BoardHex` contract or introduce a typed table-target abstraction. Elevated
piece hits take precedence. Carry pointer world position through edge/node
selection, void mat, hover, previews, drag and marker placement. Align the
shader/instances, inverse transform and printed hex geometry at negative
coordinates and both odd/even rows; never use pixel rounding as a different
lattice. A virtual table lookup must distinguish an empty table from missing
support above level zero.

“Centred” should mean **initial/explicit fit**, not moving the map under a
finger: preserve camera position, controls target, projection and pointer-to-
world mapping across every paint, delete, drag, bounds update and undo.
No automatic recenter or zoom during an active gesture; a user pans to keep
building. On load, fit the content bounds after rendering settles, with a
small defined empty-map fallback. Zoom to map is explicit, excludes the
decorative patch, includes tall pieces and markers, and has sensible maximum
distance/clipping behavior. If an optional follow mode is ever added, require
opt-in, suspend it during interaction and interpolate only afterward.

Prototype only if the shader/instance choice cannot be decided through
implementation; no prototype was needed to identify the architectural
blockers. Before shipping, measure production browser **frame-time p50/p95
and worst frames**, draw calls, memory, load and paint/drag latency on an
actual target phone and desktop: empty, compact 5,000-piece and widely
separated 5,000-piece boards; orthographic and free perspective; zoom, pan,
paint and drag; lights/shadows on and off. Record device, resolution, DPR,
browser, build, warm-up and sample duration, with current bounded rendering
as baseline. Set acceptance thresholds with the owner; do not infer them from
the Node benchmark or a headless smoke test.

## Product behavior and exports

- **Resize / Shift and shape presets:** in legacy bounded mode retain the
  existing size steppers, shapes, edge refusal, warnings and undo. For a new
  unbounded map, remove the boundary-sizing steppers and show derived
  physical content dimensions instead; rectangle/hexagon presets describe
  an initial/export area only if explicitly retained as such. The v1.1
  Resize / Shift decision (`docs/v1.1-goals.md`, UI redesign item 3) currently
  promises edge refusal. Changing that is a product decision, not a silent
  implementation detail.
- **Trim:** on an unbounded map there is no empty stored perimeter to remove.
  Hide/disable it with an explanation, or expose an explicit print/export
  crop; neither should translate pieces. Preserve today's undoable
  trim/normalize for legacy maps. If automatic content bounds shrink after
  deletion, that is derived metadata, not an undoable coordinate change.
- **Move all pieces:** retain it as an intentional translation of pieces
  **and objective markers**, one undo step; saved selections/UIDs and all
  related references remain valid. In unbounded mode no table edge blocks it;
  physical rules and safe coordinate limits still apply. In legacy mode keep
  today's refused shift. Its purpose becomes moving content relative to the
  origin or export, not centering the camera.
- **Print/SVG/PDF:** derive a common odd-r rectangle from all relevant
  physical and overlay footprints, marker extents and edge/node geometry,
  plus intentional padding. Use a single world-to-output transform across
  all levels, labels and keys; do not modify saved world coordinates.
  Preserve old map padding in legacy mode. Define empty and marker-only output,
  account for off-center world origins, and guard extreme area/page counts
  with a clear error or explicit user-selected crop. SVG/PDF remain light.
- **VirtualScape:** export coordinates as today unless actual application
  tests establish that a translated rectangle is required; translation must
  preserve odd-r parity, relative geometry and markers. Import remains a
  compatibility conversion, not an excuse to drop far-away pieces. Check
  representable ranges and report unsupported pieces or extents.

## Shippable steps and verification

Each step retains bounded behavior until its replacement is available. Register
new pure-logic tests in `src/__tests__/README.md`; keep existing known-gap
tests meaningful.

1. **Characterize and measure.** Add targeted tests for empty/padded,
   negative-origin and marker-only maps; odd/even rows, rim walls, Laur
   add-ons, void mats, support/conflict replay and existing old links/files.
   Capture repeatable 5,000-piece browser baselines and limits. No behavior
   change. Tests: existing fit, placement, import/export and e2e fixtures.
2. **Shared finite content bounds.** Add one tested footprint-aware
   calculation, without changing stored maps or current rendering. Return an
   explicit empty result and world center as well as dimensions. Include
   marker-only and edge/node geometry, tall pieces and rotations. Tests:
   negative/odd-r parity, translations, all special footprints, empty board,
   distant outliers and non-mutation.
3. **Decouple camera and print from table allocation.** Use explicit content
   bounds for opt-in fit and shadow receiver; introduce an export viewport
   adapter while preserving legacy padding and output. Tests: old SVG/PDF
   snapshots and geometry, all levels/markers/legends, empty maps,
   nonzero origins, camera fit and shadow bounds; e2e zoom and loading.
4. **Virtual pick surface and bounded visual grid.** Behind a flag, render a
   camera-relative fading patch and synthesize table targets while retaining
   existing bounded placement checks. Tests: world/cube round trips, raycast
   precedence, parity, hover, previews, void mats, edge/node picks and mobile
   drag. Compare browser frame times and memory with step 1 before enabling.
5. **Sparse new-map mode and migration.** Add an explicit mode, synthetic
   level-zero lookup and sparse occupancy with transactional placement,
   movement, conflict/support updates and undo. Keep legacy mode and readers;
   preserve required compatibility metadata in files and links. Reject
   unsafe input without losing user data and warn on incompatibility with old
   clients. Tests: legacy round trips, full footprint growth, marker-only,
   coordinates on both sides of zero, old hexagon migration, conflict and
   fluid/edge cases, undo/redo, distant pieces, limits and URL fallback.
6. **Expose the new workflow.** Replace new-mode size controls with derived
   dimensions, retain intentional move-all, define Trim and presets, and
   provide explicit conversion from bounded maps after owner approval.
   Tests: legacy edge refusal versus unbounded moves, marker/selection
   preservation, no camera motion under touch, exports and reopening in both
   modes. Update `docs/v1.1-goals.md`, user-facing format documentation and
   `ATLAS.md` if entry points change.

**Bird's eye coordination:** both efforts use R3F, the same pieces, placement
rules and pointer routing (`docs/v1.1-goals.md`, Bird's eye editing). Agree
on the virtual table hit API and camera gesture ownership before either
implementation forks it. Bird's eye requires exact selected levels, hidden or
onion-skinned upper levels, one-finger empty-space pan and selected-piece drag;
the infinite grid must not turn a pan into a paint or recenter the view during
pinch/drag. Free camera keeps smart placement. Share the logical grid and
content bounds, not a separate SVG editor, and test both Models and Flat
tiles looks with both camera modes.

## Risks and decisions still needed

- Sparse data does not by itself make 5,000-piece editing fast: current
  whole-board sorting, bounds scans, cloning, conflict replay, instance limits
  and drawing can still dominate. Profile before promising a budget.
- Legacy padding, shape and edge refusal are user-visible and may encode
  intent. Decide whether conversion is per-map and reversible, and whether
  exports should default to preserved margins or content crop.
- View-relative rendering must not enter camera-fit, PDF/SVG, share payloads,
  shadows or undo; otherwise view motion changes map data or framing.
- Extremely distant coordinates create floating-point precision and int32
  interoperability issues even with a sparse store. Establish safe limits,
  explicit errors and local render-origin rebasing without changing saved
  coordinates or moving the pointer target.
- Confirm actual VirtualScape negative-coordinate behavior and size limits,
  plus print behavior for huge sparse extents. A writer's signed field alone
  is not evidence that the external application handles all such maps.

## Owner decisions (2026-12-21)

- **SVG and PDF crop to what's built**, not to the map's saved size or
  margins. A new export option sets how many hexes of padding to add around
  the content: 0 to 3, default 1.
- **The camera never re-centres while building.** "Centred" means framing
  the content on load and on Zoom to map, as recommended above.
- **VirtualScape and negative coordinates:** tested by the owner.
  VirtualScape misplaces negative rows, so the export now shifts the whole
  map to X/Y of 0 or more, moving rows by an even number (#613).
- **Old maps keep their edges.** A bounded map stays bounded, with its size,
  shape, margins, edge refusal, Resize / Shift and Trim, until the user
  chooses an explicit "Convert to infinite" action. New maps are infinite.
  Conversion is one undoable step and never moves pieces.
- **Infinite is a map size, and the default (owner, 2026-12-21).** Shape
  choices are Infinite (default), Rectangle and Hexagon; users who want a
  fixed size pick one up front.
  - Infinite to Rectangle or Hexagon, later, in Edit map details: the
    dimensions come from what's built (the smallest shape that fits the
    content bounds), then the user can adjust them. Pieces never move.
  - Rectangle or Hexagon to Infinite: "Convert to infinite", one undo step.
  - Old files and share links keep their saved shape and size. Bounded
    maps keep edge refusal, Resize / Shift and Trim.
- **Safe infinite coordinates:** a cell is table only when each cube axis
  satisfies `|q|`, `|r|`, and `|s| <= 100,000`. Placements, shifts, marker
  moves, and loaded footprints outside this limit are refused or skipped with
  a clear warning; the saved `length` and `width` metadata remain unchanged.

## SVG and PDF content crop

SVG and PDF use the same footprint-aware content rectangle with a shared
0–3-hex padding setting (default 1), independent of the saved map shape and
dimensions. An empty map uses one hex at the origin before padding;
marker-only maps use the markers' footprints. Exports reject rectangles over
200 hexes on either side or 10,000 hexes in total rather than allocating an
oversized grid. The crop is temporary and never moves saved coordinates.

## Step 1 characterization and local measurements (2026-12-21)

No map, placement, export, or camera behavior changed in this step. The new
load characterizations pin empty and padded rectangle extents in
`src/__tests__/fit-map-to-pieces.test.ts` and marker-only padded maps in
`src/__tests__/objective-markers.test.ts`. Existing focused tests cover the
remaining Step 1 cases: odd/even signed origins in
`legacy-map-origin.test.ts`; rim walls and Laur add-ons in
`fit-map-to-pieces.test.ts`; Void Mats in `void-and-pylons.test.ts`; support
and conflict replay in `buildup-map-load-order.test.ts` and
`replay-conflicts.test.ts`; old JSON and share-link round trips in
`map-roundtrip.test.ts`, `legacy-map-origin.test.ts`, and
`share-link-contract.test.ts`. The corresponding e2e map-size and SVG/PDF
export specs remain legacy-behavior checks.

The repeatable browser fixture in `e2e/performance.spec.ts` loads 5,000
single-hex grass pieces in a contiguous 80-by-80 rectangle, then samples the
existing Low renderer with lights off and on. Each orbit and pointer phase is
configured for 2 seconds. It records map-load time to the 5,000-piece store
snapshot, synchronous paint-action time, frame p50/p95/worst, draw-call
sources, and renderer resources. Two standalone runs on this machine used headless
Chromium/SwiftShader on Linux, device-pixel ratio 1, canvas 986-by-656,
drawing buffer 985-by-656, and reported `WebKit WebGL`. Each table value is
run 1 / run 2. These are software-rendered measurements, not a
production-browser or real-device baseline:

| Configuration   |          Orbit p50; p95/max (ms) |        Pointer p50; p95/max (ms) | Frames, orbit/pointer |     Typed arrays |      Avg draw calls / triangles |
| --------------- | -------------------------------: | -------------------------------: | --------------------: | ---------------: | ------------------------------: |
| Low, lights off |   363.9 / 846.7; 4138.9 / 6223.3 | 1017.3 / 1221.8; 1294.4 / 2258.0 |              3/4; 4/5 | 36,495,556 bytes | 4.86 / 5; 1,333,610 / 1,333,612 |
| Low, lights on  | 237.0 / 4520.1; 8328.7 / 11097.5 | 1074.9 / 365.7; 2242.7 / 12056.6 |              3/4; 5/3 | 36,495,696 bytes | 6 / 5.86; 1,333,614 / 1,333,614 |

The 5,000-piece snapshot arrived in 41,615 ms / 82,938 ms; placing one more
grass tile through the test bridge took 10,178.8 ms / 19,985.8 ms
synchronously. Only 3-5 frames were sampled per phase, and the two runs varied
substantially, so these figures are coarse smoke measurements, not performance
targets. No real-device frame times, drag latency, mobile measurements, or
stable performance budget were established. A widely separated 5,000-piece
board was not generated because the current level-zero table is dense and its
area would dominate the measurement; growth from a smaller rectangle is
capped at 48 cells per dimension (hexagon fit radius 35), with farther
outliers dropped. Existing maps larger than those caps remain loadable, as in
the 80-by-80 benchmark. The cap tests in
`src/__tests__/map-load-growth-cap.test.ts` also pin behavior for outliers up
to 100,000 hexes away.

### Step 4 preview comparison

One preview-enabled run used the same headless Chromium/SwiftShader setup,
viewport, and 5,000-piece fixture:

| Configuration            | Orbit p50 / p95 / max (ms) | Pointer p50 / p95 / max (ms) | Frames, orbit / pointer |
| ------------------------ | -------------------------: | ---------------------------: | ----------------------: |
| Low, lights off, grid on | 482.5 / 5182.9 / 5182.9     | 973.3 / 1821 / 1821            | 3 / 5                   |
| Low, lights on, grid on  | 4032.9 / 10381.2 / 10381.2  | 1644 / 2965.6 / 2965.6         | 3 / 4                   |

Load to the 5,000-piece snapshot took 61,112 ms; the test-bridge paint took
20,503.4 ms. Frame-time samples fall within the broad variation of the two
grid-off runs above. Paint was slightly slower than the previous 19,985.8 ms
maximum. This single, low-frame-count run is too noisy to attribute differences
to the grid or establish a performance claim.
