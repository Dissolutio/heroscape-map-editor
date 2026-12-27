# Faster map edits without changing placement

Start with the cost of **one replay**. Every edit that calls
`computeConflictedPieceUIDs` can benefit. Then remove the second replay from
moves where the two calculations provably agree. Measure each change separately.
A single full replay still scales with map size.

Work on `perf/board-replay-once` toward a draft PR into `dev`. Local baseline
`7161e842` and local dev `38ca8ed0` have identical trees. Only three dialog
files differ from the supplied baseline `a38d910f`. Recheck the diff against
current dev before opening the PR. Keep UI, rendering, animation, placement
rules, dependencies and saved data unchanged.

## What to investigate first

- In [pieceCells.ts](../src/data/hexGrid/pieceCells.ts), `getEdgeNodeIndex`
  checks array identity, length and grid identity. `shareEdgeNodeIndex` seeds
  the copied array **without** the grid key. The next lookup with a grid
  misses. Simply forwarding that key risks stale results. The blocked entries
  depend on the grid and the piece list. The other entries use the piece
  alone. Also check hex centers explicitly when deciding what can be shared.
- In [rebuildBoardState.ts](../src/data/rebuildBoardState.ts), after the first
  blocking piece the replay stops reusing the grid for all subsequent pieces.
  [addPiece.ts](../src/data/addPiece.ts) needs the pre-placement view for
  blocked conflicts. Measure copying on the mixed map before touching this.
  The supplied 40% index profile applies only to the large synthetic case.
- [applyPieceMoves](../src/data/movePieces.ts) rebuilds in original order
  after trial placements. [movePieces](../src/store/map-slice.ts) uses that
  grid and unsupported list, floats overlays, then recomputes conflicts from
  the resulting pieces on an empty grid with final markers. Replaying the
  output can differ from replaying the input. Matching marker counts alone
  or checking whether overlays floated cannot establish equivalence.

## Agent queue

Each numbered item is one handoff. Give the agent this file, its item ID and
the prerequisite results. Read CLAUDE.md and src/__tests__/README.md. Register
new tests there. Return the diff, commands, results and any counterexample.
Keep production changes out of investigation tasks. The integrator owns
shared files, combines results and handles publication. Run 1–3 independently,
then serialize edits to each production file.

### 1. Reproduce the timing matrix · tests only

Add an opt-in `src/__tests__/board-edit.bench.test.ts` following
`unsupported-land.bench.test.ts`. Time a synchronous store move including
history, excluding load, setup, reset, assertions and drawing. Restore fresh
equivalent state outside each sample. Assert the intended UIDs actually moved
and one undo entry appeared. Record fixture paths, generator, pivot, UID list,
rotation and options. Recover the original harness if available. If the
142-piece map or moves are missing, label replacements and rerun both revisions
with them. Never compare different workloads as a speedup.

Supplied Vitest measurements in ms on two Linux cores, for context only.

| Map | One tile | Stack | Stack size |
| --- | ---: | ---: | ---: |
| 142 pieces | 29 | 53 | 16 |
| public/json-maps/All_Tiles_SVG_Test.json | 370 | 408 | 11 |
| 142 plus 900 hexes | 386 | 499 | 16 |

Use `BOARD_EDIT_BENCH=1 npx vitest run src/__tests__/board-edit.bench.test.ts`.
Run five warmups and 30 samples per cell, report median and p95. Save the
baseline with CPU, Node, Vitest and revision. Include one paint and one delete
on the large board as checks beyond moves. No timing assertions in CI.

### 2. Capture the behavioral baseline · tests only

Build a deterministic store action runner using fixed UIDs and seeds. Run it
on 7161e842 before production edits. Save compact expected cases in tests and
a reproducible full-state comparison for larger traces. Run the same harness
against each candidate. Comparing two paths that both call modified helpers
can hide regressions.

- Compare ordered pieces and all properties, hex keys and values including
  empties, caps and owners, ordered conflict and unsupported UID arrays,
  marker footprints and anchors, selection, pivot and viewing level.
- Check past and future history contents after each action, undo, redo and
  a new edit after undo. Verify old snapshots stay unchanged. Include no-op,
  rejected duplicate, exact-level rejection, one tile and a group.
- Cover paint, erase, move, rotate, marker edits, both follow-land settings,
  moving land under glyphs, start zones and multi-hex markers, excluded
  overlays, contested ownership, floating stacks and stacked fluids.
  Include mixed walls, Laur add-ons, ladders and below-table rope ladders.
  Compare contact reports via `getPieceConflicts` on contested fixtures.

Done when repeated reference runs match and a deliberately changed field in
a local copy produces a useful first differing action and field.

### 3. Test the index contract · tests only

Use public conflict queries in `src/data/hexGrid/pieceCells.ts`. Compare
a warmed sequence of append operations with fresh array and grid copies at
each prefix. Include ordinary land, hex centers, edge pieces, Laur add-ons,
then attachments before and after support changes. Exercise calls with and
without a grid, a placement probe, and an old snapshot queried after the new
one. Check UID and contact order. Report any baseline discrepancy separately.
Follow the project's KNOWN GAP convention for confirmed existing defects.

### 4. Measure where each map spends time · after 1

In a separate diagnostic run count full replays, index builds, prefix pieces
visited, grid copies after the first blocker and copied hex counts. Profile
trial moves, replay, floating and unsupported checks separately. Return counts
for all six rotations. Remove temporary instrumentation before timing. Use
this evidence to prioritize 5 and 8. Do not extrapolate from piece count.

### 5. Reuse the grid-independent index · after 2–4

Limit changes to `pieceCells.ts` and its focused tests. Separate immutable
`byCell` and `columns` from grid-sensitive `blocked`. Carry a list of blocking
pieces in original order so computing blocked entries need not scan unrelated
pieces. Always pass the complete current prefix and grid to their calculation.
Keep the length guard. Share only across a known unchanged prefix plus one
unindexed append. Use the same membership predicate for building and sharing,
including hex centers. Never mutate a shared index or retain Immer drafts.
Start with rebuilding on indexed appends. Avoid a global mutable replay cache.

Done when adding ordinary land to a warmed prefix avoids repeated static
scans, changed support still updates blocked results, 2 and 3 pass and the
timing matrix shows the effect. If the split costs more than it saves, narrow
it to prefixes without blockers and measure again.

### 6. Establish when conflicts can be reused · after 2, tests only

Compare the first rebuild's conflicts with the current second pass. Vary one
input at a time. Test absent versus retained empty hexes, unowned nonempty
hexes, normalized input versus emitted pieces, changed overlay altitude,
marker-only changes and both follow-land modes. Inspect all placement reads
that distinguish absent cells from empty ones. Report the smallest mismatch
and a sufficient condition for reuse with source references. Measure how
often that condition holds on task 1. Examples alone are insufficient proof.

### 7. Skip a redundant move replay · after 5 and 6, conditional

Only if task 6 establishes a useful safe case, implement its guard at the
rebuild boundary in `movePieces.ts` and consume it in the store's move action.
First target unchanged emitted piece values and order, equivalent grid seeds,
unchanged floating piece array and no objective markers. Check the actual
inputs to each replay. Preserve the old call for every unproven case.
Keep unsupported calculation before floating and preserve pivot, view,
rejection and the single Immer transaction. Do not change other edit paths.

Assert one rebuild for eligible moves and the original fallback for ineligible
moves. Rerun 2 and 1. If eligibility is rare or cannot be proven, omit this
change. For a later marker optimization, markers enter only the final
`getOverlayCellConflicts` step. Keep pre-overlay conflicts separate and finish
with final markers only after proving grid and piece equivalence. Never union
stale overlay conflicts with new ones.

### 8. Address remaining costs · after 4 and 5, only if needed

Pick one measured hotspot per follow-up. If the mixed map spends most time
copying grids, first write a regression for land changing an attachment's
support during placement. Then investigate capturing blocked queries against
the old grid before writes in replay only. Keep the copy path until all
pre-write reads are accounted for. If prefix scans dominate instead, profile
`getShipDeckHexIDs`, UID membership and piece-array copies separately.
Optimize only the leading contributor and repeat 1–3. Defer local invalidation
of arbitrary edits until displacement, support cascades and replay order have
a separate design.

### 9. Integrate and open the draft · after selected changes

Proposed target for review is at least 2× faster median single-tile rotations
on **both** large cases. Investigate any repeatable regression over 10% in
other cells or p95. Repeat noisy results on an idle machine. Report misses
honestly and revisit 8. Require zero unexplained state or history differences.

Run the checks below. Browser tests run on CI only. Compare any failure on the
same machine with the baseline, especially piece-mini, texture-pack and
Laur/Void PDF recovery. Record isolated reruns and timeouts. Preserve all
expected failures and test limits. The supplied older run had 6,640 passes
and seven expected failures.

```sh
npx @biomejs/biome lint ./src ./e2e playwright.config.ts
npx @biomejs/biome format ./src ./e2e playwright.config.ts
npx tsc -b
npx tsc -p e2e
npm test
npm run build
```

Open a **draft** from `perf/board-replay-once` into `dev`. Include one row
per workload with before/after median and p95, speedup, replay counts and
fallback frequency. Include revisions, environment, reproduction commands,
trace seeds and counts, equality results, checks and remaining bottlenecks.
Report the PR link and stop after pushing. Leave CI and merge to the project
workflow.
