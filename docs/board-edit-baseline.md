# Board edit baseline

[Latest public-map results](#public-map-regression-correction-after-review-of-1c10e82b) follow the
[roadmap](board-replay-roadmap.md) baseline and intermediate results.
Application source matches `38ca8ed0` (identical to local `7161e842`). Linux, Intel Core i5-10210U, Node
26.15.0, Vitest 4.1.12. Run the benchmark alone on both revisions using
the same machine, test file and inputs.

```sh
BOARD_EDIT_BENCH=1 BOARD_EDIT_BENCH_OUTPUT=/tmp/board-timings.txt npx vitest run src/__tests__/board-edit.bench.test.ts
cat /tmp/board-timings.txt
```

The timed region is the synchronous store action, including undo recording.
Setup, move planning, loading, checking results and drawing are excluded.
Five warmups and 30 measured edits per row. Times in milliseconds.

| Board | Edit | Median | p95 |
| --- | --- | ---: | ---: |
| Synthetic 142 | Rotate one | 73.21 | 89.70 |
| Synthetic 142 | Rotate 16 | 134.33 | 154.16 |
| All Tiles 235 | Rotate one | 601.53 | 651.82 |
| All Tiles 235 | Rotate 11 | 720.47 | 798.45 |
| Synthetic 1,042 | Rotate one | 998.67 | 1,070.55 |
| Synthetic 1,042 | Rotate 16 | 1,140.92 | 1,207.93 |
| Synthetic 1,042 | Paint grass at (15, 25, −40) | 540.90 | 627.54 |
| Synthetic 1,042 | Delete stack-0 | 1,002.84 | 1,112.02 |

These are replacement workloads. The original 142-piece fixture and exact
selections were unavailable. Do not calculate a speedup against the supplied
historical numbers. Both synthetic maps use a 40 × 40 table and a central
stack of 16 single grass tiles, with 126 or 1,026 ground tiles. The selected
UIDs are stack-0 alone or stack-0 through stack-15. The public fixture
`public/json-maps/All_Tiles_SVG_Test.json` uses its first piece or first 11
pieces in load order as a group. All moves rotate one step (+1) around the
first UID with default move options. The report lists the exact selected UIDs.

## Equivalence checks

Four [reference traces](../src/__tests__/fixtures/board-edit-behavior/) cover
58 states including loads. The mixed board starts with 114 pieces and seed
`0x7161e842`. Two independent captures from the reference revision matched
byte for byte. Changing one historical cap flag in a temporary copy exposed
the first mismatch at mixed-edits action 3, field
`trace.pastStates[0].boardHexes["1~3~3"].isCap`. See the
[test instructions](../src/__tests__/README.md) for capture and comparison.
These cases sample the rules and history. They cannot prove that arbitrary
replay inputs are interchangeable.

## Separate diagnostic run

One warmup and one instrumented edit per case in an isolated copy of the
reference source. Count each cache miss that constructs an edge/node index
and sum the piece list lengths at those misses across the whole action.
Within each rebuild, count calls to addPiece after the first blocking piece,
and sum the number of grid keys immediately before those calls. Those calls
copy the grid. Other grid copies are excluded from these two counts.

| Rotation | Replays | Index builds | Pieces scanned | Copies after blocker | Keys copied |
| --- | ---: | ---: | ---: | ---: | ---: |
| 142 × 1 | 2 | 285 | 20,163 | 0 | 0 |
| 142 × 16 | 2 | 300 | 22,158 | 0 | 0 |
| 235 × 1 | 2 | 489 | 56,160 | 296 | 538,679 |
| 235 × 11 | 2 | 561 | 58,202 | 296 | 536,177 |
| 1,042 × 1 | 2 | 2,085 | 1,085,763 | 0 | 0 |
| 1,042 × 16 | 2 | 2,100 | 1,101,258 | 0 | 0 |

Approximate diagnostic milliseconds, rounded. Trial includes move resolution,
removal, placement and reordering. Index construction and grid preparation
in addPiece overlap the trial and replay columns. Instrumentation increases
cost, especially counting grid keys. Use the first table for comparisons.

| Rotation | Trial | Replay 1 | Replay 2 | Float | Unsupported | Index | Grid |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 142 × 1 | 12 | 56 | 31 | 4 | 1 | 19 | 1 |
| 142 × 16 | 133 | 54 | 19 | 4 | 1 | 16 | 29 |
| 235 × 1 | 46 | 476 | 235 | 8 | 4 | 190 | 322 |
| 235 × 11 | 182 | 472 | 245 | 14 | 7 | 210 | 342 |
| 1,042 × 1 | 24 | 553 | 537 | 5 | 7 | 620 | 3 |
| 1,042 × 16 | 214 | 534 | 536 | 5 | 7 | 631 | 26 |

Prioritize task 5 for the synthetic board. Run the task 6 equivalence
investigation independently. On All Tiles, check the cost of copies again
after task 5 and preserve pre-placement support reads in any task 8 experiment.

## Intermediate results after index reuse and guarded replay

The application source at `9502f122` adds index reuse. Task 7 adds the
[guarded move replay](replay-equivalence.md). Each timed column uses the
same workloads and machine as above, with five warmups and 30 samples.
Values show median / p95 milliseconds. Speedup compares baseline and final
medians. Each column is a separate run, so small differences on unchanged
paths can reflect timing variation.

| Board and edit | Baseline | Index reuse | Guarded replay | Speedup | Final replays |
| --- | ---: | ---: | ---: | ---: | ---: |
| 142 rotate 1 | 73.21 / 89.70 | 68.59 / 75.28 | 58.97 / 74.11 | 1.24× | 1 |
| 142 rotate 16 | 134.33 / 154.16 | 137.23 / 154.19 | 120.06 / 134.90 | 1.12× | 1 |
| 235 rotate 1 | 601.53 / 651.82 | 509.51 / 554.46 | 530.23 / 573.13 | 1.13× | 2 |
| 235 rotate 11 | 720.47 / 798.45 | 593.19 / 643.26 | 604.15 / 644.54 | 1.19× | 2 |
| 1,042 rotate 1 | 998.67 / 1070.55 | 417.87 / 498.32 | 262.63 / 293.18 | 3.80× | 1 |
| 1,042 rotate 16 | 1140.92 / 1207.93 | 533.70 / 592.20 | 400.44 / 450.32 | 2.85× | 1 |
| 1,042 paint | 540.90 / 627.54 | 222.41 / 242.77 | 238.87 / 254.67 | 2.26× | 2 |
| 1,042 delete | 1002.84 / 1112.02 | 409.64 / 429.50 | 411.81 / 439.12 | 2.44× | 1 |

The final replay counts come from a separate one-edit run counting external
calls to the rebuild and conflict functions during each action. Only the two
All Tiles rotations used the move fallback. Paint and delete retain their
original calculation paths.

The index change cut static prefix visits on the 1,042-piece single rotation
from 1,085,763 to 1,041. On All Tiles, static visits fell from 56,160 to
29,634 plus 1,562 dynamic blocker visits. All 296 post-blocker grid copies
remained. The 1,042-piece single rotation exceeded the proposed 2× goal.
All Tiles missed it. Investigate grid copying separately before expanding
the move guard.

The four saved traces still match. A separate temporary comparison loaded
the 15 public maps and eight JSON map fixtures at `f0098847`, then repeated
on each optimized version. For each map, rotate the first piece with
follow-land on and the first four pieces (or all if fewer) with it off,
one step around the first piece, restoring the map between edits. All 46
results matched byte for byte after JSON serialization of ordered pieces,
hexes, conflicts, unsupported UIDs, markers, viewing level, conflict contacts,
empty-grid replay conflicts and undo depth. The saved traces additionally
check history contents, marker edits and undo/redo.

The full Node suite (`npm test -- --maxWorkers=2`) passed outside the
restricted sandbox with 6,626 passes, seven expected failures, 11 skipped
and 15 todo. The sandbox blocked subprocess or local server access in the
texture and icon studio tests. TypeScript (`npx tsc -b`) and Biome formatting
passed. Biome lint reported warnings elsewhere and none in the changed files.

## Final results after buffering grid writes

The application revisions are `f0098847` for the baseline harness,
`1c64f4d8` for task 7 and `acf5f19e` for task 8. Timings below are median /
p95 in milliseconds using the same machine and procedure as above. Speedup
uses the first task 8 median against the baseline. A separate diagnostic
counted replays for one edit of each deterministic workload. The fallback
column describes that workload, not the frequency in general use.

| Board and edit | Baseline | Task 7 | Task 8 | Repeat | Speedup | Replays | Move fallback |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 142 rotate 1 | 73.21 / 89.70 | 58.97 / 74.11 | 54.43 / 62.43 | 62.51 / 67.10 | 1.35× | 1 | 0% |
| 142 rotate 16 | 134.33 / 154.16 | 120.06 / 134.90 | 120.59 / 139.51 | 123.27 / 128.17 | 1.11× | 1 | 0% |
| 235 rotate 1 | 601.53 / 651.82 | 530.23 / 573.13 | 298.43 / 329.52 | 308.50 / 341.39 | 2.02× | 2 | 100% |
| 235 rotate 11 | 720.47 / 798.45 | 604.15 / 644.54 | 389.63 / 425.43 | 389.80 / 496.69 | 1.85× | 2 | 100% |
| 1,042 rotate 1 | 998.67 / 1070.55 | 262.63 / 293.18 | 256.43 / 270.80 | 262.89 / 313.17 | 3.89× | 1 | 0% |
| 1,042 rotate 16 | 1140.92 / 1207.93 | 400.44 / 450.32 | 398.60 / 433.20 | 435.78 / 491.82 | 2.86× | 1 | 0% |
| 1,042 paint | 540.90 / 627.54 | 238.87 / 254.67 | 253.25 / 277.19 | 241.83 / 265.91 | 2.14× | 2 | — |
| 1,042 delete | 1002.84 / 1112.02 | 411.81 / 439.12 | 445.36 / 488.71 | 416.28 / 449.76 | 2.25× | 1 | — |

All Tiles single rotation measured 2.02× and 1.95× baseline speed in the
two runs. The 1,042-piece single rotation measured 3.89× and 3.80×.
The first delete p95 was 11% higher than task 7. The repeat was 2% higher.
Neither run regressed against the original baseline.

On All Tiles, comparing the input and returned grid object for each replay
placement showed 314 full copies per rotation at task 7 and zero at task 8.
The earlier 296 count included only copies made after the first blocker.
Trial placement and the initial grid construction still have costs.
All Tiles still needs two replays, and piece-list copies and scans remain.

The existing behavior traces and 46 store edits matched again. A separate
temporary test compared task 7 with task 8 on 100 generated boards, each
with 36 pieces. Seed `0x5b59e36a` drove a 32-bit linear congruential generator
(multiplier 1664525, increment 1013904223). Boards started with a road wall,
then mixed land, water and All Tiles pieces at overlapping heights, alternating
between an empty grid and an 8 × 8 table. Serialized grids, pieces, ordered
conflict UIDs and contacts matched byte for byte. A deliberately unbuffered
version failed the road-wall regression by missing the conflict when grass
replaced the water supporting the wall.

After task 8, the full Vitest suite with two workers passed 6,628 tests
with seven expected failures, 11 skipped and 15 todo. Both TypeScript
checks and Biome formatting passed. Lint completed with warnings. The
production build passed with a chunk-size warning. Browser tests run on CI.

## Public map regression correction after review of 1c10e82b

Review supplied approximately 43,000 matching random store edits, but found
real-map calculation regressions at `1c10e82b`. For example, Uncharted Isle
rose from 21.5/21.7 ms to 32.5/31.7 ms on the reviewer's two-core machine.
Our earlier six-workload matrix did not cover this. The reviewer's GC
measurement rose from 2.2 to 9.6 ms per move. Those are supplied review
results, not measurements reproduced on this host.

The revised buffer never makes the mutable replay grid an object prototype.
Before the first blocker, non-land placements use the original grid copy.
After a blocker, a plain object records writes and a temporary Proxy reads
unwritten keys from the old grid. Conflict queries finish against the old
grid before writes are committed. The Proxy does not escape addPiece.
The existing single-replay guard is unchanged.

The following fresh measurements use the same host, Node and Vitest as
the earlier local report. The reviewer and this host have different timings.
Two baseline runs at `38ca8ed0` and two candidate runs use the new
`public-map-edit.bench.test.ts` file. Each run uses five warmups and 30
samples. Execution order was baseline A, candidate A, candidate B, baseline B.
Only one timing process ran at a time. Each row rotates the first loaded
piece +1 around itself via store movePieces, with default options and the
selection set to that piece. Loading, resetting, planning and assertions are
outside the timer. Each sample asserts the new pose and one undo entry.

Values are median / p95 milliseconds. Speedup divides the mean of the two
baseline medians by the mean of the two candidate medians.

| Public map | Baseline A | Baseline B | Candidate A | Candidate B | Speedup |
| --- | ---: | ---: | ---: | ---: | ---: |
| All_Tiles_SVG_Test | 729.08 / 802.43 | 677.67 / 807.11 | 341.18 / 378.19 | 316.96 / 361.11 | 2.14× |
| AoA_1_The_Shattered_Table | 35.91 / 38.28 | 33.57 / 65.84 | 33.54 / 35.85 | 30.80 / 33.37 | 1.08× |
| AoA_2_Heshva_Basin | 35.40 / 42.98 | 34.12 / 38.96 | 30.19 / 47.95 | 28.92 / 32.27 | 1.18× |
| AoA_3_The_Howling_Pass | 39.58 / 45.63 | 37.67 / 43.25 | 38.34 / 40.01 | 36.39 / 38.77 | 1.03× |
| AoA_4_Vile_Cove | 44.69 / 48.56 | 43.37 / 49.27 | 46.04 / 50.55 | 41.64 / 44.87 | 1.00× |
| BWBB_1_Vengalla_Gulch | 16.11 / 21.75 | 12.78 / 14.81 | 14.00 / 15.66 | 12.37 / 15.95 | 1.10× |
| BWBB_2_Spire_at_Mount_Tildept | 20.18 / 24.47 | 17.72 / 20.72 | 18.47 / 23.99 | 19.00 / 26.69 | 1.01× |
| BWBB_3_The_Minor_Spring | 21.97 / 25.44 | 18.99 / 27.28 | 18.01 / 36.23 | 15.59 / 19.77 | 1.22× |
| Example_Laur_Ruin_Conflict_With_Ground_Underneath | 2.61 / 5.14 | 2.86 / 3.54 | 2.68 / 3.90 | 2.33 / 3.23 | 1.09× |
| Stacking_Legacy_Example | 71.31 / 82.49 | 58.51 / 66.73 | 68.67 / 75.24 | 58.37 / 68.36 | 1.02× |
| Web_1_The_Regenerated_River | 96.87 / 106.96 | 89.21 / 100.67 | 55.85 / 58.03 | 53.35 / 55.06 | 1.70× |
| Web_2_Uncharted_Isle | 64.37 / 70.85 | 60.26 / 64.48 | 50.40 / 56.80 | 48.35 / 55.60 | 1.26× |
| Web_3_Vacant_Post_of_Ostrivick | 47.94 / 53.72 | 43.91 / 47.03 | 45.21 / 53.32 | 41.86 / 47.49 | 1.05× |
| Web_4_Library_of_Laur | 123.11 / 145.82 | 108.88 / 117.78 | 57.06 / 61.97 | 58.75 / 66.55 | 2.00× |
| Web_5_The_Hidden_Fount | 43.76 / 48.16 | 38.05 / 43.63 | 28.95 / 33.02 | 28.48 / 31.90 | 1.42× |

All 15 maps have lower mean medians across these two runs. A few individual
measurements fluctuate above baseline, so these measurements establish no
repeatable slowdown for this workload, not a guarantee for every possible
edit or hardware configuration. Vile Cove and Spire at Mount Tildept remain
close to baseline.

The stored four behavior traces passed again. Serialized state and contacts
matched the existing 46-edit comparison and 100 generated mixed boards.
The reviewer-supplied 43,000-edit result applies to the previous head.


The revised full suite passed 6,628 tests with seven expected failures,
12 skipped and 15 todo. TypeScript and changed-file Biome checks passed.

A fresh original eight-workload sweep also passed every pose and undo check,
with five warmups and 30 samples. These are a separate run from the public-map
sweeps above.

| Workload | Revised median / p95 ms |
| --- | ---: |
| 142 rotate 1 | 66.52 / 84.40 |
| 142 rotate 16 | 143.31 / 176.68 |
| 1,042 rotate 1 | 297.21 / 343.63 |
| 1,042 rotate 16 | 467.02 / 508.03 |
| 235 rotate 1 | 308.64 / 338.48 |
| 235 rotate 11 | 398.34 / 435.53 |
| 1,042 paint | 265.12 / 287.79 |
| 1,042 delete | 479.63 / 543.67 |
