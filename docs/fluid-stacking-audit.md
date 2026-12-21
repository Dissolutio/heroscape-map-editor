# Fluid double-stacking audit

Updated for owner decisions from 2026-12-12. Existing fluid stacks load as
saved, with no migration. Fluid stacking remains stable; the tests pin its
current behavior.

## Findings

| Area | Finding | Evidence | Severity | Test |
| --- | --- | --- | --- | --- |
| Legacy map loading and warning | **By design (owner, 2026-12-12):** old maps load as saved; no migration. A 9-tile stack at saved support altitudes 0–8 keeps those altitudes and becomes surface altitudes 1, 1.5, 3, 3.5, 5, 5.5, 7, 7.5, 9. Its longest run is 2, so there is no over-8 warning. It is not conflicted. Since the land unsupported pass, nothing holds `saved-water-2` (no surface at altitude 2), so it and every tile above it are unsupported (amber). | `src/data/buildupMap.ts:266-291`; `src/data/addPiece.ts:151-164`; `src/utils/fluidStacks.ts:33-69`; `src/utils/warnAboutLoadedMap.ts:44-49` | by design | `loads legacy 9-tile stacks at saved altitudes without a long-run warning` |
| Floating fluid above a gap | **Owner decision Q2 (2026-12-12):** a fluid tile one whole level above a single water tile is in `unsupportedPieceUIDs` (amber), and not in `conflictedPieceUIDs`. | `src/data/rebuildBoardState.ts`; `src/data/unsupportedPieces.ts` | flagged amber | `flags a fluid tile floating above a gap as unsupported, not conflicted` |
| Fluid-on-fluid collision with land | When the upper fluid tile's surface collides with land, both pieces appear in `conflictedPieceUIDs`. | `src/data/rebuildBoardState.ts`; `src/data/addPiece.ts:151-164` | flagged today | `flags a fluid tile that collides with land in conflictedPieceUIDs` |
| Post-placement viewing level | **Fixed in this PR:** placement and moves use the actual surface altitude returned by `addPiece`, preserving half-level fluid placement while keeping whole-level behavior and never-lower behavior. Ships retain their whole-level placement rule. | `src/store/map-slice.ts`; `src/data/addPiece.ts`; `src/data/movePieces.ts` | fixed | `uses the placed fluid surface for the viewing level` |
| Multi-hex fluid preview | **Fixed:** the pen and drag ghosts now use the same complete-footprint fluid-settling rule as placement, including the whole-level result when solid, obstacle, or ship-deck support is present. | `src/data/addPiece.ts`; `src/world/PiecePreview.tsx`; `src/world/LandPieceGhost.tsx`; `src/world/drag/DragPreview3D.tsx` | fixed | `settles 3-hex fluid over one water hex and empty hexes at surface 1.5`; `keeps mixed fluid and solid support at a whole-level surface` |

## Owner hand-testing checklist

For each stack, compare the ordinary 3D view, the 2D view and exported SVG,
and the PDF's individual level pages. Expected values refer to the app's
modeled half-level altitudes, not the physical-height warning threshold.

| Scenario | 3D | 2D / SVG | PDF |
| --- | --- | --- | --- |
| Stack 2, 3, 8, then 9 single-hex water tiles | Count layers and check each new tile rises half a level. The 8-tile stack should not warn; the 9-tile stack should warn. | Check the 1.5, 2, 4 and 4.5 surfaces are viewable and caps/side faces agree with the 3D stack. | Check separate pages/levels include half-level headings such as `1.5` and that the 8/9-tile tops match the SVG. |
| Try solid on 1 water tile, then on 2 stacked water tiles | Solid on the whole-level cap of one water tile should be refused. On the half-level cap of two tiles, it should sit flush at the next whole level. | Confirm no solid appears in the refused case; in the accepted case its surface is at level 2. | Confirm the accepted solid appears on level 2, with no solid on the refused case. |
| Place a 3-hex water piece over one water hex and empty hexes, then over water plus grass | In both cases the ghost must match the placed tile. The fluid-plus-empty tile lands at surface 1.5; the fluid-plus-grass tile stays at surface 2. | Check all three cells render at the same surface altitude in each case. | Check all three water cells occupy the same level/page and have no split-height appearance in either case. |
| Put a fluid tile a whole level above another fluid tile | The lower fluid cap remains visible through the half-level gap. | Confirm the lower cap is shown while the upper tile remains on its own level. | Confirm the lower cap is included on the lower level page. |
| Put a Ship Wall and Ship Bow, plus a glyph, on 2 stacked water tiles | Ship placement should use the whole level above the half-level cap; check the Bow model's resting height and that the glyph remains visible on the water. | Check ship symbols and the glyph at the placed/overlay level, using the current overlay setting. | Check the ship and glyph are present on the expected map/overlay pages, with the glyph not hidden by the fluid surface. |
| Build 4 water tiles; convert the third tile from the bottom to solid, then convert it back to fluid | The solid should reach level 2; the fluid above it should rise to level 3. Converting back should restore the continuous half-level fluid stack without stale caps. | Check the solid and upper water appear at their respective levels (2 and 3), then at 2 and 2.5 after conversion back. | Check the corresponding level pages and half-level labels before and after conversion. |
| Remove the middle tile from a 3-water stack | The lower tile's cap should be restored; the top tile remains at its saved altitude, leaving the expected gap. | Check the lower and upper surfaces are independently visible at levels 1 and 2. | Check the lower and upper tiles appear on their respective pages, with no removed middle tile. |
| Save/share a current 3-water stack, then reload from the share link | The reloaded stack should still have surfaces 1, 1.5 and 2, with the same cap visibility. | Check the half-level page and top surface remain present after reload. | Check the level pages and labels match the pre-save map. |
| Import a Virtualscape Water 2 tile on a solid base | Check the two imported Water 1 pieces remain adjacent in height rather than leaving a gap. | Check both water surfaces and their cap visibility. | Check both water layers appear at the expected levels. |
| Load an old JSON map with 9 water pieces saved at support altitudes 0–8 | The pieces load at their saved altitudes, with surfaces 1, 1.5, 3, 3.5, 5, 5.5, 7, 7.5, 9; longest run is 2 and there is no over-8 warning. No conflict or unsupported flags are produced for this stack today. | Check the preserved gaps and flags against the original map; no migration is expected. | Check for the same split levels and no over-8 warning; record that the import is not a continuous 9-tile stack. |

## Checked and found consistent

- Placement uses a half-level increment when a footprint has at least one
  fluid hex and every other position is fluid or missing. Empty space does not
  hold the tile up; solid hexes, obstacles, ship decks, and the table do.
  Strict support still accepts fluid over fluid plus empty footprint positions.
  Mixed fluid/solid support stays at a whole level, and a solid on half-level
  fluid settles flush at the next whole level.
- `overHexIds` checks one whole level above the new surface, not the
  half-level where the next fluid surface would be. Ordinary stacking clears
  the supporting cap when the next piece is written. Fluid cap rendering hides
  a cap only for a solid or fluid hex exactly half a level above; whole-level
  tiles leave the cap visible through the gap.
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
was performed. The preview change is covered by the shared placement rule and
the pen/drag callers pass the complete footprint, but was not visually checked.
