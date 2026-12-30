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

## What is here, and why so little

A handful of tests that say "the app works": it opens, you can place and change
a piece on a phone, and saving, loading, sharing and exporting keep your map.
Rules (stacking, conflicts, import, inventory) belong in the unit tests.

The screens still change often, and tests of how they look or where a button
sits broke with every change, so those were removed in December 2026. **Add a
browser test only when the owner asks for one.** Old ones are in Git history
(before `chore/cut-browser-tests`).

- `smoke.spec.ts`: the map loads, a click selects a piece, a piece becomes the pen
- `phone-build.spec.ts`: place, adjust and delete on a phone
- `save.spec.ts`: an edited map is still there after a reload
- `file-drop.spec.ts`: JSON, VirtualScape and PDF files dropped on the map
- `load-fits-map.spec.ts`, `share-url-fallback.spec.ts`: share links
- `exports.spec.ts`: SVG, ZIP and PDF downloads

## Running

`npm run test:e2e` runs all of them, and `npm run test:e2e:smoke` the five
tagged `@smoke`. A PR into `dev` runs the smoke tests (`e2e-smoke`) and the
specs it changes (`e2e-changed`). All of them run on `dev` after each merge and
on release PRs into `main`.

On a PR, the e2e workflow skips the browser tests when only docs changed
(Markdown, `docs/`, `LICENSE`, `.github/agents/`; `release-notes.md` still
counts as app code).

Evidence screenshots are temporary review aids and are off by default. The
`saveEvidence` helper in `e2e/fixtures.ts` only saves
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
To drag a piece, press at `screenPosOfPiece`, move in several steps past the
5 px click tolerance, and release at `screenPosOfHex`.
Dragging a ladder moves the grabbed ladder and every contiguous ladder above
it; ladders below it stay in place.
While a drag is active, the mouse wheel and configured rotate hotkeys rotate
the piece or dragged group. Stackable ladders, Laur add-ons, and lone
battlements or rope ladders ignore both inputs. Road Walls rotate with the
wheel and configured turn hotkeys while placing or dragging. For rope ladders,
the pointer's sector on the hovered hex sets orientation instead.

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
