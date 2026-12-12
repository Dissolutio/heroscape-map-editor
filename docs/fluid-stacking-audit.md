# Fluid double-stacking audit

Updated for owner decisions from 2026-12-12. Existing fluid stacks load as
saved, with no migration. Fluid stacking remains stable; the tests pin its
current behavior.

## Findings

| Area | Finding | Evidence | Severity | Test |
| --- | --- | --- | --- | --- |
| Legacy map loading and warning | **By design (owner, 2026-12-12):** old maps load as saved; no migration. A 9-tile stack at saved support altitudes 0–8 keeps those altitudes and becomes surface altitudes 1, 1.5, 3, 3.5, 5, 5.5, 7, 7.5, 9. Its longest run is 2, so there is no over-8 warning. This stack is not conflicted or unsupported today. | `src/data/buildupMap.ts:266-291`; `src/data/addPiece.ts:151-164`; `src/utils/fluidStacks.ts:33-69`; `src/utils/warnAboutLoadedMap.ts:44-49` | by design | `loads legacy 9-tile stacks at saved altitudes without a long-run warning` |
| Floating fluid above a gap | A fluid tile one whole level above a single water tile is not included in `conflictedPieceUIDs` or `unsupportedPieceUIDs` today. | `src/data/rebuildBoardState.ts`; `src/data/unsupportedPieces.ts` | not flagged today | `does not flag a fluid tile floating above a gap` |
| Fluid-on-fluid collision with land | When the upper fluid tile's surface collides with land, both pieces appear in `conflictedPieceUIDs`. | `src/data/rebuildBoardState.ts`; `src/data/addPiece.ts:151-164` | flagged today | `flags a fluid tile that collides with land in conflictedPieceUIDs` |
| Post-placement viewing level | **Fixed in this PR:** placement and moves use the actual surface altitude returned by `addPiece`, preserving half-level fluid placement while keeping whole-level behavior and never-lower behavior. Ships retain their whole-level placement rule. | `src/store/map-slice.ts`; `src/data/addPiece.ts`; `src/data/movePieces.ts` | fixed | `uses the placed fluid surface for the viewing level` |
| Multi-hex fluid preview | Placement and smart placement use the complete footprint, but `LandPieceGhost` computes its vertical increment from only the hovered support hex. Hovering the fluid-supported cell of a 3-hex fluid piece that also spans solid support previews it half a level below the committed whole-step placement. | `src/data/addPiece.ts:153-164`; `src/world/PiecePreview.tsx:549-553`; `src/world/LandPieceGhost.tsx:139-149`; drag preview also passes one support cell in `src/world/drag/DragPreview3D.tsx:49-63` | report only; owner to check by hand | report only |

## Owner hand-testing checklist

For each stack, compare the ordinary 3D view, the 2D view and exported SVG,
and the PDF's individual level pages. Expected values refer to the app's
modeled half-level altitudes, not the physical-height warning threshold.

| Scenario | 3D | 2D / SVG | PDF |
| --- | --- | --- | --- |
| Stack 2, 3, 8, then 9 single-hex water tiles | Count layers and check each new tile rises half a level. The 8-tile stack should not warn; the 9-tile stack should warn. | Check the 1.5, 2, 4 and 4.5 surfaces are viewable and caps/side faces agree with the 3D stack. | Check separate pages/levels include half-level headings such as `1.5` and that the 8/9-tile tops match the SVG. |
| Try solid on 1 water tile, then on 2 stacked water tiles | Solid on the whole-level cap of one water tile should be refused. On the half-level cap of two tiles, it should sit flush at the next whole level. | Confirm no solid appears in the refused case; in the accepted case its surface is at level 2. | Confirm the accepted solid appears on level 2, with no solid on the refused case. |
| Place a 3-hex water piece partly over water and partly over solid; hover over its fluid-supported cell first | Compare the ghost to the committed tile. The ghost is expected to sit half a level too low in this mixed-footprint case; after placement, the tile is flat at the whole-step altitude. | Check all three cells render at the same surface altitude; no footprint cell should appear at 1.5 when the placed surface is 2. | Check all three water cells occupy the same level/page and have no split-height appearance. |
| Put a Ship Wall and Ship Bow, plus a glyph, on 2 stacked water tiles | Ship placement should use the whole level above the half-level cap; check the Bow model's resting height and that the glyph remains visible on the water. | Check ship symbols and the glyph at the placed/overlay level, using the current overlay setting. | Check the ship and glyph are present on the expected map/overlay pages, with the glyph not hidden by the fluid surface. |
| Build 4 water tiles; convert the third tile from the bottom to solid, then convert it back to fluid | The solid should reach level 2; the fluid above it should rise to level 3. Converting back should restore the continuous half-level fluid stack without stale caps. | Check the solid and upper water appear at their respective levels (2 and 3), then at 2 and 2.5 after conversion back. | Check the corresponding level pages and half-level labels before and after conversion. |
| Remove the middle tile from a 3-water stack | The lower tile's cap should be restored; the top tile remains at its saved altitude, leaving the expected gap. | Check the lower and upper surfaces are independently visible at levels 1 and 2. | Check the lower and upper tiles appear on their respective pages, with no removed middle tile. |
| Save/share a current 3-water stack, then reload from the share link | The reloaded stack should still have surfaces 1, 1.5 and 2, with the same cap visibility. | Check the half-level page and top surface remain present after reload. | Check the level pages and labels match the pre-save map. |
| Import a Virtualscape Water 2 tile on a solid base | Check the two imported Water 1 pieces remain adjacent in height rather than leaving a gap. | Check both water surfaces and their cap visibility. | Check both water layers appear at the expected levels. |
| Load an old JSON map with 9 water pieces saved at support altitudes 0–8 | The pieces load at their saved altitudes, with surfaces 1, 1.5, 3, 3.5, 5, 5.5, 7, 7.5, 9; longest run is 2 and there is no over-8 warning. No conflict or unsupported flags are produced for this stack today. | Check the preserved gaps and flags against the original map; no migration is expected. | Check for the same split levels and no over-8 warning; record that the import is not a continuous 9-tile stack. |

## Checked and found consistent

- Placement uses a half-level increment for fluid-on-fluid and a solid on a
  half-level fluid cap. Strict placement refuses a solid on a whole-level
  single-water cap. For a multi-hex fluid piece with mixed fluid/solid
  support, the increment uses `every` while support uses `at least one`;
  this keeps the tile level with its solid support and is covered by the
  normal mixed-footprint test.
- `overHexIds` checks one whole level above the new surface, not the
  half-level where the next fluid surface would be. Ordinary stacking clears
  the supporting cap when the next piece is written, and fluid cap rendering
  separately checks the half-level above. The half-stack and removal tests
  pin cap state and restoration.
- Smart placement probes the full footprint through `addPiece`; drag/group
  moves and rotation keep fractional altitudes and rebuild through the same
  placement rules. Rotation itself changes coordinates/rotation, not the
  saved support altitude.
- Terrain conversion rebuilds from the resulting pieces; collection
  adaptation only substitutes terrain of the same solid/fluid kind. Trim and
  fit operations translate footprints without rounding their altitudes.
- Buried status uses half-level physical bands. 3D land instances use each
  piece's actual surface altitude; fluid cap visibility is tested across
  graphics tiers and in the legacy renderer. Glyphs/start zones, ladders,
  ship altitude/rest, and Virtualscape Water 2 have focused existing tests.
- Viewing-level maximum/cycle generation includes half levels; freeform
  input parses decimals and snaps to the nearest available level. SVG/PDF
  level grouping retains fractional hex altitudes, and the shared level
  labels support `1.5`.
- Current piece IDs preserve decimal altitudes (`parseFloat` on decode), and
  current IDs plus JSON map replay are covered by the audit test. Share-link
  reload remains on the manual checklist.

The UI/rendering checklist was not exercised in a browser; no local e2e run
was performed. The mixed-footprint ghost finding is therefore documented as
report-only, not visually confirmed here.
