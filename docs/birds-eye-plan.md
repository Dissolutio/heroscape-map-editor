# Bird's eye editing: build plan

Bird's eye is the next priority after the redesign: a fast, top-down way to
build, particularly on a phone. It is the existing R3F editor with another
camera and an independent look, not a second map model or an SVG editor.
The decisions in [v1.1 goals](v1.1-goals.md) are settled; this document maps
them to the current code and proposes an incremental delivery.

## Decisions against today's code

| Decision            | Current code and implementation direction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Top-down camera** | `World.tsx` already mounts orthographic and perspective cameras; its orthographic camera at `[100, 1000, 100]` and `MyCameraControls.tsx` still allow orbit. Add a distinct Bird's eye pose: orthographic, straight down, stable north-up screen orientation, pan in the X/Z plane, wheel/pinch zoom and optional 60-degree azimuth snaps, never tilt. Handle the straight-down camera up vector explicitly to avoid an unstable orientation. Fit/reset through `AutoZoomToMap.tsx` and `camera-utils.ts`, preserving each camera's pose when switching. Test resize, zoom-to-map and camera lock, including signed map coordinates.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Camera and Look** | Camera is Bird's eye or Free; Look is Models or Flat tiles, independently. `isOrthoCam` is only a Free-camera projection choice today, not a Bird's eye flag; keep it and the existing lighting `lookSettings` distinct from the new representation setting. Add validated, per-device preferences through `src/local-storage/settings.ts` and the UI store: remember the preferred look for Bird's eye without losing the Free-camera preference. Migration must preserve existing saved settings; older devices/maps must still load. Consider the phone default only for users without an explicit preference. Models remains available throughout.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Mode switch**     | `HeaderNav.tsx` currently exposes 2D, 3D and Print through `is2DOpen`/`isPdfOpen`. Replace the user-facing switch with `[ Bird's eye \| Free \| Print ]`, with both camera modes in the same R3F editor; Print combines the existing SVG preview and PDF build instructions without changing exports. Camera and Look also remain independently accessible in settings. Preserve accessible names, selection, map state and camera poses on switches; coordinate the shell and mobile dock with the redesign.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Placement**       | `createMapClickHandler` in `src/world/mapDisplayClickHandler.tsx` calls `resolvePlacementPlan` before the store's `paintTile`; `PiecePreview` uses `getPlacementPreviewState`, and `dragMove.ts` resolves again for drops. The store currently receives a resolved altitude, not a smart/exact option. Introduce a shared store-level placement policy, `smart` or `exact`, and route click, hover/drag preview, drop and commit through the same resolution/evaluation contract. Bird's eye selects exact; Free retains smart. UI never decides support or collision: retain store/add-piece validation, conflict recomputation, inventory and undo. Do not fork the rules into the renderer.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Exact level**     | A piece must land at the chosen **displayed level**, not the highest support under the pointer. The existing model distinguishes `BoardPiece.altitude` (placement base) from surface/visible level; solids normally expose `altitude + 1`, while fluids can have half-level surfaces. Define one piece-aware displayed-level-to-placement-altitude conversion shared by placement, previews and movement; do not simply assign `viewingLevel` to `altitude`. Preserve actual fluid stacking semantics. Valid unsupported pieces are amber; overlaps are red; genuine hard restrictions still report a reason rather than silently snapping or relocating. Explicitly cover Void Mats fixed to the table, edge/port attachments, automatic seated bases, glyphs and objective markers: do not silently apply smart adjustment in exact mode.                                                                                                                                                                                                                                                                                                          |
| **Level Up/Down**   | `ViewingLevelInput.tsx`, `useApplyHotkeys.tsx` and `MobileQuickActions.tsx` currently cycle viewing levels, and the input clamps to the current map maximum. In Bird's eye, with a selected piece, actions move it to the adjacent chosen level and keep that level visible; without selection they change the viewing level, including an empty level above the current top so a new level can be built. Use the same command for buttons and hotkeys. Use `movePieces`/`applyPieceMoves` and their atomic undo, UID and conflict handling; do not recreate pieces. Keep Free and Print behavior unchanged. Respect the lower/upper limits and half-levels, multi-selection and special-piece constraints; surface refused moves.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Visibility**      | `MapDisplay3D.tsx` passes `viewingLevel` into several land/model render paths, while SVG uses `SvgMapDisplay.tsx`/`SvgMapHex.tsx` to show current and faded lower levels. Define one Bird's eye visibility classification based on the displayed level, not just raw base altitude: current opaque, lower faded/hatched, higher hidden or translucent when onion skin is enabled. Apply to both Models and Flat tiles, including instanced land, individual models, attachments, overlays and previews. Do not mutate canonical pieces. Higher onion ghosts and faded buried geometry must not steal placement/selection hits from the active level; resolve overlapping visible pieces deliberately. Keep Print's overlay pages independent.                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Touch**           | `createEmptyHexClickHandler` handles selection/deselection; `createMapClickHandler` handles selection or painting and checks pointer movement. `dragController.ts` synchronously locks `CameraControls` for a selected-piece press, tracks window events, previews and commits through `movePieces`; it currently resolves targets from hit surfaces. Add a pointer-ID-aware gesture arbiter before those paths: one finger on empty space pans, a tap still paints/selects, two fingers pinch, and one finger on an already selected piece drags it on its level. Second-finger arrival, pointer cancellation, leaving the canvas, lost capture, blur and mode changes must cleanly cancel/transfer ownership, restore camera lock and never paint on release. Long press opens the existing `SelectionContextMenu` actions for the targeted piece, consumes the subsequent click, and is cancelled by movement/pinch. A drag moves a non-raycastable ghost **visibly above the finger in screen space**; derive its target from that offset so preview and drop agree even after zoom/rotation. Keep rotation available as the large quick action. |

`boardPieces` remains canonical and `boardHexes` derived. `paintTile` and
`movePieces` currently raise `viewingLevel` to the highest resulting surface;
exact mode must not unexpectedly jump away from the user's chosen level.
Preserve undo/redo and saved/share-link formats. The placement policy must
also account for overlays that currently follow land: never silently float a
new exact-level piece away from the requested level.

The mobile sheet from [phase 4](phase-4-mobile-editor.md) owns swipes that
start on the sheet; map gestures must never toggle it. Phone and desktop
controls need the same commands and meaningful focus/accessible names.

## Flat tiles from SVG

Generated from the SVG shape code (owner decision 5). Ship Models first and keep it as a
fully usable look while this work proceeds.

### First geometry step: scale contract

Before building the mesh converter, add a table-driven unit test for **all 60
exports** in `src/pdf-svg-shared/hexPolygonPoints.tsx`: evaluate at radius
`r` and `2r`, doubling dimensional inputs such as `borderWidth` and
`offsetX`, but retaining dimensionless arguments such as height factors.
Compare every output point, including both outline loops, square/triangle
strings and coordinates in generated paths, at 2x within a tight floating
point tolerance. Check path commands/topology separately, and test zero and
nonzero border widths and offsets. These are geometric comparisons, not
string equality; don't mistake PDF-only functions or paths for polygon arrays.
Register the test in `src/__tests__/README.md`.

Source inspection and a two-radius scan of all 60 exports identify
`getShipBowSvgPolygonPoints` as the current failure: `boot2X = -30` is fixed
at the SVG radius of 100, so that point's X and derived Y do not double.
Make it radius-relative while preserving its existing radius-100 output and
verify SVG and PDF consumers. `getLadderSvgPolygonPoints` accepts a
dimensional `offsetX`; a caller that holds a nonzero offset constant would
also fail, but the parameter is not itself a hard-coded geometry defect.
The scan does not prove that component-level paths, transforms, strokes or
all argument combinations scale: test those separately as they are adopted.

### Conversion and coverage

1. Make a pure per-piece visual recipe from
   `src/svg-map/SvgMapHex.tsx`, `SvgMapBoardPiece.tsx`,
   `SvgMapShapes.tsx`, `SvgVoidAndPylons.tsx` and the shared helpers. The
   roughly 60 shape functions return polygon strings, corners, paths or
   multiple outlines; they are not React mesh components. Decorations
   include the authored `src/svg-map/svg-hive.ts` path and paths/transforms
   inside `SvgMapShapes.tsx`, many expressed at `SVG_HEX_RADIUS = 100`.
   Preserve component transforms, fill/stroke, holes, open paths and order,
   not just the outer polygon. Some outlines are compound loops connected
   by a seam: construct proper Three.js holes rather than blindly filling
   a self-touching polygon. Convert strokes/open paths into actual ribbons
   or outlines; `ShapeGeometry` alone fills closed areas.
2. Use `THREE.Shape`/`ShapeGeometry` for polygon fills and border rings, or
   a thin extrusion where appropriate. Parse SVG path strings with Three's
   `SVGLoader`, including curves and authored transforms; flatten/tessellate
   once with a documented error tolerance. Normalize authored 100-radius
   path data and strokes to `HEXGRID_HEX_RADIUS = 1`, not just the polygon
   generators. Respect path winding, holes and `SVGLoader`'s Y convention.
3. Map SVG X/Y to world X/Z using existing `cubeToPixel` and
   `getBoardHex3DCoords`, with +Y as elevation and the same pointy-hex
   orientation. Check handedness, triangle winding and rotation signs
   against actual footprints, not visual intuition. Anchor at the piece's
   origin hex: `boardPieceOriginHexes.ts` helps for normal pieces, but
   intentionally excludes start zones, rope ladders, Laur add-ons, Void
   Mats, battlements and road walls, which have separate render paths.
   Preserve half-step rotations and their anchors (e.g. deflector shields),
   not only six integer rotations. Use placement/surface offsets appropriate
   to each piece; avoid z-fighting between fills, outlines and overlays.
4. Build immutable geometry once per piece type/variant and dispose shared
   resources on teardown, not on each edit. Rotate/translate each copy around
   its origin hex. Group compatible instances by geometry, material and
   visibility class, or merge static batches with an incremental update
   strategy; preserve per-instance UID hit mapping and selection. A distinct
   geometry/material per piece type still means multiple draw calls:
   measure the whole scene and use atlasing/compatible merging where needed.
5. Draw labels separately from rotated shapes: use
   `src/pdf-svg-shared/textRotations.ts` and the SVG label positions as
   references, with inverse camera/piece rotation so text stays screen
   upright. Batch labels, limit their density at low zoom, and test glyphs,
   heights and multi-hex anchors at all rotations. Implement lower-level
   hatching from **world position** in the material so it remains aligned
   across differently rotated pieces. Conflict red/amber, lower-level fade
   and onion skin are material/uniform or per-instance attributes, not new
   geometry. Use separate transparent batches/depth settings as necessary;
   verify sorting and hit testing rather than relying on opacity alone.

Aim to cover every piece SVG actually draws: land and its decor, obstacles,
glyphs, start zones, castle/ship pieces, Laur and Void symbols and objective
markers. Coverage is more than `getBoardPieceOriginHexes`: SVG also renders
auxiliary decor and separate board-piece/overlay paths. The current
`undrawnExportPieces.ts` set is **empty**, so it identifies no named
intentionally undrawn piece today. This is not a proof of complete coverage:
`SvgMapHex` and `SvgMapBoardPiece` have fall-through `null` branches, and
visibility/overlay filtering intentionally omits some items on particular
levels. Generate a catalog-to-render-recipe coverage report with fixture
renders before claiming parity. For any uncovered piece or unhandled SVG
primitive, show its existing Model (or a clearly labelled footprint if the
model cannot load), retaining selection and placement; never silently omit
it. Do not change SVG/PDF output or its export-level semantics.

## Phone performance budget and measurement

These are **acceptance targets**, not measured results. On a named mid-range
phone and current browser, use a repeatable representative 4–5-level mixed
map plus a stress map near today's 40×40 rectangular bound; record actual
piece counts, visible levels, viewport, DPR, device, OS, browser and build.
Measure Models and Flat tiles separately, with onion skin off/on.

- Aim for 60 Hz interaction: p95 frame time at or below 16.7 ms and p99 at
  or below 33 ms during sustained pan, pinch and selected-piece drag, with
  no visible long pauses or missed drops. On a 120 Hz device also record the
  refresh rate; don't claim 120 fps from a 60 Hz target.
- Target at most **50 total renderer draw calls per frame** for the
  representative Flat tiles scene and **100** for the stress scene,
  including outlines, text, previews and onion skin. These are initial
  budgets to validate, not guaranteed by instancing. Also report triangles,
  memory/resources and time to first usable edit; don't hide a slow startup
  behind a good steady-state FPS.
- Disable shadow-map rendering in Bird's eye, regardless of the saved Free
  preference, and restore the preference on return. Flat materials can be
  unlit; Models still need legible lighting. Avoid per-pointer allocations,
  full board rebuilds and per-piece React updates; batch/instance geometry,
  update only affected instances, bound raycasts and invalidate demand
  frames for camera/preview changes. Do not disable hit testing to make a
  benchmark pass. Bound DPR or reduce visual detail only if measurements
  show it is needed and the result remains legible.
- Extend the existing `?perf=1` overlay/probes to record real pan, pinch,
  drag, placement and level-switch scenarios, frame-time percentiles,
  `renderer.info.render.calls`, triangles, raycast/event time, resources
  and startup. Capture repeated runs after warmup and a sustained session;
  compare before/after, with thermal state noted. The existing `bench=1`
  synthetic orbit/pointer sweep and SwiftShader results are useful
  diagnostics, **not** a substitute for real touch/GPU measurements.

If either look misses a budget, profile first and report the device and
measured bottleneck; do not assert “no lag” from desktop or CI alone.
[Lighting research](lighting-research.md) records why extra shadow passes
are costly and why software-rendered comparisons are not phone benchmarks.

## PR-sized delivery

Every step leaves a usable app and retains Free + Models. Tests below are
planned for those implementation PRs; this spike changes documentation only.
Each new pure test is registered in `src/__tests__/README.md`; browser tests
follow `e2e/README.md` and use the test bridge rather than guessed canvas
coordinates. Run affected e2e in CI, not locally on the owner's machine.

1. **Phone-tryable Bird's eye with Models.** Add a clearly labelled,
   switchable top-down orthographic camera, one-finger empty-space pan,
   pinch/wheel zoom and existing tap/drag editing; disable shadows only in
   this mode. Preserve Free and its projection/pose. This first slice may
   retain today's smart placement and explicitly label that limitation; it
   must not claim exact-level editing is complete. Unit: camera orientation,
   clamping, state transitions and saved-setting migration. E2E: switch,
   resize, pan/zoom, tap versus pan, Free restoration and a placement. Owner:
   try it on a real phone and record responsiveness.
2. **Exact placement and level commands.** Add the store-level policy and
   shared resolution contract, exact-level previews/commits, selected-piece
   Level Up/Down and empty-level navigation. Unit: smart regression versus
   exact, solid/fluid half-level conversion, unsupported/conflict colors,
   overlaps, hard refusals, special pieces, group movement, undo/redo and
   serialization. E2E: place above existing terrain, drag at a fixed level,
   move selection up/down, warnings, undo/redo and Free regression.
   Depends on step 1 for the mode; pure policy work can begin in parallel.
3. **Touch arbitration and actions.** Make selected-piece drag, offset
   ghost and long press reliable; arbitrate with pan, pinch and the sheet.
   Unit: gesture state transitions, pointer IDs, offset projection and
   cancellation. E2E: long press without paint, drag/drop at previewed
   target, second finger during press/drag, pointercancel, sheet ownership,
   and selection-menu actions. Include a real-phone interaction check.
   Can develop alongside step 2 against a shared input/placement contract;
   integrate exact-level drops after step 2.
4. **Level visibility and onion skin.** Implement shared visibility classes,
   instance/model fading and non-intercepting higher ghosts in Models.
   Unit: level classification including half-levels, overlay and attachment
   cases. E2E: stacked map, hidden/faded/onion states, active-level
   selection/painting under ghosts, toggle and undo. Depends on step 2's
   level semantics; can be developed alongside step 3.
5. **Flat geometry contract and conversion.** The **first step of the Flat
   tiles workstream** is the scale-check above, including the ship-bow fix;
   it can land independently and run in parallel with steps 1–4. Then add
   pure shape/path conversion, coordinate/rotation mapping and a coverage
   report without changing the default look. Unit: every scaled shape,
   holes/strokes/path transforms, radius-100 SVG regression, all rotations,
   signed coordinates and origins. E2E: representative visual/picking
   fixtures and unchanged SVG/PDF export. Split the scale contract and
   converter into separate PRs if necessary; both are shippable alone.
6. **Flat tiles look and performance.** Integrate owner-authored recipes in
   batches, with Models fallback, independent persisted look choice, upright
   labels, world-aligned hatch, conflict states and onion skin. Unit:
   instance identity, transforms, material attributes and coverage/fallback.
   E2E: both cameras × both looks, rotate/drag/select, level and conflict
   states, persistence and visual fixtures. Measure the budgets on a real
   phone, including repeated edits and cleanup. Depends on steps 4–5; the
   owner can author independent recipes in parallel after the geometry
   contract lands.
7. **Unified mode switch and Print.** Integrate `[ Bird's eye | Free |
   Print ]` with the redesign, combine SVG/PDF preview navigation, and
   preserve existing exports, settings, map and camera state. Unit: mode
   mapping and migration. E2E: phone/desktop accessible navigation, switch
   with selection and unsaved edits, SVG/PDF output and reload persistence.
   Can proceed in parallel with steps 3–6 once the step 1 mode contract is
   agreed; coordinate ownership of `HeaderNav` and mobile layout.

## Boundary with infinite-grid research

Today map bounds are explicit: rectangle dimensions are capped at 40×40,
and placement checks `offMap` against the table grid. This plan neither
expands those bounds nor assumes an infinite table. Keep pan/zoom and
screen-to-cube projection independent of the bounds policy, but continue to
enforce current bounds on placement and show its refusal. Fit/reset uses
current map bounds, not a hypothetical infinite grid. The parallel research
can define growth, culling and fit behavior separately; agree on a bounds
interface before either workstream changes `resolvePlacement` or map
resizing. Test negative coordinates and map edges in both.

## Owner decisions (2026-12-21)

1. **North-up only** in the first release; 60-degree snaps come later.
2. **New phone users start in Bird's eye.** A saved preference always wins.
3. **A level move that can't be made exactly** (a group, or a fixed or
   attached piece) is refused with its reason, shown the same way as a
   refused placement. Exact placement never silently becomes smart
   placement.
4. **Mobile build flow: place first, then adjust** (the way VirtualScape
   users work with a trackpad or one-button mouse). Phones have no hover,
   so rotating before placing changes a piece the user can't see. This
   changes step 3 and the phase 4 dock:
   - **Tap to place.** Pick a piece in the dock and tap the map: it is
     placed and selected at once. Phones have no rotate-before-placing.
   - **The dock switches modes.** With a piece selected, the dock becomes
     that piece's toolbox: a large preview, then big controls for rotate,
     Level Up/Down, move (drag on the map), place another (keeping the
     rotation), delete, and Done. Done returns to picking. On phones the
     dock replaces the floating selected-piece readout.
   - **Animation explains it.** The picked thumbnail flies to where the
     piece lands, and the dock slides between its "pick" and "piece"
     states, so users see that the two share the space. Respect
     prefers-reduced-motion.
   - Desktop keeps hover previews and rotate-before-placing.
   - **Later:** "Lay out my set" places one of each piece from the user's
     terrain sets on the map to build from. It needs room, so it waits for
     the infinite grid.
5. **Flat tiles come from the SVG code** (see above), not hand-built
   meshes.

## Owner decisions (2026-12-21, after the first phone test)

6. **Pieces move smoothly; they never jump.** This is a must for Bird's eye,
   and wanted for Free 3D too.
   - **Dragging:** the dragged piece follows the finger or pointer
     continuously, drawn slightly above the finger on touch so it stays
     visible. A footprint outline on the grid shows where it would land.
     The store changes only on drop.
   - **Dropping:** the piece glides into its snapped place (about 100–150
     ms) and the move is one undo step.
   - **Rotate, Level Up/Down, Move all, undo and redo:** the store changes
     at once, and the picture tweens from the old pose to the new one
     instead of teleporting.
   - Animation is presentation only; never animate stored state. Respect
     prefers-reduced-motion (snap instantly).
7. **No pivot hex in Bird's eye or on phones.** Rotating spins the piece in
   place around its visual centre, then snaps it to the nearest valid fit
   (stored rotation and origin hex are worked out from that). Users spin a
   piece and slide it where it goes. Free 3D on desktop may keep today's
   behaviour.
8. **Flat tiles look like the SVG view:** bold fills, borders, no 3D caps or
   sides, text always upright on screen. Bird's eye with Models stays
   available, but Flat tiles is the look Bird's eye is built for.
9. **Action log on phones:** collapsed by default to a small indicator that
   pulses faintly in colour when an action happens. Tap it to expand.
