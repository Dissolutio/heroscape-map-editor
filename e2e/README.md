# Browser tests and automation (Playwright)

The 3D map is a WebGL `<canvas>`. Playwright locators and accessibility
snapshots see the canvas and nothing inside it, and the map takes seconds to
load. The app therefore exposes a few hooks for browsers and agents. This file
is the one place they are documented.

## One-time setup

`@playwright/test` is a dev dependency. After `npm ci`, fetch its browser:

```sh
npx playwright install chromium
```

Run the tests with `npm run test:e2e`. The config starts the dev server
itself (or reuses one already on port 5173).

Use `await openBuildPicker(page)` from `./build-tools` to expose the piece
selector at any viewport width. Use `await pickPieceByName(page, name)` to
search the picker and choose a piece by its displayed name. Use
`await stockPiece(page, inventoryID)` for a dock tile; it drills through the
family and category levels as needed. Use `buildDock(page)` for
collapsed-state assertions and `await openResizeShift(page)` for canvas map
tools.

Use `await openDrawer(page)` from `./drawer` to access File, Map,
Notifications, and Feedback actions at any viewport width. It returns the
open navigation region and can be called again after choosing an action.
Use `openSettingsTab(page, name)` from `./settings` for General, 3D View,
2D / SVG, or PDF Export. Switching settings tabs keeps the active map view.
Use `setEditorView(page, '2d' | '3d')` to switch between Bird's-eye and Free
camera. `openLegacySvgPreview(page)` is reserved for tests of the retained SVG
preview and does not use the header switch.

`sets-to-build-map.spec.ts` loads the standard fixture map and verifies the
catalog dialog, its set recommendations, and the Map Inventory separation.
`convert-map-shape.spec.ts` covers shape conversions from Edit Map Details and
the Map menu, including piece preservation, one-step undo, and phone/desktop
menu layouts in both light and dark themes.
`vc-content-discovery.spec.ts` checks local VC switches in piece and inventory
pickers, set recommendations, objective-marker unit names, and map-piece lists.
`terrain-set-picker.spec.ts` covers the three-tap create/edit flow, local
picker changes and cancellation, and 360px phone layout.
`void-mat-level-0.spec.ts` covers a Void Mat with tiles at viewing level 0, selects it by its origin hex and by a half-hex, and checks that rotating it leaves the level on 0.
`road-wall-on-fluid.spec.ts` places fluid and grass-seated road walls through
the UI, checks their saved levels in the snapshot, and selects the fluid-seated
wall through its rendered-model click target.
`floating-overlays.spec.ts` places a glyph, paints land under it, and checks its
altitude before and after undo in the snapshot.
`export-padding.spec.ts` checks that SVG and PDF share persisted crop padding
without moving the map's pieces.
`svg-download-modes.spec.ts` checks that current-level SVG downloads match in
Bird's-eye and Free camera and preserve editor state.
`crop-map-picture.spec.ts` checks picture cropping and verifies transparent
captures of an empty map contain no tabletop pixels.
`pdf-viewer.spec.ts` verifies the generated PDF canvas, paging, keyboard
navigation, responsive controls, setting updates, and named downloads.

`duplicate-pieces.spec.ts` clicks the same spot beside a ladder four times and
checks the resulting piece count and ladder count through the test bridge.
`feedback.spec.ts` opens the anonymous feedback dialog, attaches a file, checks
the development-build note, and closes the dialog.
`file-drop.spec.ts` drops JSON, VirtualScape, and PDF fixtures, checks
unsupported-file warnings, and verifies that the feedback dialog handles its
own drops.
`snackbars.spec.ts` checks persistent load summaries, replacement on repeated
loads, and separation from mobile build controls in portrait and landscape.
`build-dock.spec.ts` checks piece selection and placement from all eight families,
including attaching Fortress Banner to an existing battlement,
on desktop and a 360 × 640 touch viewport, repeated compact rotation taps on a
phone, camera-aligned rotation, level entry, remembered size selection while
Select is active, and the first-visit Grass pen after the default map loads.
`piece-pictures.spec.ts` checks that the Build dock shows pictures of the
models, that Land and Map marks keep their flat shapes, and that a piece whose
file is missing keeps its symbol in the same space.
`mobile-build-controls.spec.ts` checks touch-first place-then-adjust behavior,
the selected-piece toolbox (including selecting everything on top and opening
the repeatable move pad over the dock), drag-target support reasons, condensed
landscape layout, stable map positions as the phone dock changes, viewing-level
visibility while a piece is selected at 360 × 640 and 800 × 360, and touch
multi-select pen restoration.
`pick-from-map.spec.ts` exercises the eyedropper with real touch taps on Flat
tiles and 3D maps, including restoring normal editing after picking.
`touch-help.spec.ts` checks touch-only setting and glyph help, popup dismissal,
settings-row alignment, hotkey hint visibility, and disabled trim reasons on
phone and desktop viewports.
`action-log.spec.ts` checks the action-color dot, its one-shot pulse, click-only
open/close behavior, dismissal, reduced motion, and visible history.

`graphics-tier.spec.ts` verifies the lights default at every tier, persistent
opt-out, and the fixture map's directional shadow-camera fit.
`infinite-table-surface.spec.ts` compares pixels on and beyond the old finite
table edge while panning at a low camera angle across themes, looks and tiers.
`shadow-invalidation.spec.ts` checks that turns, selected-piece moves, drag
drops, and Shift all pieces redraw shadows and settle when still; pen previews
do not cast shadows as they cross and leave the table.
`look-settings.spec.ts` verifies the five live lighting presets, Custom state,
saved custom values after reload, and resetting to Midday.

`lights-off-models.spec.ts` samples the forest tree, road wall, ruin, and
glacier from the canvas at Low and High, with lights both off and on.
`lighting-materials.spec.ts` samples land and water caps plus a Superfrog palm,
castle wall, and other model surfaces at Low and High under Midday and Evening.
It checks selected-model highlight stability, shadow-rig toggle state,
glyph/start-zone pixels, and distinct unlit objective-marker colors. Medium is
not included in this pixel sweep.
`table-surface-grain.spec.ts` samples the table in Free and both Bird's-eye
looks in light and dark themes, checking that the grain stays subtle around the
chosen table color.

`birds-eye-camera.spec.ts`, `birds-eye-projection.spec.ts`, and
`birds-eye-touch.spec.ts` cover the opt-in camera, Free restoration,
shadow maps, fit/lock, placement, phone tap/pan/pinch gestures (including
pinch-scale tracking in Bird's-eye and Free), the touch-first camera lock,
remembered unlocks, and resisted edge drags that return the camera after drop;
they also cover selected-piece drag cancellation, long-press actions, and
viewed-level-only touch in both Bird's-eye looks.
`first-free-camera.spec.ts` checks first-entry Free framing for rectangle,
hexagon, and infinite maps, including the Settings switch, and verifies that
the phone view-switch fill stays within its pill at 360px and 390px.
`first-3d-view.spec.ts` checks that the first 3D view is tilted with every
piece in view (desktop and phone), and that 3D later returns to where it was.
A spec that needs to look straight down calls `viewFromAbove(page)`.
`drag-feel.spec.ts` checks every drawn frame of a drag: the flat view shows
only flat tiles, and a turn leaves the held point under the pointer. It reads
`window.__TEST__.startDragFrameLog()` then `dragFrameLog()`: one entry per
rendered frame, with the drag `state`, `time`, `visuals` (what draws the
piece: `flat:`, `land3d:`, `model:`, `motion`, `placed`) and `held`, the
canvas position of the ghost's held point.
`piece-wheel-rotation.spec.ts` covers placement/selection wheel rotation,
zoom modifiers, grouped undo, the persistent first-use hint, immediate
canonical rotation with a transient scene tween, pen-preview rotation, and
Low-tier animation frames for three-piece selections in Free and both Bird's
eye looks plus an 80-piece selection.
`birds-eye-editing.spec.ts` covers viewed-level-only mouse interaction and
placement in both looks, empty-hex selection clearing, view-only level
navigation with a selection, selected-piece elevation, fixed-level drag with
unchanged store state until release, undo/redo, and Bird's-eye rotation without
a pivot hex; Free smart placement remains a separate check.
`birds-eye-flat-look.spec.ts` checks that Flat tiles geometry is mounted and
pickable at desktop and phone sizes, the look survives reload, and Free remains
on the Models renderer.
`birds-eye-visibility.spec.ts` checks distance-based fading through the test
bridge, onion-skin visibility, and picking through ghosts at both looks.
It also checks that each objective marker above is drawn exactly once.
`birds-eye-lower-fade.spec.ts` samples grass pixels one level below the viewed
level in both looks and themes, comparing one tile with a five-tile stack.
`birds-eye-grid-lines.spec.ts` pixel-checks the current, one-below, and deep
states in both looks, themes, and fixed/infinite maps.

`touch-edge-pan.spec.ts` holds a dragged piece at the screen edge on a phone and
follows where another piece is drawn: the map must move during the hold, not on
drop. It also checks fixed-map drags stay active at the border, can move back
inside, or drop at the last fitting spot with one undo; border vibration is
stubbed and counted. The camera controls are off during a drag, so what they
were told to do proves nothing.

`infinite-map-building.spec.ts` creates an infinite map from the New Map dialog,
checks its default shape, and builds beyond the origin. It also checks
far-away placement, selected-piece drag, one-finger pan from empty table,
touch edge-panning on infinite and fixed maps with the real camera and screen
positions checked during the hold and through the drop in Free and Bird's eye,
and undo at desktop and phone sizes. `infinite-grid-visual.spec.ts` also
verifies that infinite maps show the fading grid with the preview setting off
and in Bird's-eye at level 1; fixed maps honor the grid setting in Bird's-eye.
`infinite-map-empty.spec.ts` checks an infinite map with nothing on it, in Free
and Bird's eye: the camera stays usable on creation, on Zoom to map and on the
first pen preview; land can be placed; and both the hex highlight and the pen
preview follow the pointer from hex to hex.

`flat-preview.spec.ts` opens the unlinked `/flat-preview` route, waits for the
R3F scene to report rendered meshes, advances its rotation control, and checks
both browser console errors and uncaught page errors. It also checks the name
and terrain filters.
`flat-terrain-parity.spec.ts` compares snow, ice, road, wall-walk, toxic,
toxic-water, and wood SVG decorations with their flat geometry. It allows at
most 6% changed pixels after matching colors within one device pixel, ignoring
minor rasterization and antialiasing differences.
`flat-catalogue-parity.spec.ts` compares each full-coverage piece's own SVG
artwork with its flat geometry at rotations 0 and 1, using the same 6%
changed-pixel tolerance. Partial pieces are skipped only when the coverage
report gives a specific missing-artwork reason; the Laur wall negative control
confirms an invented footprint exceeds the tolerance.
`filled-svg-artwork-parity.spec.ts` renders the original stroke geometry beside
the filled SVG components for all 17 covered artwork IDs, comparing PNG pixels
at all six rotations in normal and sublevel views.

## Running

`npm run test:e2e:smoke` runs the five tests tagged `@smoke` (about a
minute of tests): load the fixture map, select a piece, use it as the pen,
the phone place/adjust/delete flow, and dropping JSON and VirtualScape maps.
Tag a test with `{ tag: '@smoke' }` as its second argument. Keep the set
small: it is the quick check that runs on every PR (job `e2e-smoke`) and
the one local agents may run. Run a single spec with
`npx playwright test <spec>`.

`pull-to-build.spec.ts` covers dock gestures, first-use hints, painting state,
and active-piece placement at portrait phone, landscape phone, and desktop sizes.
Its phone dock picture test checks the family, terrain-type, size, map-mark, and
painting views at 360 px and 390 px in both themes; set `E2E_EVIDENCE=1` to save
the screenshots under `docs/evidence/`.

`active-piece-model.spec.ts` covers the turning model on the Active Piece at
phone size: it is drawn and turns for a piece and a land tile, stands still
under a dialog and with reduced motion, and the icon stays when the model's
file fails. The canvas carries `data-piece` and `data-spinning`.

The CI job splits the five shards by individual test (`fullyParallel: true`)
and runs one worker per shard to avoid starving software WebGL. Local runs keep
the configured worker count.

The full suite runs on `dev` after each merge, and on release PRs into
`main`. A PR into `dev` runs `e2e-smoke` and, in the job `e2e-changed`, the
specs it adds or changes. So a red `dev` run needs a prompt look.

On a PR, the e2e workflow skips the browser tests when only docs changed
(Markdown, `docs/`, `LICENSE`, `.github/agents/`; `release-notes.md` still
counts as app code).

Evidence screenshots are temporary review aids and are off by default. The
`saveEvidence` and `saveLocatorEvidence` helpers in `e2e/fixtures.ts` only save
screenshots locally under the ignored `docs/evidence/` directory when
`E2E_EVIDENCE=1`. Generate them with:

```sh
E2E_EVIDENCE=1 npx playwright test <spec>
```

These generated files are not committed.

## Opening the app for automation

Open **`/hs?e2e=1`**, not `/`. The router redirects `/` to `/hs` and drops the
query string. Dev builds (`npm run dev`) have the hooks even without `?e2e=1`;
production builds have them only with it. To load a known map add the share
link parameter: `/hs?e2e=1&m=<crushed map>` (see `e2e/fixtures.ts`).

`?e2e=1` also makes the cosmetic cap rotation repeatable, so screenshots match
between runs.

Graphics tiers choose the land renderer in every build: Low uses the classic
renderer, Medium uses per-hex land with diffuse textures, and High uses per-hex
land with PBR textures. Add `&perHexLand=1` to an `/hs?e2e=1` URL only when a
test needs to force per-hex land at Low. For tier-start coverage,
`&graphicsTier=medium` or `&graphicsTier=high` selects the initial tier when
both `e2e=1` and `perHexLand=1` are present.

Add `&perf=1` to show the performance overlay in both development and production
builds. It samples frame-time average/p95, FPS, renderer resources, heap when
available, store updates, pointer moves, raycast time, and pending async work.
`&perf=1&bench=1` starts the benchmark once per browser session. The overlay's
Run button measures camera orbit and synthetic pointer sweep for the currently
selected renderer with lights off/on; `&perHexLand=1` also adds Medium when its
textures load. `&perfSeconds=N` sets each phase length (1–60 seconds; default
2). Use Copy JSON to collect the report. The 120-second leak sweep is a separate
button in the overlay. These timings are software-rendering comparisons, not
real-device FPS.
The pointer split reports total event dispatch, raycasting, R3F bookkeeping,
measured app handlers and other event-path time. `&perfNoEvents=1` disables R3F
pointer events for an isolation run (hover/selection are unavailable in that
mode).

The automatic What's New dialog is suppressed for `?e2e=1` runs. A test that
needs to exercise it can explicitly opt in with `&whats-new=1`. The ordinary
What's New button remains available in e2e runs.
The What's New spec reads the current release IDs from `release-notes.md`.

## Waiting: use the ready signal, never a fixed sleep

The map is "ready" when its bounding box has stopped changing, no model is
still loading, and the camera has stopped moving. In e2e mode, graphics-tier
and texture-loading changes also clear readiness until the renderer settles.

- `window.__APP_READY__ === true`
- `canvas[data-ready="true"]` (also `data-map-id`)
- `[data-testid="app-status"]` reads `Map loaded: ...` instead of `Loading map`

```ts
await page.waitForFunction(() => window.__APP_READY__ === true)
```

The shared helpers wait for web fonts before reading screen positions, because
a late font can move the canvas.

The signal needs frames to be rendering. It copes with `frameloop="demand"`
but not with a hidden tab (the app stops rendering when `document.hidden`).
`waitForAppReady` includes an e2e-only `window.__READY_DEBUG__` snapshot and
recent browser console errors when it times out. The test timeout leaves 15
seconds after its 60-second wait for that diagnostic to be reported.

## Reading state: `window.__TEST__` and the status element

The canvas is invisible to accessibility snapshots, so read state in text:

- `[data-testid="app-status"]` (visually hidden, still in the accessibility
  tree): map name, piece count, level, pen mode, how many pieces are selected.
- `window.__TEST__.isGraphicsTierReady(tier)`: the requested tier's textures
  have finished loading, its effective renderer is mounted, and canvas sizing
  matches the current layout.
- `window.__TEST__.snapshot()`: the same, structured (`mapId`, `mapWidth`,
  `mapLength`, `pieceCount`, `hexCount`, `viewingLevel`, `penMode`, `selectedPieceIDs`,
  `penPieceID`, `unsupportedPieceUIDs` (the derived amber set, read-only),
  `glyphs` (UID, inventory ID, saved altitude, rotation, and coordinates),
  `roadWalls` (UID, saved altitude, rotation, and coordinates),
  `marroHiveMaterials` (rendered hive UIDs, material types, and whether each
  material has a base-color map), `evergreenTreeMaterials` (rendered tree UIDs,
  part names, material types, and base-color map state), `marvelRuinMaterials`
  (rendered ruin UIDs, part names, material types, and base-color map state),
  `previewMeshes` (mounted Marro Hive, evergreen, snow evergreen, and Marvel
  Ruin preview meshes, with part, texture-map, transparency, and opacity state),
  `roadWallMaterials` (rendered Stone Wall UIDs, part names, material types, and
  base-color map state), `ruinsMaterials` (rendered Ruins 2/3 UIDs, face/column
  part names, and base-color map state), `objectiveMarkerCount`,
  `selectedObjectiveMarkerUID`, and `voidPieces` (Void Mat/Marker positions),
  `hoveredPieceID`, `isOrthoCam`, `ready`, `placementPreview`
  (`status`, `reason`, `footprintCount`, `unsupported`, `altitude`, and
  `rotation`, or `null`), `placementGhosts` (mounted land-piece ghosts, with
  piece IDs and support hexes), and
  `ghostingOtherLevels` (true during a Void Mat or Marker drag), and
  `drag`: a piece
  press or drag in progress, or `null` (`state` is `'pressed'` or
  `'dragging'`; `targetStatus` is the drop's `'ok'`, `'conflict'` or
  `'blocked'`, or `null` with no target; `unsupported` marks a dragged
  Laur add-on missing required support ports; for a multi-selection it is the
  worst member status; `reason`; `footprintCount`, the total hexes in all
  target footprints, off-map ones included (a target hanging off the map is
  `blocked`/`offMap` with its full footprint; a group member outside the
  altitude bounds is `blocked`/`outOfHeight`); `targetHex`, the hex under the
  pointer, `{ q, r, s, altitude }` or `null`).
- `window.__TEST__.listPieces()`: every placed piece (`uid`, `inventoryID`,
  `altitude`, `rotation`, `pieceCoords`). **uids are random on every load**:
  find pieces by `inventoryID` and coordinates (`findPieceUid` in
  `e2e/fixtures.ts`).
- `window.__TEST__.rotationPresentations()`: active short-lived scene matrices
  for placed-piece turns and preview/drag-ghost turns; useful for asserting
  presentation motion without delaying or altering canonical map state.
- `window.__TEST__.birdsEyeLayers()`: the mounted level groups, their piece
  UIDs, material opacities and instanced-mesh counts.
- `window.__TEST__.cameraPose()`: the camera's `position`, `target` and
  `zoom` (rounded), to check that something did not move the camera.
- `window.__TEST__.shadowMapEnabled()`: whether the renderer is drawing shadow maps.
- `window.__TEST__.shadowPreviewCasterCount()`: number of shadow-casting objects
  under pen, drag, and operation preview roots.
- `window.__TEST__.stats()`: draw calls and triangles.
- `window.__TEST__.fortressBounds(uid)`: world bounds (`min`, `max`) of a
  castle base, wall, arch, ladder or battlement's drawn 3D model, without the
  invisible click targets; `null` when none is mounted.
- `window.__TEST__.listRenderedObjectiveMarkerUIDs()` and
  `screenPosOfObjectiveMarker(uid)`: mounted marker UIDs and marker hit positions.
- `window.__TEST__.getRenderedObjectiveMarkerTextQuaternion(uid)` and
  `window.__TEST__.cameraQuaternion()`:
  world orientations used to verify that marker text follows an orbiting camera.
- `window.__TEST__.getRenderedObjectiveMarkerTextLayout(uid)`: whether rendered
  marker text is billboarded, its world-space bounds, and the marker face's
  highest world-space point.

The bridge is read-only apart from the camera and setup-only `setPen` and
`paintPiece` helpers. Drive the app through its real UI, hotkeys and canvas
clicks, as a user would. `setPen(penMode, size, rotation?)` prepares a preview
test. `paintPiece(inventoryID, coords, altitude, rotation?)` invokes the real
paint action for cases where an existing model occludes the target hex.
`hoverHex` in `e2e/fixtures.ts` moves the mouse to the projected hex position.

### Pulling and painting

`pull-to-build.spec.ts` pulls stock from the dock with mouse and touch,
turns with R and a second finger, selects on the first tap, returns on
the second and checks that a stroke undoes as one change. The stock row
uses `data-stock` with the exact inventory ID. On phones open the family
first. `activePieceID` and `activeMode` describe the Active Piece even
when the internal `penMode` is `select` and taps only select.

## Clicking the canvas

Never click guessed coordinates. Ask the app where something is:

```ts
const uid = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
await clickPiece(page, uid) // uses __TEST__.screenPosOfPiece
await clickHex(page, { q: 1, r: 2, altitude: 2 }) // uses __TEST__.screenPosOfHex
```

Both return `null` (and the helpers throw) when the target is off screen. Move
the camera instantly with
`await window.__TEST__.setCamera([x, y, z], [targetX, targetY, targetZ])`
(it resolves once the move has rendered), then wait for ready again.
To test a pen hover, use `hoverHex(page, { q, r, altitude })` from
`e2e/fixtures.ts`; it moves the mouse to
`window.__TEST__.screenPosOfHex(...)`.

To drag a piece, use `dragPiece(page, uid, { q, r, altitude })` from
`e2e/fixtures.ts`: it presses at `screenPosOfPiece`, moves in several steps
past the 5 px click tolerance, and releases at `screenPosOfHex`.
`startDrag` does the same without releasing (for Esc, right-click cancellation,
or to read `snapshot().drag` mid-drag; finish with `page.mouse.up()`). The one
selected piece or an all-draggable selected group drags in any pen mode,
including start zones. A press that stays within the click tolerance keeps
that pen's usual click behavior. Dropping a start zone onto an occupied
start-zone position is refused so it cannot disappear. Dragging an unselected piece moves it immediately. Drag empty space to move the camera. While dragging,
the moving pieces are see-through to the pointer, so
`drag.targetHex` over their own spots is the hex under them.
For a target that is itself a model (for example, a Laur pillar port), use
`dragPieceToPiece(page, uid, targetUID)`; it uses the bridge's
`screenPosOfPiece` for both endpoints.
For a specific edge of a hovered hex, use `startDragToHexEdge` and
`window.__TEST__.screenPosOfHexEdge`; the helper aims just inside that edge
while still letting the app resolve the real hovered hex and pointer point.
Dragging a ladder moves the grabbed ladder and every contiguous ladder above
it; ladders below it stay in place.
While a drag is active, the mouse wheel and configured rotate hotkeys rotate
the piece or dragged group. Ladders, Laur add-ons, and lone edge pieces ignore
both inputs; for ladders, the pointer's sector on the hovered hex sets
orientation instead.

Things that decide what a click does:

- Only the **left button** acts; placement and piece selection listen to
  `pointerup`, while empty-hex deselection uses `click`.
- It depends on the **pen mode**. The app starts in `select`, where a click
  selects a piece; a plain click on an empty hex clears the selection. Paint
  modes place pieces instead. Shift-click on an empty hex does nothing.
- A click that hits nothing clears the selection. Clicking the only selected
  piece again deselects it.
- `screenPosOfPiece` aims at the piece's top surface, except Laur add-ons, for
  which it targets the add-on's canonical side/vertex feature point, and
  ladders / boardPieces-only edge pieces, for which it targets their rendered
  model.
  If another piece sits on top (a stacked tile, a tree, a pillar), the click
  selects that one; such a piece is only reachable from the side, if at all.
- A tall piece in front can hide the target. If a click selects something
  else, check `snapshot().selectedPieceIDs` and move the camera.
- The camera starts orthographic (top-down); `Insert` toggles perspective.
  Switching does not re-frame the map, so call `setCamera` if pieces come
  back `null`.

## Software WebGL

Headless Chromium has no GPU, so `playwright.config.ts` passes SwiftShader
flags. It is slow, so timeouts are generous: do not lower them. If the canvas
is blank or WebGL fails to start, read the browser console first. A headed
browser with a real GPU does not need the flags.

## The fixture map

`e2e/fixture-map.ts` holds a 6x6 map with five pieces (grass, sand, and a rock
stacked on grass). `src/__tests__/e2e-fixture-map.test.ts` checks it still
loads cleanly, so format drift fails in `npm test` rather than in the browser.

## Where the code lives

| What                                                                                                                                                                                                                                 | Where                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| On/off switches (read once at load)                                                                                                                                                                                                  | `src/e2e/isE2E.ts`                                                                  |
| Ready signal                                                                                                                                                                                                                         | `src/e2e/ReadySignal.tsx` (reuses `mapSettleTracker`; window hooks remain e2e-only) |
| `window.__TEST__`                                                                                                                                                                                                                    | `src/e2e/TestBridge.tsx`                                                            |
| Preview test state                                                                                                                                                                                                                   | `src/e2e/placementPreviewStore.ts`                                                  |
| Hidden status text                                                                                                                                                                                                                   | `src/e2e/E2EStatus.tsx`                                                             |
| Window typings                                                                                                                                                                                                                       | `src/e2e/e2e-globals.d.ts`                                                          |
| Tests, fixtures                                                                                                                                                                                                                      | `e2e/`                                                                              |
| Every registered piece has a mesh-backed drag ghost and operation-preview ghost                                                                                                                                                      | `e2e/piece-ghost-catalogue.spec.ts`                                                 |
| Castle-wall hover follows a neighbor and clears after a quick pointer exit                                                                                                                                                           | `e2e/empty-hex-selection.spec.ts`                                                   |
| Dragging and wheel-rotating a castle wall moves its base in one undoable group                                                                                                                                                       | `e2e/drag-move.spec.ts`                                                             |
| Drag-ghost rotation has a transient presentation transform before drop and preserves undo behavior                                                                                                                                   | `e2e/drag-rotate-wheel.spec.ts`                                                     |
| Selection rotation updates canonical state immediately while its transient 3D transform completes                                                                                                                                    | `e2e/piece-wheel-rotation.spec.ts`                                                  |
| While a far hex of a tile is dragged, its ghost stays with its footprint and the start hex and held hex stay put through wheel rotation                                                                                              | `e2e/drag-ghost-follow.spec.ts`                                                     |
| Pulling an Evergreen Tree shows its full-color Flat tile symbol and upright label through wheel rotation on a phone-sized viewport                                                                                                   | `e2e/flat-tile-drag.spec.ts`                                                        |
| Touch drags pan while held at the screen edge in Free and Bird's-eye modes, stop when the finger returns inward, and drop on the updated footprint                                                                                   | `e2e/infinite-map-building.spec.ts`                                                 |
| Flat tiles Birds-eye batches, visibility, selection, and persisted setting at desktop/phone viewports                                                                                                                                | `e2e/birds-eye-flat-look.spec.ts`                                                   |
| Flat-tile preview route renders meshes, filters by name and terrain, steps rotations, and has no console/page errors                                                                                                                 | `e2e/flat-preview.spec.ts`                                                          |
| Snow, ice, road, wall-walk, toxic, toxic-water, and wood flat decorations match their SVG artwork within the raster tolerance                                                                                                        | `e2e/flat-terrain-parity.spec.ts`                                                   |
| Full catalogue entries match SVG at rotations 0 and 1; reported partials are skipped and the Laur wall-footprint negative control fails                                                                                              | `e2e/flat-catalogue-parity.spec.ts`                                                 |
| Original stroke artwork and filled SVG artwork match within pixel tolerance across 17 IDs, six rotations, and normal/sublevel views                                                                                                  | `e2e/filled-svg-artwork-parity.spec.ts`                                             |
| Flat tiles are the only drag and pen picture in the flat view; turning keeps the held point under the pointer, including groups, attached parts, second finger and reduced motion                                                    | `e2e/drag-feel.spec.ts`                                                             |
| The first 3D view is tilted with all pieces in view; later it returns to where it was left                                                                                                                                           | `e2e/first-3d-view.spec.ts`                                                         |
| Viewing-level regression                                                                                                                                                                                                             | `e2e/viewing-level.spec.ts`                                                         |
| Pen hotkeys, focus after choosing a pen mode, hotkey search/recording, and rebind/export/reset/import                                                                                                                                | `e2e/hotkeys.spec.ts`                                                               |
| Load-time map fitting                                                                                                                                                                                                                | `e2e/load-fits-map.spec.ts`                                                         |
| Opt-in infinite-grid preview and camera/target stability                                                                                                                                                                             | `e2e/infinite-grid-visual.spec.ts`                                                  |
| Converting between bounded and infinite maps without moving content or camera, plus build-and-undo beyond the old edge                                                                                                               | `e2e/convert-map-shape.spec.ts`                                                     |
| Infinite-by-default New Map dialog, bounded physical-size labels and diagrams, live updates, and readable Hexagon slider marks at phone width                                                                                        | `e2e/map-size-display.spec.ts`                                                      |
| Group rotation around a clicked footprint hex                                                                                                                                                                                        | `e2e/group-rotate-pivot.spec.ts`                                                    |
| Single-piece rotation around a clicked footprint hex                                                                                                                                                                                 | `e2e/single-rotate-pivot.spec.ts`                                                   |
| Deleting unrelated water beside a permissively overlapped Ship Wall and reloading its share link                                                                                                                                     | `e2e/conflicted-delete.spec.ts`                                                     |
| Deleting support and undoing, plus load warning, selected readout, and right-click selection for unsupported land                                                                                                                    | `e2e/unsupported-land.spec.ts`                                                      |
| Bold unsupported/conflict bands on every exposed edge at desktop and phone sizes, across Models/Flat tiles and graphics tiers; selected pieces retain blue beside yellow, and five terrain colors are pixel-checked in both themes   | `e2e/unsupported-outline.spec.ts`                                                   |
| Attached-piece preview support reasons, clearing amber beside land, refusal text, and desktop label bounds/hit testing                                                                                                               | `e2e/placement-preview.spec.ts`                                                     |
| Copying an oversized map as a reduced share link without changing the editor map                                                                                                                                                     | `e2e/share-url-fallback.spec.ts`                                                    |
| Ship Wall symbols remain in the 2D view after a water tile takes their origin hex                                                                                                                                                    | `e2e/origin-symbol-overlap.spec.ts`                                                 |
| Empty-hex deselection, pen placement, moved camera releases over pieces, and selection safety                                                                                                                                        | `e2e/empty-hex-selection.spec.ts`                                                   |
| Box-selection preview, cancellation, modifier clicks, Free/Bird's-eye Models/Flat tiles, and a real-map fine-grid ray-pick oracle across renderer tiers and DPRs                                                                     | `e2e/box-selection.spec.ts`                                                         |
| Right-click selection actions, including moving a selected stack together with one undo, keyboard dismissal, moved camera-release safety, and graphics-tier coverage                                                                 | `e2e/selection-context-menu.spec.ts`                                                |
| Hiding placed start zones in the 3D view                                                                                                                                                                                             | `e2e/start-zone-visibility.spec.ts`                                                 |
| Hiding glyphs in 3D while preserving SVG downloads                                                                                                                                                                                   | `e2e/glyph-visibility.spec.ts`                                                      |
| Glyph altitude follows land placement and undo restores both pieces                                                                                                                                                                  | `e2e/floating-overlays.spec.ts`                                                     |
| Objective-marker 3D rendering, flat/optional camera-facing text, preview text, visibility, selection, and shadow invalidation                                                                                                        | `e2e/objective-markers.spec.ts`                                                     |
| Objective-marker placement, editing, rotation, drag, deletion, undo, unit-name suggestions, and saved-file name round trips                                                                                                          | `e2e/objective-marker-editing.spec.ts`                                              |
| Selection clearing on placement-pen hotkeys, preview rotation, and action-log recall                                                                                                                                                 | `e2e/action-log.spec.ts`                                                            |
| Collection inventory gating, missing-terrain and obstacle rows, ranked substitutes, same-footprint evergreen-to-snow-tree adaptation and undo, naming/cancel, metadata persistence, buried fill, and leftovers                       | `e2e/adapt-to-collection.spec.ts`                                                   |
| Opaque glyph SVG fills and hide-heights export option                                                                                                                                                                                | `e2e/glyph-export-options.spec.ts`                                                  |
| Legend viewing step, color-bordered SVG key shapes, Illustrator-safe level/legend SVGs, ZIP and layered whole-map downloads, and PDF downloads with both border modes                                                                | `e2e/svg-piece-key.spec.ts`                                                         |
| View tooltips, 3D/2D/PDF navbar switching, touch-phone defaults and camera controls, map inventory pen selection, Pieces Grid filter persistence, map shrink safety, and new-map author details                                      | `e2e/ui-polish.spec.ts`                                                             |
| First Free-camera framing on phone across map shapes and contained view-switch fills in both themes                                                                                                                                  | `e2e/first-free-camera.spec.ts`                                                     |
| Per-hex land pixels, diffuse textures, tier changes, and lights toggles                                                                                                                                                              | `e2e/per-hex-land.spec.ts`                                                          |
| Multi-hex fluid cap join vertices and dark-pixel checks at Medium/High                                                                                                                                                               | `e2e/fluid-cap-vertices.spec.ts`                                                    |
| Hive, jungle palm, evergreen, Snow Evergreen, and Marvel Ruin, Stone Wall, Ruins 2/3 texture maps and selection across Low/Medium/High, transparent placement previews, lazy tier loading, and picture-only High setting restoration | `e2e/graphics-tier.spec.ts`                                                         |
| Opt-in performance overlay, 5,000-piece software-WebGL grid and 500-piece selection-motion measurements, per-phase p50/p95/worst frame times, draw calls/resources, and paint latency                                                | `e2e/performance.spec.ts`                                                           |

The map-settle tracker also feeds the app's startup UI in normal runs. The
window bridge, hidden status element, deterministic rotation, and other
browser-only hooks remain gated by `isE2E.ts`.

`readable-map.spec.ts` checks footprint and problem outlines, conflict
inspection in Free and both Bird's-eye looks, a 360 × 640 touch dismissal,
map and undo preservation, and relative rock seam brightness.
