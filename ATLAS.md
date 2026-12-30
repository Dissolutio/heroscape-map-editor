# Architecture Atlas

Feature-oriented map of the main runtime entry points. Tests, generated output,
and dependencies are intentionally omitted.

## App Shell & Providers

- **Setup / Providers:** `index.html` loads [`src/main.jsx`](./src/main.jsx), which mounts `App` in `StrictMode` with Sentry error handlers.
- **Setup / Providers:** [`src/App.tsx`](./src/App.tsx) wraps routes in `Sentry.ErrorBoundary`, `EventProvider`, `TooltipProvider`, and `SnackbarProvider`.
- **Core Entry Points:** [`src/layout/HomePage.tsx`](./src/layout/HomePage.tsx) composes the editor shell; [`src/ROUTES.ts`](./src/ROUTES.ts) defines the Wouter routes.
- **Core Entry Points:** [`/flat-preview`](./src/flat-tiles/FlatPreviewPage.tsx) is an unlinked, lazy-loaded SVG-to-geometry catalogue preview; the pure recipe/cache lives in [`src/flat-tiles/converter.ts`](./src/flat-tiles/converter.ts).
- **Core Entry Points:** [`src/hooks/useEvent.tsx`](./src/hooks/useEvent.tsx) provides the app event context; [`src/controls/useControlWidth.tsx`](./src/controls/useControlWidth.tsx) provides responsive control sizing.
- **Key Call Sites:** `HomePage` mounts the header, dialogs, build dock, settings panel, and active 3D / SVG / PDF view; [`src/layout/MapMenu.tsx`](./src/layout/MapMenu.tsx) owns the hamburger drawer and its Resize / Shift tools.
- **Core Entry Points:** [BuildDock](./src/controls/BuildDock.tsx) picks the dock layout; its parts are in [`src/controls/buildDock/`](./src/controls/buildDock/): `PhonePieceRow` (family, type, size in one row), `DockFamilies` and `DockPanel` (desktop), and the `DockTile`, `DockTools`, `ActiveStock` and `useDockStock` they share. [PiecePicker](./src/controls/PiecePicker.tsx) searches the [piece families](./src/data/buildPickerFamilies.ts), and [PieceFootprintPreview](./src/controls/PieceFootprintPreview.tsx) supplies the SVG shapes for size, rotation, and the [selected-piece toolbox](./src/controls/SelectedPieceToolbox.tsx). [HomePage](./src/layout/HomePage.tsx) mounts the phone history buttons over the map; on a phone held sideways they move into the left rail, and the dock is [`src/controls/landscape/`](./src/controls/landscape/).
- **Core Entry Points:** [`/icon-studio`](./src/icon-studio/IconStudioPage.tsx) is a development-only page that tunes and renders the Build dock's piece pictures. [`scripts/icon-studio/vitePlugin.ts`](./scripts/icon-studio/vitePlugin.ts) saves its settings and keeps it out of production builds; [`scripts/icon-studio/build.mjs`](./scripts/icon-studio/build.mjs) (`npm run icons:build`) writes the files. See [docs/icon-studio.md](./docs/icon-studio.md).
- **Key Call Sites:** [`src/controls/PiecePickerIcon.tsx`](./src/controls/PiecePickerIcon.tsx) shows the pictures that [`src/data/pieceIcons.ts`](./src/data/pieceIcons.ts) finds in the generated manifest, with the family symbol as fallback. Land uses [`LandTileIcon`](./src/controls/LandTileIcon.tsx) on Low, for generic terrain, and as its fallback.
- **Active Piece model:** [`src/controls/ActivePieceModel.tsx`](./src/controls/ActivePieceModel.tsx) turns the dock's Active Piece on Medium and High, with the map's textured model through [`PiecePreviewModel`](./src/world/PiecePreviewModel.tsx) and, for land, [`LandPreviewModel`](./src/world/LandPreviewModel.tsx). Low and generic land show the regular icon. The app no longer loads the low-poly minis in `public/piece-minis` ([`src/data/pieceMinis.ts`](./src/data/pieceMinis.ts), [`src/data/landMini.ts`](./src/data/landMini.ts)); [`scripts/icon-studio/minis.mjs`](./scripts/icon-studio/minis.mjs) (`npm run minis:build`) still bakes them.

## 3D Scene & R3F Rendering

- **Setup / Providers:** [`src/world/World.tsx`](./src/world/World.tsx) owns the R3F `Canvas`, scene lighting, camera, drag context, and scene-level overlays.
- **Core Entry Points:** [`src/world/BoxSelectionController.tsx`](./src/world/BoxSelectionController.tsx) arbitrates Shift+pointer box selection and its clipped DOM preview; [`src/world/boxSelection.ts`](./src/world/boxSelection.ts) owns pure screen-rectangle hit testing.
- **Core Entry Points:** [`src/world/TouchBoxSelection.tsx`](./src/world/TouchBoxSelection.tsx) is the box drawn with a finger (move and corner geometry in [`touchBox.ts`](./src/world/touchBox.ts)), and [`src/controls/TouchBoxBar.tsx`](./src/controls/TouchBoxBar.tsx) takes or cancels it.
- **Core Entry Points:** [`src/world/MapDisplay3D.tsx`](./src/world/MapDisplay3D.tsx) renders board pieces, hexes, previews, and selection/placement interactions.
- **Core Entry Points:** [`src/world/pieceWheelRotation.ts`](./src/world/pieceWheelRotation.ts) routes 3D canvas wheel input to placement/selection rotation and groups selection turns for undo.
- **Core Entry Points:** [`src/world/FlatBirdsEyeGeometry.tsx`](./src/world/FlatBirdsEyeGeometry.tsx) batches cached SVG-derived recipes for the optional Flat tiles Bird’s-eye look. [`src/world/FlatLabelMesh.tsx`](./src/world/FlatLabelMesh.tsx) draws all their text, here and on `/flat-preview`.
- **Core Entry Points:** [`src/world/MapBoardPiece3D.tsx`](./src/world/MapBoardPiece3D.tsx), [`src/world/maphex/MapHex3D.tsx`](./src/world/maphex/MapHex3D.tsx), and [`src/world/models/`](./src/world/models/) implement placed-piece, hex, and model rendering.
- **Core Entry Points:** [`src/world/PieceMotionLayer.tsx`](./src/world/PieceMotionLayer.tsx) presents transient pose tweens while [`src/data/pieceMotion.ts`](./src/data/pieceMotion.ts) interpolates changed piece poses without mutating stored map state.
- **Core Entry Points:** [PieceOutlineLayer](./src/world/PieceOutlineLayer.tsx) batches the footprint outlines for selection and hover across 3D map looks.
- **Core Entry Points:** [UnsupportedOverlay](./src/world/UnsupportedOverlay.tsx) renders problem footprints and badges. [Conflict inspection](./src/world/conflictInspection.ts) uses contacts from [board replay](./src/data/rebuildBoardState.ts) and presents them through the motion layer.
- **Core Entry Points:** [`src/world/PieceRotationPresentation.tsx`](./src/world/PieceRotationPresentation.tsx) eases transient preview and drag-ghost turns by mutating a local scene transform, separate from canonical map state.
- **Core Entry Points:** [`src/world/drag/DragContext.tsx`](./src/world/drag/DragContext.tsx) and [`src/world/drag/dragController.ts`](./src/world/drag/dragController.ts) own map moves, pulls from stock, turns, returns and paint strokes. [Gesture decisions](./src/data/buildGestures.ts) cover double taps, flicks and per-stroke visits. [Map click handler](./src/world/mapDisplayClickHandler.tsx) commits placements.
- **Key Call Sites:** `HomePage` lazy-loads `World`; `World` composes `MapDisplay3D` and camera controls; map clicks use `createMapClickHandler` from [`src/world/mapDisplayClickHandler.tsx`](./src/world/mapDisplayClickHandler.tsx).
- **Camera modes:** [`src/world/camera/MyCameraControls.tsx`](./src/world/camera/MyCameraControls.tsx) switches between Free and north-up Bird's eye; `SettingsPanel` exposes the camera setting, with Bird's eye the default for new phone users.
- **Bird's eye levels:** [`src/data/birdsEyeVisibility.ts`](./src/data/birdsEyeVisibility.ts) classifies displayed levels; [`src/world/birdsEyeAppearance.tsx`](./src/world/birdsEyeAppearance.tsx) and [`src/world/birdsEyePicking.ts`](./src/world/birdsEyePicking.ts) apply fading, onion skin, and hit priority. The onion-skin switch is in `SettingsPanel`.

## Map State & Stores

- **Setup / Providers:** [`src/store/store.ts`](./src/store/store.ts) creates the shared Zustand `useBoundStore`, combines slices, adds Zundo temporal history, supports grouped-wheel history cleanup, and starts map autosave.
- **Core Entry Points:** [`src/store/map-slice.ts`](./src/store/map-slice.ts) owns map mutations such as `paintTile`, `unpaintTile`, `movePieces`, and `loadMap`; `boardPieces` are expanded into derived `boardHexes`.
- **Shape conversion:** [`src/utils/map-gen.tsx`](./src/utils/map-gen.tsx) creates blank map scenarios; [`src/data/convertMapShape.ts`](./src/data/convertMapShape.ts) fits bounded shapes using full piece and marker footprints.
- **Core Entry Points:** [`src/store/ui-slice.ts`](./src/store/ui-slice.ts) owns pen mode, selection, dialogs, display mode, graphics tier, and look settings.
- **Core Entry Points:** [`src/store/action-log-slice.ts`](./src/store/action-log-slice.ts) and [`src/store/action-log.ts`](./src/store/action-log.ts) manage the action history separate from undo/redo.
- **Key Call Sites:** [`src/world/MapDisplay3D.tsx`](./src/world/MapDisplay3D.tsx) reads map and interaction state; controls in [`src/controls/`](./src/controls/) invoke store actions.
- **Key Call Sites:** [`src/utils/undoWithSelectionRestore.ts`](./src/utils/undoWithSelectionRestore.ts) coordinates undo/redo with selection restoration; [`src/controls/useApplyHotkeys.tsx`](./src/controls/useApplyHotkeys.tsx) wires keyboard actions.
- **Exact-level commands:** [`src/data/placementLevels.ts`](./src/data/placementLevels.ts) converts displayed levels to placement altitudes; [`src/data/birdsEyeLevelCommands.ts`](./src/data/birdsEyeLevelCommands.ts) plans selected-piece level moves, invoked by [`src/controls/birdsEyeLevelCommands.ts`](./src/controls/birdsEyeLevelCommands.ts).
- **Rotation in place:** [`src/data/rotateInPlace.ts`](./src/data/rotateInPlace.ts) derives snapped piece origins that preserve the selected footprint group's visual centre for Bird's-eye and phone rotation.

## UI Feedback, Dialogs & Settings

- **Setup / Providers:** `SnackbarProvider` and `TooltipProvider` are mounted in `App`; `HomePage` mounts app dialogs and `ControlsWidthContextProvider`.
- **Core Entry Points:** [`src/layout/dialogNames.ts`](./src/layout/dialogNames.ts) names store-controlled dialogs; dialog components live in [`src/layout/`](./src/layout/).
- **Map shape controls:** [`src/layout/CreateMapFormDialog.tsx`](./src/layout/CreateMapFormDialog.tsx) creates infinite or bounded maps; [`src/layout/InfiniteMapDiagram.tsx`](./src/layout/InfiniteMapDiagram.tsx) illustrates the expanding grid; [`src/layout/EditMapFormDialog.tsx`](./src/layout/EditMapFormDialog.tsx) converts existing maps. Both dialogs group fields in [`FormSection`](./src/layout/FormSection.tsx) boxes and end with [`TerrainConstraintsSection`](./src/layout/TerrainConstraintsSection.tsx), which summarizes the constraints and opens the [terrain set picker](./src/layout/TerrainSetPicker.tsx) in [its own dialog](./src/layout/SetPickerDialog.tsx) (constraint sources: [`InputSetsUsedCard`](./src/layout/InputSetsUsedCard.tsx)). Edit Personal Inventory ([`InventoryForm`](./src/controls/InventoryForm.tsx)) uses the same picker; [`applySetPicks`](./src/inventory/applySetPicks.ts) turns picks into piece counts, and the picks are saved in localStorage as `myTerrainSets`.
- **Core Entry Points:** [`src/layout/FeedbackDialog.tsx`](./src/layout/FeedbackDialog.tsx), [`src/layout/CrashFallback.tsx`](./src/layout/CrashFallback.tsx), and [`src/world/ActionLog.tsx`](./src/world/ActionLog.tsx) implement feedback, crash recovery UI, and the in-scene action log.
- **Core Entry Points:** [`src/hooks/useShipBowDeckJoinNotice.ts`](./src/hooks/useShipBowDeckJoinNotice.ts) reports newly joined land at mismatched real heights beside half-level-low Ship Bow decks.
- **Core Entry Points:** [`src/components/ui/touch-help.tsx`](./src/components/ui/touch-help.tsx) provides touch-only setting and glyph help popovers.
- **Key Call Sites:** [`src/layout/HeaderNav.tsx`](./src/layout/HeaderNav.tsx) opens feedback and view controls; [`src/layout/LoadFileHiddenInputs.tsx`](./src/layout/LoadFileHiddenInputs.tsx) reports import outcomes through snackbars.
- **Key Call Sites:** [`src/controls/SettingsPanel.tsx`](./src/controls/SettingsPanel.tsx) opens look settings and toggles display preferences; [`src/layout/LookSettingsDialog.tsx`](./src/layout/LookSettingsDialog.tsx) edits the settings.

## File Import, Export & Persistence

- **Setup / Providers:** `HomePage` mounts `LoadFileHiddenInputs`; `store.ts` calls `createMapAutosave` to persist map changes.
- **Core Entry Points:** [`src/hooks/useAutoLoadMapFile.tsx`](./src/hooks/useAutoLoadMapFile.tsx) restores the URL/local/default map; [`src/local-storage/mapAutosave.ts`](./src/local-storage/mapAutosave.ts) and [`src/local-storage/mapStorage.ts`](./src/local-storage/mapStorage.ts), [`src/local-storage/myMaps.ts`](./src/local-storage/myMaps.ts) (every map kept on this device, listed by `src/layout/MyMapsDialog.tsx`) persist map data and portraits.
- **Core Entry Points:** [`src/data/buildupMap.ts`](./src/data/buildupMap.ts) rebuilds JSON and Virtualscape maps; [`src/data/readVirtualscapeMapFile.ts`](./src/data/readVirtualscapeMapFile.ts) parses `.hsc` files; [`src/pdf-import/loadVirtualscapePdf.ts`](./src/pdf-import/loadVirtualscapePdf.ts) handles PDF map import.
- **Core Entry Points:** [`src/data/jsonCrush.ts`](./src/data/jsonCrush.ts) and [`src/data/shareUrl.ts`](./src/data/shareUrl.ts) encode share links; [`src/data/writeVirtualscapeMapFile.ts`](./src/data/writeVirtualscapeMapFile.ts) writes `.hsc` exports.
- **Core Entry Points:** [`src/svg-map/SvgMapDisplay.tsx`](./src/svg-map/SvgMapDisplay.tsx) renders 2D maps; [`src/pdf-map/ReactPdfRoot.tsx`](./src/pdf-map/ReactPdfRoot.tsx) renders PDF instructions.
- **Key Call Sites:** [`src/layout/LoadFileHiddenInputs.tsx`](./src/layout/LoadFileHiddenInputs.tsx) handles `.json`, `.gz`, `.hsc`, `.pdf`, and drag/drop imports; [`src/layout/LoadMapButtons.tsx`](./src/layout/LoadMapButtons.tsx) triggers file selection.
- **Key Call Sites:** [`src/controls/FileControlsTab.tsx`](./src/controls/FileControlsTab.tsx) triggers downloads, SVG exports, and sharing; [`src/layout/DownloadMapFileButtons.tsx`](./src/layout/DownloadMapFileButtons.tsx) writes JSON/GZip/Virtualscape downloads.
- **Key Call Sites:** [`src/layout/HeaderNav.tsx`](./src/layout/HeaderNav.tsx) toggles 2D/3D/PDF; `HomePage` selects `SvgMapDisplay`, `ReactPdfRoot`, or `World`.

## Tauri Desktop & Rust IPC

- **Setup / Providers:** [`src-tauri/src/main.rs`](./src-tauri/src/main.rs) enters [`src-tauri/src/lib.rs`](./src-tauri/src/lib.rs), which registers process/updater plugins and debug logging.
- **Core Entry Points:** [`src-tauri/tauri.conf.json`](./src-tauri/tauri.conf.json) configures the native window and signed updater endpoint; [`src/platform.js`](./src/platform.js) detects desktop runtime.
- **Core Entry Points:** No app-defined `#[tauri::command]` handlers or `generate_handler!` registration currently exist in `src-tauri/src`.
- **Key Call Sites:** [`src/hooks/useAppUpdater.tsx`](./src/hooks/useAppUpdater.tsx) uses updater `check`, `downloadAndInstall`, and process `relaunch`; `HomePage` starts the update check.
- **Key Call Sites:** [`src/hooks/useFullscreen.ts`](./src/hooks/useFullscreen.ts) uses `getCurrentWindow` for native fullscreen; [`src/layout/HeaderNav.tsx`](./src/layout/HeaderNav.tsx) exposes the toggle.
