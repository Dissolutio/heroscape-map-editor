# When a move can reuse replay conflicts

[Roadmap task 6](board-replay-roadmap.md). The [characterization test](../src/__tests__/replay-equivalence.test.ts)
compares the ordered conflict arrays from the two existing paths.

## Inputs to the two replays

`applyPieceMoves` puts the trial result back in original piece order and
rebuilds it using the pre-move grid. The rebuild drops owned seed cells and
sets each retained empty cell's cap to `true`. It normalizes the input piece
list and replays it permissively. This call supplies zero objective markers.
[Move rebuild](../src/data/movePieces.ts#L223), [seed and normalization](../src/data/rebuildBoardState.ts#L62).

The store can float glyphs and start zones and update marker anchors. The
original second pass replays the emitted pieces with any changed overlay
altitudes, an empty grid
and the final markers. The two calls take the same follow-land flag.
[Store move](../src/store/map-slice.ts#L1038), [second replay](../src/data/rebuildBoardState.ts#L22).

## Implementation

[The move guard](../src/data/movePieces.ts#L46) checks the seed and the
ordered input against the emitted pieces. Non-VirtualScape placement passes
the input coordinate object through. A different object conservatively fails
the guard even if the coordinates compare equal. The
[store](../src/store/map-slice.ts#L1097) checks the final piece array identity
and absence of markers. Both paths keep the first grid and unsupported list.
The [store tests](../src/__tests__/store-conflict-replay.test.ts) count both
entry points and compare final conflicts to an independent empty-grid replay.

## Sufficient condition for reuse

Require all of the following at the move boundary.

1. The first replay's normalized input and emitted pieces have the same
   length, order, UIDs, inventory IDs, altitude, rotation and cube coordinates.
   Checking the original ordered input before normalization is sufficient
   when it already meets the normalizer's requirements for finite numeric
   fields, valid cube coordinates and unique, nonblank UIDs.
   [Piece normalization](../src/utils/map-utils.ts#L464).
2. The same follow-land flag applies to both passes. The store still passes
   the exact emitted `boardPieces` array after any floating, and there are no
   final objective markers. The floating function creates a new array when
   it changes an overlay altitude.
   [Floating implementation](../src/data/floatingOverlays.ts#L62).
3. The first seed contains no retained cells after filtering, or the
   following ordinary-land condition holds.

The ordinary-land condition allows retained altitude-0 empty table cells
whose `id` and generated coordinate key equal their map key and whose
`inventoryID` and `pieceID` are empty strings. Every normalized replay piece
is registered non-obstacle solid or fluid land with a nonnegative placement
altitude and no piece-cell declaration. The current registry routes these
pieces through ordinary land placement, including wall walks when the list
contains no castle walls. [Table cell shape](../src/utils/hex-gen.ts#L46),
[land branch](../src/data/addPiece.ts#L939),
[piece-cell declarations](../src/data/hexGrid/pieceCells.ts#L114).

With no retained seed cells, both replays start with the same empty grid.
Identical normalized pieces give the same identity keys and the same
placement calls in the same order. After each placement the grid, emitted
prefix and ordered displacement additions therefore agree. The below-table
rule reads the same input piece, Laur evaluation sees the same final state,
and overlay evaluation sees the same final state, flag and marker list.
[Replay loop and final checks](../src/data/rebuildBoardState.ts#L77).

With ordinary land on empty table cells, the invariant instead compares the
owned portion of the grid. Every write of a piece's own hex has positive
altitude because every land increment is positive. At placement levels above
zero, footprint support is therefore identical in both passes. At zero,
neither seed supplies fluid, so `isSettledOnFluid` returns false even though
it distinguishes absence from empty cells when mixed with fluid. Land writes
the same owned hexes in the same order. Checking the hex above sees the same
terrain. Clearing a cap on an existing table cell changes only the unowned
portion and cannot redirect the write because the seed cell's `id` equals
its key. Displacement needs a prior owner, so additions to the conflict set
agree in order. Permissive placement bypasses the support and space gates,
and the prefix has no blocked, edge, center, Laur or marker conflicts.
Duplicate identity checks use the same ordered input and the final Laur and
overlay checks have no applicable pieces. The returned ordered conflict
arrays agree even though the full returned grids may differ.
[Fluid predicate and increment](../src/utils/board-utils.ts#L25),
[grid writes and conflict queries](../src/data/addPiece.ts#L939),
[displacement and cap updates](../src/data/addPiece.ts#L131).

## Reads affected by a retained table

- Support checks explicitly distinguish an empty table from a missing hex.
  Replay has no `hexMap` to synthesize table support. Its permissive branches
  bypass strict support gates, including the unsupported-glyph gate.
  [Support lookup](../src/data/pieceSupport.ts#L219),
  [permissive replay arguments](../src/data/rebuildBoardState.ts#L123),
  [glyph branch](../src/data/addPiece.ts#L344).
- `isHexFree` accepts an absent entry or an edge/node entry. An empty cell
  can fail it. The clearance validation treats absent and empty alike for
  ordinary empties because only solid and fluid terrain block there. Ruins
  and fortified walls independently write their hexes only into absent
  entries, even in permissive mode. Templated obstacles can overwrite those
  clearance entries in permissive mode.
  [Free-space and clearance checks](../src/data/addPiece.ts#L127),
  [ruin writes](../src/data/addPiece.ts#L502),
  [templated obstacle writes](../src/data/addPiece.ts#L847).
- Fluid settling treats a missing member of the footprint differently from
  a retained empty when another member is fluid. The same predicate can
  change the half-level seating of blocked footprints. Above-hex cap checks
  see ordinary empty and absence as neither solid nor fluid.
  [Placement height](../src/data/addPiece.ts#L212),
  [attachment seating](../src/data/hexGrid/pieceCells.ts#L665),
  [land cap checks](../src/data/addPiece.ts#L946).
- Castle walls' `isEmptyUnderAll` changes clearance height. Their separate
  castle-base check reads the underlying piece ID and can change the wall's
  write altitude. Ladders, castle pieces, obstacles and land also clear caps
  when a suitable underlying hex exists. This changes a retained table cell
  even in a case where its presence leaves the ordered conflicts unchanged.
  [Castle height](../src/data/addPiece.ts#L281),
  [wall placement](../src/data/addPiece.ts#L681),
  [ladder writes](../src/data/addPiece.ts#L433),
  [obstacle writes](../src/data/addPiece.ts#L820).
- Conflict scans over grid occupancy skip unowned entries, but can observe
  any differences in owned footprints caused earlier. In particular, the
  center-cell query can inspect an owned clearance floor, the blocked-cell
  query uses fluid-dependent footprints, and Laur add-ons inspect the
  final grid's owned hexes.
  [Center-cell query](../src/data/hexGrid/pieceCells.ts#L461),
  [blocked-cell query](../src/data/hexGrid/pieceCells.ts#L939),
  [Laur occupancy](../src/data/laurAddonConflicts.ts#L175).

## Counterexamples

Each mismatch isolates one change.

| Changed input | First replay | Second replay |
| --- | --- | --- |
| One retained level-0 empty cell versus absence | Castle wall at level 0 writes clearance at level 10. Grass placed at level 9 displaces it. `wall, grass` | Wall's clearance stops at level 9. No conflicts. |
| One unowned level-1 water cell versus absence | Water placed at level 1 settles at level 1.5. Grass placed at level 0.5 displaces it. `water, grass` | Water writes at level 2. No conflicts. |
| One unowned level-1 empty cell versus absence | A water triple spans a fluid cap and an empty cell. It writes at level 2 and grass displaces it. `water, grass` | The water triple settles at level 1.5, below the grass's level-2 hex. No conflicts. |
| Normalized pieces versus emitted pieces | Two identical start zones report `zone, duplicate`. The second zone is omitted from emitted pieces. | One zone. No conflicts. |
| Final glyph altitude, with follow-land on | Ground tile moved away. Glyph is still at level 1 in the first replay, overlapping a tree. `tree, glyph` | Glyph floats down to 0. No conflicts. |
| Final marker footprint at glyph altitude, with follow-land on | No markers. No conflicts. | Marker intersects glyph. `glyph, marker` |

The first example needs one table cell and two pieces, with equal emitted
piece values in both passes. The overlay cases also run with follow-land off
and produce no conflicts. Moving the same marker one level higher preserves
the marker count and removes the conflict. Markers only participate in the
final overlay step, which returns immediately with follow-land off.
[Start-zone deduplication](../src/data/addPiece.ts#L327),
[final overlay checks](../src/data/overlayCellConflicts.ts#L111).

## Benchmark eligibility

The diagnostic used the six [`board-edit.bench.test.ts`](../src/__tests__/board-edit.bench.test.ts)
store rotations with the fixture, load, selection and move options described
in the [baseline](board-edit-baseline.md). It ran one edit per row since all
samples of a row restore the same state. In a temporary copy of the benchmark,
wrap both exports in `rebuildBoardState.ts` with a Vitest module mock that
delegates to the real functions. Enable recording only around the measured
store move. On the first call capture the retained seed count and terrain,
the ordinary-land predicate and the equality of ordered input and emitted
piece values. On the second call compare its input array identity to the
first output and check the marker count, the follow-land flag and the two
ordered conflict arrays. Run with `BOARD_EDIT_BENCH=1`,
`BOARD_EDIT_BENCH_WARMUPS=0` and `BOARD_EDIT_BENCH_SAMPLES=1`.

| Rotation | Retained ground cells | Floating kept the array | Guard eligible | Ordered conflicts matched |
| --- | ---: | --- | --- | --- |
| 142 × 1 | 1,600 | Yes | Yes | Yes |
| 142 × 16 | 1,600 | Yes | Yes | Yes |
| 235 × 1 | 1,280 | Yes | No | Yes |
| 235 × 11 | 1,280 | No | No | Yes |
| 1,042 × 1 | 1,600 | Yes | Yes | Yes |
| 1,042 × 16 | 1,600 | Yes | Yes | Yes |

The results matched on the `38ca8ed0` tree and with the task 5 index change. All six
first passes emitted the same ordered piece values as their inputs.
Follow-land was enabled and there were zero final markers. All Tiles has
mixed piece types, including a castle wall on the table, so both of its moves
need the fallback under this condition. Its group rotation also floated an
overlay. The guard covers four of six timed rotations. Paint and delete do
not take the two-pass move path.
