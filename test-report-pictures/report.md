## Could someone build several maps in a row today?

**Not safely, especially on a phone.** Saving is solid: every map came back the same after reload, JSON file and share link. But a map with a glyph can crash the whole app on an ordinary delete, a phone can end up on a blank 3D view, and starting the next map replaces the only saved one without a warning.

Tested `dev` at `214a463`, Chromium with emulated touch for the phone (390 × 844) and mouse and keyboard at 1280 × 800. No app code changed. Picture names refer to files in the tester's workspace.

## Loses work, crashes or gets the user stuck

**1. Deleting a piece crashes the app when the map has a glyph.** *Sure.*
- Did: new map, 24-hex Grass, Treasure Glyph on it, a 3-hex Sand elsewhere, delete the Sand (toolbox, double-tap to dock, or Delete key).
- Got: full-screen "It looks like we're having issues." Reload keeps the map with the delete applied; undo history is gone. Expected: the Sand just goes.
- Phone and desktop, 5 of 5 fresh tries, also on a production build. No crash without a glyph, when deleting the glyph itself, or with a start zone instead.
- Console: `TypeError: Cannot perform 'get' on a proxy that has been revoked` (`contentBounds.ts:40` from `EditMapFormDialog.tsx:64`). *Suspected* cause: an Immer draft escaping from `unpaintTile` in `src/store/map-slice.ts`.
- Pictures: `CRASH-phone.png`, `crash-recipe-before.png`, `prod-crash-after.png`

**2. Phone: tapping 3D on an empty new map leaves a blank screen.** *Sure.*
- Did: new Infinite map (the default), tap 3D before placing anything.
- Got: all white, level 0, +/− greyed, drops fail. Zoom to map, Reset camera and going 2D → 3D don't help. Only a reload, or going to 2D and pressing +, gets out. Expected: the table seen from above.
- 390 × 844, 3 of 3 on a production build, 2 of 2 on dev. The camera sits level with the table. A desktop window on the same browser storage also went blank afterwards, with "beyond the safe coordinate limit" toasts.
- Pictures: `blank3d-after-phone0.png`, `blank3d-prod-Infinite.png`

**3. New Map replaces the only saved map with no warning.** *Sure.*
- Did: build a map, Map menu → Create New Map.
- Got: the old map is gone unless it was downloaded. Undo can bring it back before a reload, but the first Undo appears to do nothing and the second switches maps. "Undo everything" on a new map ends on the previous one. Expected: a warning, or a list of saved maps.
- Both sizes, every time (one save slot, `localStorage.lastMap`).
- Pictures: `s7-undo-after-new.png`, `s10-undo-back-to-previous.png`

## Wrong or blocking

**4. Objective markers can't be placed on land in 2D.** *Sure.*
- Did: double-tap Objective Marker, tap land in 2D.
- Got: viewing the land's level, the tap selects the land piece; one level up, "Markers must fit on a supported space." Expected: a marker. 3D works.
- Both sizes, every tap on land tried. Likely `src/world/mapDisplayClickHandler.tsx`: in 2D, a piece at the viewing level is selected before the marker branch runs, and the marker is anchored at the viewing level.
- Pictures: `ob8.png`, `ob5-3d.png` (the marker placed in 3D)

**5. Phone: the marker panel covers most of the map and the "Stop painting" button.** *Sure.*
- Got: land behind the panel can't be tapped, and only a second double-tap on the dock stops painting. 390 × 844, every time.
- Likely `src/controls/ObjectiveMarkerControls.tsx` / `BuildDock.tsx`. Picture: `ob7-armed.png`

**6. Painting ignores the terrain set's limit.** *Sure.*
- Did: map limited to Battle for the Wellspring, paint 1-hex Grass (limit 4) in one stroke.
- Got: 7 placed; 24-hex (limit 2) reached 4 by tapping in paint mode. The dock count stops at 0 with no warning, Map Inventory shows 7/4 and 4/2, and the PDF cover says one Battle Box is enough. Expected: painting stops at the limit.
- 390 × 844, 2 of 2. Likely `paintStroke` in `src/world/drag/dragController.ts` / `placeFromGesture`.
- Pictures: `m2-over-limit-24.png`, `m2-inventory.png`, `m2-pdf.png`

**7. Phone 2D: a piece dropped on top of land goes inside it.** *Sure it happens; the exact-level design may be intended.*
- Did: viewing level 1, pull a tree onto level-1 grass.
- Got: red "Conflicted" outline, with no reason shown while dragging. You have to press + first. Glyphs and start zones do sit on top, so the two behave differently.
- Pictures: `tree-drag-preview.png`, `tree-on-grass-3d.png`

**8. A new map often opens already in paint mode.** *Sure.*
- Got: the first drag paints instead of panning (on phone also "The camera is locked" during the stroke). The active piece is a magenta Generic hex, or 1-hex Grass on a set-limited map.
- Likely `prepareNewMapPenMode` in `src/store/ui-slice.ts`.

**9. SVG exports leave out wall walks on top of castle walls.** *Sure.*
- Did: castle with wall walks at level 11, download "this level" and "whole map".
- Got: missing from both; the screen and PDF show them. 2 of 2, 1280 × 800. Likely `src/svg-map/`.
- Pictures: `m3-svg-thislevel.png` vs `m3-2d-level11-app.png`

**10. The SVG Piece Key lists glyph names with no glyph pictures.** *Sure.* Likely `src/svg-map/SvgPieceKey.tsx`. Picture: `m1-svg-key.png`

**11. The phone or browser Back button leaves the app** from Print view or with the Map menu open. Pieces survive, undo history doesn't. *Sure.* Expected: close the menu or return to the map.

## Confusing or cosmetic

**12. Phone dock count badges are nearly unreadable** (dark number on dark purple). *Sure.* Picture: `m2-fresh-land-2x.png`

**13. Faded lower-level labels in 2D draw wide grey bars** behind glyphs, wall numbers and DOOR. *Sure.* Likely `src/world/FlatLabelMesh.tsx` (*suspected*). Picture: `glyph-faded-bars.png`

**14. After reload the map opens on its top level**, so most of it looks washed out. On a higher level, a red conflict can point at pieces that are hidden. *Sure.* Picture: `m5-open.png`

**15. "Download Map Picture" is greyed out with no explanation** until a picture has been uploaded in map details. *Sure.* `src/controls/FileControlsTab.tsx`

**16. Cut-off or mangled text.** Desktop dock shows three identical "Fortress Wall Base..." and two "Warehouse Ruin - No..."; the hover error tooltip runs off the right edge; JSON and PDF file names turn "å" into "_". *Sure.* Picture: `m4-painted.png`

**17. Panels cover the map.** The selected-piece toolbox sits over the level bar on phone, including while painting (its "Done" also ends paint mode); the level bar covers the bottom left on desktop; phone landscape leaves about 175 px of map. *Sure.* Pictures: `s17.png`, `m5-landscape.png`

**18. Small things.** Redo looks enabled with nothing to redo; a new empty rectangle map shows no hex grid on phone; the toolbox icon for Player 1's start zone is dark green while the zone is magenta; the PDF prints an empty "Glyphs and Start Zones" section; undo stops at 30 steps. *Suspected only:* neighbouring battlements on a straight wall are marked "Conflicted". The Fortress Banner only attaches very close to a battlement edge.

## What worked well

- Reload, JSON file and share link reproduced the maps exactly, including a 145-piece map with 2 markers. Switching to another map and back was identical.
- Undo and redo matched on the maps compared (within the 30-step limit).
- PDF piece counts matched what was placed.
- Multi-select, group move, rotate, dragging off screen, turning the phone or switching tabs mid-drag, and a second finger during a drag lost nothing.
- The castle built well, with clear refusal messages; unsupported pieces are marked in amber with an explanation.
- Console: apart from item 1, only development warnings.

## Not covered

- A real phone, iOS Safari, Firefox, a real graphics card (so no judgement on speed), the desktop app, offline use.
- Uploading a map picture, so "Download Map Picture" itself was never run.
- Laur wall arch and add-ons joined properly between two pillars.
- Map 5 on phone: file download, share link and SVG were not repeated (PDF counts and reload were checked).
- Left out on purpose, as already known: the desktop dock row, dragging issues, 1-hex pieces being hard to grab, rough dock models.

---
_Generated by [Claude Code](https://claude.ai/code)_
