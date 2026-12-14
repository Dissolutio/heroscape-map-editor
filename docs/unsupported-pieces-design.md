# Design: unsupported-piece flags

Status: owner decisions recorded 2026-12-12 (see Decisions). This is not a change to placement,
saved maps, or the physical rules. Citations describe `dev` at design time;
source and characterization tests take precedence over this inventory.

## 1. Current inventory

`BoardPiece.altitude` is the placement/support altitude, not necessarily the
visible surface. A table hex is an actual `empty` hex at level 0, not an
arbitrary missing hex. Half-level surfaces, ship decks, and cells overwritten
by another piece make a simple “is there a hex below?” test incorrect.
`addPiece` also checks space and clearance; those are collision/placement
checks, not evidence that a piece has support.

The only derived amber checks today are port add-ons (including the Deflector
Shield) and Ship Walls ([`unsupportedPieces.ts:13`](../src/data/unsupportedPieces.ts#L13)).
All other rows below have **no after-the-fact amber flag**.

| Category | Current placement support, not proposed physics | After placement |
| --- | --- | --- |
| Solid land, including generic solid and ordinary wall walk | Strict `addPiece`: all footprint positions on table, **or** at least one solid/castle base or ship deck, **or** fluid at a half-level placement altitude. Wall walk over a castle wall takes a special branch. Click resolution additionally requires a target allowed by `canPlaceLandTileOnHex`. [`addPiece.ts:193`](../src/data/addPiece.ts#L193), [`addPiece.ts:715`](../src/data/addPiece.ts#L715), [`addPiece.ts:866`](../src/data/addPiece.ts#L866), [`placement.ts:539`](../src/data/placement.ts#L539), [`board-utils.ts:116`](../src/utils/board-utils.ts#L116). | None. |
| Fluid land, including generic fluid | Same table/solid/base/deck alternatives, or at least one fluid under the footprint. `isSettledOnFluid` requires at least one fluid and every other position fluid or missing; without a ship deck this changes the surface increment to 0.5. Mixed solid/table/obstacle support uses a whole-level increment. Solid on a half-level fluid cap also increments by 0.5. These are height rules, not proof that missing positions support weight. [`addPiece.ts:147`](../src/data/addPiece.ts#L147), [`addPiece.ts:866`](../src/data/addPiece.ts#L866), [`board-utils.ts:21`](../src/utils/board-utils.ts#L21), [`board-utils.ts:91`](../src/utils/board-utils.ts#L91). | None, even above a gap. |
| Multi-hex land, partially supported | The same **one** qualifying support hex suffices; the other footprint positions may be missing. Placement also requires free output space. The pointer gate can refuse a particular clicked surface even when another footprint hex would satisfy the strict predicate. [`addPiece.ts:203`](../src/data/addPiece.ts#L203), [`addPiece.ts:873`](../src/data/addPiece.ts#L873), [`placement.ts:539`](../src/data/placement.ts#L539). | None. |
| Laur pillars and stacked pillars | As port-pillar obstacles, all footprint support must be land (solid or fluid) or table; a matching-shape pillar at the same coordinates and +8 placement levels is an alternative. Click resolution rejects different shapes and inherits rotation; the stack lookup itself checks shape, coordinates and altitude, not rotation. [`addPiece.ts:74`](../src/data/addPiece.ts#L74), [`addPiece.ts:251`](../src/data/addPiece.ts#L251), [`laurPillarStacking.ts:33`](../src/data/laurPillarStacking.ts#L33), [`placement.ts:522`](../src/data/placement.ts#L522). | Pillars themselves: none. Laur add-ons require every end's same-family pillar port at the add-on altitude and correct coordinates/feature; checked even though strict `addPiece` just records the add-on. [`laurAddonSupport.ts:13`](../src/data/laurAddonSupport.ts#L13), [`addPiece.ts:312`](../src/data/addPiece.ts#L312). |
| Trees, bushes, palms, other ordinary obstacles | Strict obstacle support is solid under **all** footprint hexes or table under all; space and vertical clearance are separate checks. Cannon and port pillars additionally accept land including fluid under all. [`addPiece.ts:212`](../src/data/addPiece.ts#L212), [`addPiece.ts:251`](../src/data/addPiece.ts#L251), [`addPiece.ts:741`](../src/data/addPiece.ts#L741). | None. |
| Ruins and Fortified Wall | Strict branch checks solid only under the template's marked critical support hexes: three for Ruins 2/3, one for Fortified Wall. It does **not** use the ordinary obstacle/table predicate. The templates are explicitly approximate. [`addPiece.ts:407`](../src/data/addPiece.ts#L407), [`vertical-obstruction-templates.ts:158`](../src/data/vertical-obstruction-templates.ts#L158). | None. |
| Seated obstacles, including outcrops, glaciers, Hive and Marvel ruins | Registry distinguishes built-in bases (Hive, glaciers, outcrops) and separate bases (Marvel variants), with era-dependent Rock Outcrop 3. Strict `addPiece` applies the obstacle/bridging predicate, not a complete seat rule. Placement planning finds allowed existing bases and simulates missing **separate** bases; evaluation accepts a complete same-altitude seat when the ordinary obstacle support check would otherwise fail. [`seatedObstacles.ts:27`](../src/data/seatedObstacles.ts#L27), [`seatedObstacles.ts:58`](../src/data/seatedObstacles.ts#L58), [`placement.ts:186`](../src/data/placement.ts#L186), [`placement.ts:681`](../src/data/placement.ts#L681). | None. Built-in bases are not independent board pieces; do not flag them missing. |
| Bridging obstacles | Glacier 3/4/6 and Rock/Lava/Toxic Outcrop 3 pass strict support with at least one solid under the footprint, in addition to the ordinary all-solid/table alternatives. The comment mentions Hive, but Hive is **not** in `isBridgingObstaclePieceID`; do not treat the comment as enforcement. [`board-utils.ts:65`](../src/utils/board-utils.ts#L65), [`addPiece.ts:251`](../src/data/addPiece.ts#L251). | None. |
| Battlement, road wall, rope ladder | `addPiece` accepts them without a support check; battlement and road wall explicitly use `true`, rope ladder is recorded directly. Click resolution chooses an edge/anchor at clicked altitude minus one, so -1 is valid when attached at table level; drag uses the canonical edge anchor. This is an anchor convention, not a physical support test. [`addPiece.ts:270`](../src/data/addPiece.ts#L270), [`addPiece.ts:303`](../src/data/addPiece.ts#L303), [`placement.ts:498`](../src/data/placement.ts#L498), [`dragMove.ts:783`](../src/data/dragMove.ts#L783). | None. |
| Ladder | Strict `addPiece`: all table, all land (including fluid), or all ladder vertical-clearance cells beneath; plus space/clearance. Click stacking selects a ladder one level higher and its rotation; group-drag has a matching-position/rotation support special case. Preview traces a ladder chain to adjust its **visual** fluid height, not an independent physical support rule. [`addPiece.ts:269`](../src/data/addPiece.ts#L269), [`addPiece.ts:342`](../src/data/addPiece.ts#L342), [`placement.ts:519`](../src/data/placement.ts#L519), [`dragMove.ts:222`](../src/data/dragMove.ts#L222), [`PiecePreview.tsx:402`](../src/world/PiecePreview.tsx#L402). | None. |
| Castle base, wall, arch and wall walk | Base: table or at least one solid. Wall: all solid, all table, or all castle base/wall/arch cells. Arch: both outer hexes solid or all table. Wall walk on a castle wall is a separate branch; on other ground it is ordinary solid land. Clicks on a wall/arch top allow only a wall or wall walk, not an arch. [`addPiece.ts:485`](../src/data/addPiece.ts#L485), [`addPiece.ts:528`](../src/data/addPiece.ts#L528), [`addPiece.ts:600`](../src/data/addPiece.ts#L600), [`addPiece.ts:715`](../src/data/addPiece.ts#L715), [`placement.ts:487`](../src/data/placement.ts#L487). | None. A castle wall can overwrite the base's hex, so the final single-owner grid alone is insufficient to identify every supporter. |
| Ship Bow and Ship Wall | Strict obstacle support unconditionally accepts ships; they use whole-level ship altitude even over half-level fluid. Bow stands on its own by existing decision. Wall's **separate** physical check requires solid land on all four rotated interlock interface hexes at the wall's own level; below-wall support and counterweight are not checked. [`addPiece.ts:163`](../src/data/addPiece.ts#L163), [`addPiece.ts:251`](../src/data/addPiece.ts#L251), [`shipWallSupport.ts:15`](../src/data/shipWallSupport.ts#L15), [`shipWallSupport.ts:90`](../src/data/shipWallSupport.ts#L90). | Bow never amber; Wall amber when any interface is missing. |
| Glyphs and glyph bases | Power/treasure glyphs are obstacle pieces: all land (solid **or fluid**) or all solid, but not bare table, plus space/clearance. Generic solid/fluid tiles used beneath them follow the land rules above; there is no separate generic glyph-base support branch. The power-glyph model preview condition is less restrictive than the treasure preview; model visibility is not the authoritative strict test. [`pieces.ts:127`](../src/data/pieces.ts#L127), [`addPiece.ts:251`](../src/data/addPiece.ts#L251), [`PiecePreview.tsx:1037`](../src/world/PiecePreview.tsx#L1037). | None. In particular strict `addPiece` currently accepts a glyph on a whole-level fluid cap. |
| Start zones | Abstract boardPieces-only overlays; duplicate same-coordinate/altitude zones are rejected, but their branch bypasses the computed obstacle support predicate. [`addPiece.ts:284`](../src/data/addPiece.ts#L284). | None. |
| Objective markers | Not `BoardPiece`s: stored in map metadata. Their own placement/drag check **blocks** if any footprint cell is out of bounds, not a cap, or overlaps another marker; this is an exception to the general permissive-piece premise. 3D positioning returns null if the cap disappears. [`objectiveMarkerPlacement.ts:17`](../src/data/objectiveMarkerPlacement.ts#L17), [`objectiveMarker3D.ts:255`](../src/world/models/objectiveMarker3D.ts#L255), [`mapDisplayClickHandler.tsx:248`](../src/world/mapDisplayClickHandler.tsx#L248). | No amber set; a marker may disappear in 3D after losing a cap. |
| Void, pylons, Deflector Shield | Void Mat/Marker are non-occupying paper, click-resolved to table level 0. Pylons are port-pillar obstacles, so strict support allows all land including fluid or table. Shield is a port add-on: strict `addPiece` accepts it; its two matching pylon ports are checked separately. [`placement.ts:482`](../src/data/placement.ts#L482), [`pieces.ts:1257`](../src/data/pieces.ts#L1257), [`portPieces.ts:70`](../src/data/portPieces.ts#L70). | Shield amber for missing ports; no mat/marker/pylon flag. |
| Automatic bases | Only missing separate seated bases are proposed in a placement plan and placed as ordinary land in the same paint operation. Existing matching bases are reused; a built-in seat must not create another base. Each separate base has its own land support rule. [`placement.ts:186`](../src/data/placement.ts#L186), [`map-slice.ts:251`](../src/store/map-slice.ts#L251). | No base flag. |

`evaluatePlacement` probes strict and permissive `addPiece`, then reports
strict failures as preview conflicts; `smartPlacement` also probes both
([`placement.ts:579`](../src/data/placement.ts#L579),
[`smartPlacement.ts:81`](../src/data/smartPlacement.ts#L81)). Laur and Ship
Wall amber are additional preview checks
([`placementPreview.ts:39`](../src/data/placementPreview.ts#L39)).
Do not equate preview red/orange, strict failure, physical support and a
permissive paint rejection.

## 2. One source of truth

Introduce a pure, deterministic query, conceptually:

```ts
getPieceSupport(board, piece): { supported: true } |
  { supported: false, reason: SupportReason }
```

`board` includes the table, `setsUsed`, indexed piece contributions, hex
surfaces, ship decks and canonical edge/node/port features. Reasons are typed
codes with structured details (such as missing interface hexes), not UI text.
Use adapters for `BoardPiece` and, separately, objective-marker anchors if
owner decisions bring markers into scope. Unknown/unregistered IDs and invalid
rotations are explicit errors/diagnostics, not silently “supported”.

For an existing piece evaluate **as if that UID were removed and then placed at
its saved coordinates, rotation and placement altitude**, without mutating the
board or snapping/repositioning it. Other pieces remain at their saved
positions. Reconstruct the support view with that UID excluded, including
surfaces it covered or overwrote, not just `filter(boardHexes, uid)`: a cell
has only one owner, and naive filtering loses displaced supporters and castle
bases. Build a multi-owner contribution/index view from canonical
`boardPieces` and replay semantics; preserve table cells, level/half-level
surfaces, open bases, deck and ports. Test against a slow exclude-and-rebuild
reference, including replay order and overlapping owners. If excluding and
replaying changes another piece's generated surface altitude, capture and
compare the established board contribution explicitly rather than assuming
replay is invariant. No per-piece whole-board replay in the hot path.

**Extraction without changing placement results:**

1. Characterize each existing strict predicate and special case, including
   errors, automatic seats, `isVsTile` normalization, output surface altitude,
   permissive paths, and click/preview gates. Extract the existing support
   predicates out of `addPiece` into the pure query and feed its result back
   to the same branches; leave clearance, collisions, targeting, height,
   duplicate handling, error precedence and permissive writes where they are.
   Existing placement tests must pass unchanged. No UI in this step.
2. The API also dispatches the existing port and Ship Wall evaluators. Their
   physical result is currently **not** a strict `addPiece` refusal. Preserve
   that contract with explicit, documented legacy branch policy: the query
   reports unsupported, but those two branches keep accepting it. Likewise
   complete seated-base preview handling must remain unchanged. This means
   identical reporting does not yet imply identical rejection policy.
3. After the owner decides the rules below, use that same query for derived
   amber, previews, smart/strict support checks and reasons. Migrate each
   exception deliberately with dedicated changed-behavior tests and owner
   approval; never silently change legacy strict results in the extraction
   PR. Placement remains permissive and flags instead of moving/removing
   pieces. If the owner retains exceptions to strict rejection, document them
   as policy, not a second implementation of physical support.

The legacy floating-fluid example is not solved simply by moving the predicate:
a tile at saved altitude 2 with no surface at altitude 2 is unsupported even
though water exists lower down. Conversely, an intact half-level fluid stack
must remain intact and use `isSettledOnFluid`; do not normalize saved heights.
The owner-decided physical rules must be layered in only after parity.

## Decisions (owner, 2026-12-12)

The owner accepted every recommended default in section 3. In short:

- **Q1:** one supported hex is enough for multi-hex land, fluid included.
- **Q2:** floating fluid over a gap is unsupported (amber).
- **Q3:** a glyph on a whole-level fluid cap is fine.
- **Q4, Q12:** support cascades: a piece resting only on unsupported pieces is
  amber too, unless an alternative supported contact holds it. Ports count
  only when their provider is itself supported.
- **Q5:** objective markers move from refusing placement to placing and
  flagging amber, and stay visible when their tile is gone. Separate, later
  PR (step 6). Start zones need no support.
- **Q6–Q8, Q10:** keep the current per-family rules until physically verified.
- **Q9:** battlements, road walls, rope ladders and ladders are flagged when
  their attachment is missing, but only after the owner confirms which sides
  and rotations hold each physical piece. Not before.
  Confirmed 2026-12-13 and implemented, amber only, in
  [`attachedPieceSupport.ts`](../src/data/attachedPieceSupport.ts): land
  (solid, fluid, wall walk; not castle wall or base) holds a rope ladder at
  its own hex, a battlement at the hex in its rotation direction, a ladder
  stack (same hex, same rotation, touching levels) at any one ladder's facing
  hex, and a road wall only at all five
  hexes along its side.
- **Q11:** Ship Wall keeps its four interlocks; Ship Bow stays self-supporting
  at any altitude.
- **Q13:** old maps load exactly as saved, flags are computed on load, one
  non-blocking summary. No migration, no auto-fix.

**Recomputation (PM decision, supersedes the index-first plan in section 4):**
start with a full bottom-up support pass over the board after each edit, load
and undo/redo, the same way conflicts are already recomputed. Measure it on
the owner's largest real maps and the synthetic 5,000-piece board. Build the
incremental reverse-dependency index only if the measurement misses the
budget. Section 4's index design stays here as the fallback plan.

**Order:** solid and fluid land first (deleting a tile from under something is
where floating pieces come from), then obstacles and the other families one at
a time as their physical rules are confirmed.

## 3. Owner questions and recommended defaults

Recommendations are proposals, not descriptions of today's behavior. Preserve
existing placement until each relevant decision is approved.

1. **Is one supported hex enough for multi-hex land, including fluid?**
   Default: yes, retain the current one-contact rule, including table/deck;
   verify actual physical pieces before requiring more contacts.
2. **Is a fluid tile floating above a gap unsupported?** Default: yes; require
   a valid contact at its actual placement altitude, not merely fluid below.
3. **Is a glyph on a whole-level fluid cap unsupported?** Default: no, retain
   current glyph-on-land behavior; separately confirm physical fit. Solid
   land's restriction must not be copied blindly to glyphs.
4. **Should support cascade through an unsupported supporter?** Default: yes,
   a piece is supported only if a sufficient set of its providers is itself
   supported; alternative supported contacts can save it. Show the root and
   downstream reasons distinctly. Ship Bow and table are roots. See cycle
   handling below.
5. **Do start zones or objective markers require support?** Default: no for
   abstract start zones; yes for objective markers, all footprint caps as
   today. Keep their distinct data models; explicitly approve whether to replace
   marker placement/drag refusal with permissive placement plus amber, and
   whether unsupported markers should remain visible. Recommended: yes to
   both, in a separate behavior PR.
6. **Which solid/fluid or table contacts support ordinary obstacles, pylons,
   cannon, and Laur pillars?** Default: retain current per-family predicates,
   including fluid for port pillars/cannon, until physically verified.
7. **For seated and bridging pieces, which contacts and base types are
   sufficient?** Default: retain current bridge list and contact rule; require
   complete matching separate seats where the seat is physically necessary,
   treat built-in seats as intrinsic, and verify Hive and era-specific outcrops.
8. **Are the current ruin/fortified-wall critical hexes, castle wall/base and
   arch rules physically sufficient?** Default: retain the present templates
   and castle predicates, including both arch ends; verify table/edge cases.
9. **What anchors battlements, road walls, rope ladders and ladders? Is an edge
   at altitude -1 on the table valid?** Default: require the actual compatible
   adjacent attachment or ladder stack, not merely a nearby hex; allow -1
   when its attachment is at table level. Confirm compatible types and which
   side/rotation holds each physical piece before flagging them.
10. **Do stacked Laur pillars require matching shape, rotation and a supported
    lower pillar?** Default: matching shape and +8 as today, preserve current
    rotation behavior pending measurement; cascade from a supported lower
    pillar if question 4 is accepted.
11. **Should Ship Wall require all four solid interlocks, and Ship Bow remain
    self-supporting at any saved altitude?** Default: preserve both existing
    decisions; verify whether a floating Bow needs a table/other root and
    whether counterweight is ever modeled.
12. **Should ungrounded Laur/Shield ports count when their pillar/pylon is
    itself unsupported?** Default: no if cascading is approved; require every
    required port and a supported provider, with alternatives respected.
13. **How should legacy physically questionable maps be introduced?** Default:
    preserve every piece and saved altitude, compute flags on load, and show
    one non-blocking summary linking to the grid; no migration or auto-fix.

## 4. Recomputation and performance

Keep unsupported UIDs and reason/index caches derived, never serialized or
treated as independent undo history. Use a reverse dependency index: spatial
keys for support surface `(hex, altitude)` at whole and half levels, table,
ship deck and wall interface locations; canonical `(feature, altitude,
family/provider-coordinate)` for ports and edges; plus seat/stack and
`setsUsed` dependencies. Record **all candidate keys a piece reads**, including
currently empty keys, not only providers it happened to find. Otherwise adding
a missing support can never clear amber.

On an edit collect old **and** new contributions, changed read keys, footprint
and rotation, and affected UIDs; update indexes transactionally. Re-evaluate
the changed pieces and reverse dependents at those keys. If support changes,
enqueue their dependents (including same-level Ship Wall contacts, port
endpoints, attached edges and +8 pillar stacks), not just pieces directly
above. Re-evaluate all alternatives before changing status. Process vertical
dependencies bottom-up; where same-level interlocks create cycles, compute the
least fixed point from independently supported roots for the affected component,
applying each piece's complete AND/OR contact requirements at every step. An
ungrounded cycle cannot certify itself; external support can ground one only
when it satisfies those requirements. Never rely on set iteration order.

- **Add/remove:** `paintTile` and `unpaintTile` in
  [`map-slice.ts:236`](../src/store/map-slice.ts#L236) batch automatic bases,
  displaced/revealed owners and removed seat groups in one update. Diff the
  old/new contribution keys even when the visible cell owner does not change.
- **Move/rotate/group move:** [`movePieces.ts:40`](../src/data/movePieces.ts#L40)
  removes all movers first and reconstructs conflicts; index old and final
  positions as one transaction, including restored displaced pieces.
- **Conversion, shape/fit/resize, metadata:** conversions rebuild in
  [`map-slice.ts:367`](../src/store/map-slice.ts#L367); compare old/new pieces,
  table, and relevant `setsUsed`, invalidating seat definitions on era changes.
  Whole-board translations or wholesale replacements may rebuild the index.
- **Load:** after final normalized replay/table is ready, build the index and
  evaluate all pieces once; use [`loadMap`](../src/store/map-slice.ts#L1065).
  Preserve unknown-piece drop/warning behavior and saved ordering/altitudes.
- **Undo/redo:** Zundo restores pieces/hexes but not problem sets
  ([`store.ts:36`](../src/store/store.ts#L36)); current UI wrappers call
  `recomputeConflicts` ([`undoWithSelectionRestore.ts:5`](../src/utils/undoWithSelectionRestore.ts#L5)).
  Reconcile the index against restored snapshots and update amber before
  publishing a consistent visible state; test every supported undo entry
  point, including load undo. Invalidate/rebuild if index provenance is
  unknown rather than reuse stale state.
- **Rebuild seam:** [`rebuildBoardStateFromPieces`](../src/data/rebuildBoardState.ts#L30)
  already does a full permissive replay for collisions; have it produce or
  seed indexed contributions on unavoidable full replays. The support
  increment must not introduce another full map scan per piece or claim that
  the existing conflict replay is incremental. Group operations and `setsUsed`
  changes can legitimately affect the whole map.

Budget: on the owner's laptop, production build, use a reproducible 40 x 40
table with 5,000 `boardPieces`: mixed 1/3/7-hex land, half-level fluid,
obstacles, 100 edge/port/ship pieces and a 40-piece vertical cascade. Time
support index maintenance and evaluation separately from existing replay and
rendering, with warmed-up 100 add/delete/move samples: p95 **<= 8 ms** per
single local edit, including the 40-piece cascade; full load/index build
**<= 200 ms**. Also report total edit/undo time and baseline, device/browser,
memory, changed-key counts and worst case. These are acceptance targets, not
measurements; worst-case edits touching the entire graph can be O(N). Compare
every incremental result with a full reference on randomized edit sequences;
never trade correctness for the budget.

## 5. Presentation

- **3D:** reuse/extract the non-raycast amber cross/footprint from
  [`PlacementFootprint`](../src/world/PlacementFootprint.tsx); existing
  [`MapBoardPiece3D`](../src/world/MapBoardPiece3D.tsx#L184) already renders
  it for Laur/Shield and Ship Wall. Extend a shared UID-keyed overlay layer
  for legacy Low land bodies/caps and per-hex Medium/High instances, ordinary
  obstacle models, ladders, castles and edge pieces. Place it at an actually
  visible surface/feature, including half-levels and -1 edges; don't rely on
  `altitude + 1` for every family. Use instancing/batching for many warnings,
  without adding attributes beyond the existing land geometry limit, changing
  raycasts, or hiding selected/dragged pieces. Markers need their separate
  overlay path if question 5 is approved. Honor viewing level and visibility
  toggles, and handle buried or displaced geometry via the grid/readout.
- **Both problems:** keep conflict **red** and unsupported **amber** with
  distinct shapes/patterns as well as color. Show both simultaneously:
  red conflict outline plus amber cross, never suppress either reason. Existing
  preview styles use orange for conflict and red for blocked
  ([`placementPreviewStyle.ts:12`](../src/world/placementPreviewStyle.ts#L12));
  harmonize deliberately without confusing blocked with conflict. Do not
  claim an existing universal red 3D piece overlay.
- **Selected readout:** add an amber “Unsupported” line with reason for a
  single piece and counts for multi-selection; show it alongside “Conflicted”.
  Contrary to the task premise, the current
  [`SelectedPieceControls.tsx:87`](../src/controls/SelectedPieceControls.tsx#L87)
  status component has conflict/buried lines but no unsupported line.
- **Right-click:** add “Select unsupported” to the selection actions, selecting
  all currently visible, selectable unsupported board pieces; disable when
  none. Respect level, glyph/start-zone visibility and existing selection
  conventions. Offer a separate marker selection path if included, because
  markers are not board-piece UIDs.
- **Pieces Grid:** add sortable “Unsupported” Yes/No and a dedicated
  unsupported-only filter; retain conflict column/filter independently so
  both statuses are discoverable. Keep zoom/select behavior and accessible
  labels; include a reason in the row or details.
- **Action log:** no separate per-piece support-change entries: a derived
  cascade is not an edit and would flood undo history. The existing actual
  edit/undo entry remains; optionally show a non-undoable aggregated load
  summary rather than logging each newly amber piece.
- **SVG/PDF:** no amber by default. They are build instructions with locked
  colors/legends, not interactive diagnostics; adding overlays would obscure
  pieces and change established exports. A future explicit opt-in diagnostic
  export can use the same reasons and a legend, with SVG and PDF parity.

## 6. Test plan

Add pure characterization tests per inventory row, register every new test
file in [`src/__tests__/README.md`](../src/__tests__/README.md). Cover all
rotations, partial/all/missing contacts, empty table versus absent cells,
whole/half levels and mixed fluid/deck, strict and permissive behavior,
off-map and altitude -1, stack shape/rotation, port families and both ends,
ship interface neighbors, built-in/separate/automatic seats and `setsUsed`,
ruin support templates, castle overwritten bases, glyphs, abstract overlays,
and objective markers separately. Assert no mutation, correct reasons, and
parity between strict, preview and existing-piece evaluation where their
policy is intended to match. Verify both conflict and unsupported can coexist.
Include unrelated overlapping pieces, replay order, move old/new footprints,
alternative supports, upward chains, grounded/ungrounded cycles, undo/redo,
load, conversion, and indexed-vs-full-reference randomized sequences.

- First changed pin, **only after question 2 is approved**: in
  [`fluid-stacking-audit.test.ts:431`](../src/__tests__/fluid-stacking-audit.test.ts#L431),
  floating water becomes amber, still not conflicted. The adjacent legacy
  nine-tile test at line 409 currently expects *no* unsupported pieces; update
  its amber expectation for the actual saved gaps while preserving every
  recorded altitude, surface, run length and warning expectation.
- [`replay-conflicts.test.ts:121`](../src/__tests__/replay-conflicts.test.ts#L121)
  is an `it.fails` expecting conflict for a floating piece. When implemented,
  change the assertion to the chosen separate unsupported set and change
  `it.fails` to `it`; leave conflict independent.
- [`place-and-remove.test.ts:517`](../src/__tests__/place-and-remove.test.ts#L517)
  expects strict rejection of a Laur add-on without a pillar. Keep it as
  `it.fails` during parity extraction and while that rejection policy remains
  unchanged. Flip only if strict rejection is deliberately approved and
  implemented; similarly the invalid rotation gap at line 490 is separate.
  Do not weaken unrelated duplicate/collision known gaps.
- Preserve existing Laur/Shield and ship flag tests and no-serialization
  assertions; update expected cascade cases only after approval.

One e2e flow: on `/hs?e2e=1`, wait for `__APP_READY__`, create a supported
piece above a base, delete the base through the real UI using
`screenPosOfPiece(uid)`, assert its accessible selected status says
“Unsupported” and the amber marker is mounted, undo through the UI, and assert
both clear. Extend the read-only test bridge with unsupported UIDs and marker
presence if needed; a canvas screenshot alone is not a semantic assertion.
Follow [`e2e/README.md`](../e2e/README.md); CI runs e2e, not the owner's local
machine. Add focused Low and per-hex renderer checks for the warning overlay.

## 7. Reviewable steps

Sizes are rough engineering estimates, excluding physical verification.

1. **Pure support query and characterization, no UI** (M, 2–3 days; local
   prompt). Extract existing strict predicates and existing Laur/ship checks,
   preserve legacy branch policy and all existing placement tests unchanged.
   No new global amber behavior; document parity exceptions in tests.
2. **Owner-approved physical rules and reference derivation** (L, 3–5 days;
   cloud issue). Resolve section 3; add per-family cases, direct vs cascading
   decisions, reason codes and a full reference derived set. Explicitly
   separate any intentional strict-policy change from the parity PR.
3. **Incremental invalidation and store integration** (L, 3–5 days; local
   prompt). Wire add/remove/move/conversion/load/undo, diff and reverse index,
   compare with reference, measure budget and retain no-serialization.
4. **3D and preview parity** (M–L, 2–4 days; local prompt). Shared overlay,
   both land tiers, models, edge cases and simultaneous red/amber, with
   targeted rendering and e2e coverage.
5. **Discovery and diagnostics** (M, 2–3 days; cloud issue). Selected status,
   context menu, grid/filter, load summary and accessible UI. Preserve exports
   and action-log semantics; include delete/undo e2e.
6. **Objective-marker policy, if approved** (M, 2–3 days; cloud issue).
   Separate marker UID/index/selection/render path and explicit migration
   from its current blocked placement, with tests. No saved-format migration.

Each PR must be independently reviewable; step 2 should not ship speculative
physics before owner answers. An owner may split it by verified family.

## 8. Risks and open constraints

- Old maps may light up widely, especially legacy whole-level fluid stacks.
  Preserve maps exactly, summarize once, explain reasons, and do not conflate
  the flag with the existing fluid run-length warning.
- Single-owner `boardHexes` loses overwritten support and `isCap` is rendering
  state, not a general structural proof. Independent contribution indexing,
  replay parity and realistic overlap cases are essential.
- Per-piece replay, broad subscriptions and thousands of marker meshes can
  destroy performance. Measure whole-edit costs as well as support-only costs;
  batch visual overlays and avoid scanning on hover.
- Strict, click, preview, drag, seated-plan and physical support differ today.
  A shared predicate cannot preserve contradictory behavior *and* enforce a
  new rule everywhere without explicit compatibility policy and later
  approved behavior changes. Placement errors and permissive workflows must
  remain stable in the extraction PR.
- Cascades have alternatives and possible cycles; naive recursive “any amber
  below” causes false positives and self-supporting loops. Missing-key reverse
  indexes must react when supports appear as well as disappear.
- Objective markers currently block placement and can disappear when their cap
  disappears; treating them as ordinary pieces would silently alter behavior
  and miss their separate storage/selection model.
- Physical geometry, support points and interlocks are not fully verified.
  The existing bridge list and ruin templates are approximations, not a claim
  of real-world correctness. Confirm with actual pieces before expanding rules.
