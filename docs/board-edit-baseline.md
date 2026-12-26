# Board edit baseline

[Roadmap](board-replay-roadmap.md) tasks 1–4, before optimization.
Application source matches `7161e842`. Linux, Intel Core i5-10210U, Node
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
