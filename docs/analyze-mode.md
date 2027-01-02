# Analyze Map

Design proposal · Competitive 1v1 first, any number of players from day one.

A designer moves a ruin, opens Analyze Map, checks the route from each start
zone to a glyph, then closes the report to try another placement. Opening it
again returns to the same comparison with fresh results.

The first release should answer **how far is each glyph from each player,
and which starting spaces give them that distance?** The longer-term goal
is to help designers test whether armies with different movement, range and
flying abilities have ways to contest the same objectives.

## Available in slices 1 and 2

Open **Map → Analyze Map** or press **Alt+A**. Pick a glyph or a distance
to highlight the closest starts. Change **Starts within** and select a
player's count to see every qualifying space. In **Start zones**, select
the closest distance or a multiplayer matrix cell to compare deployment
areas. The section and selections last for the current app session.

All distances are horizontal hex counts. The preview shows the top occupied
hex in each column with start and glyph markers overlaid. The footprint
estimates the area spanned by those hexes, excluding model overhangs.
Visible terrain counts exclude columns topped by obstacles. The movement
model below adds a separate view of surfaces under overhangs.

## Available in slice 3

**Ranged threat** opens the Krav Maga Agents preset. **Zelrig** opens
the area attack preset. Both start at Move 6 and Range 7. Each keeps
its own settings for the map. Choose a whole zone or **Pick start**,
then **Pick firing hex** to isolate one position. **Pick target** traces
one example shot and highlights the positions and starts that allow it.
**Clear** returns to the whole attacking zone.

For Zelrig, compare **Show worst attack** with **Show all attacks**.
Numbers mark the figures affected by targeting that hex. A plus marks
splash and D marks other defending spaces. Swap sides to test the reverse
attack. A selected firing hex limits the comparison.

These are horizontal estimates. Each visible land or fluid column and
each starting coordinate supplies one candidate space. Movement ignores
gaps and obstacles. A shot needs a distinct target within range. The range-only Zelrig view
uses one reference hex, excluding occupied defending spaces, and splash
counts the target and its occupied horizontal neighbors. Neither preview
checks paths, height, engagement, base fit or line of sight.

See the [movement rules audit](movement-rules-audit.md) for sources, verified corrections and open interpretations.

## Available in slice 4

**Movement** uses a single-space figure, initially Move 5 and Height 5.
Pick a start, then any destination. Each number is the earliest turn that
can reach that space. Show one to three turns at a time. A blank can be
reached later, and × means no route under the chosen assumptions. Inspect
a destination beyond the display limit to see its full route. Split circles
show multiple surfaces, highest on the left. The yellow route alternates
solid and dashed segments by turn. The list gives individual step costs,
climbs through the level labels, forced stops and road bonuses.

**Glyph access → Measure** compares horizontal hexes, minimum movement
points or fewest activations. Choosing the cheapest path can give a different
answer from choosing the fastest. For example, going around water can cost
an extra point and save an activation. Select a cell for a route and turn
breakdown, or a glyph for one route per reachable player. Deployment counts
use the selected units. No surface means a marker lacks a usable floor
at its exact placement level. Unreachable means there is a floor but no
route from the available starts. Either suppresses the advantage or spread.

**Ranged threat** and **Zelrig** keep their original range-only default.
Enable **Terrain-aware movement** to restrict firing positions to those
reachable in one walking or flying activation respectively. The estimates
use Height 5 for the Krav and Height 11 for Zelrig and project the resulting positions onto horizontal
columns for attacks. Zelrig tests two-space deployments and landings. Engagement, obstacles on
edges and line of sight remain outside this estimate.

### Movement assumptions

- Walking costs one point per adjacent space plus upward elevation change.
  A rise must be below Height and the whole step must fit in one turn.
  Descents cost one and the estimate ignores falling damage. See the
  [Master Game Guide](https://www.hasbro.com/common/instruct/HeroScape_2nd_Edition_Rules.pdf#page=10).
- Walking onto water ends an activation. The model treats Wellspring
  as water. Power glyphs force a stop and treasure glyphs do not. Molten
  lava forces a stop and the model assumes survival. Other fluid terrain
  adds no level and has no special movement cost in this estimate.
- A turn entirely on road or wall walk, including its start, gets three
  extra points. Routes may stop early to start the next turn on road.
  See the [Road to the Forgotten Forest rules](https://heroscape.glasq.com/rules/mastr_01.html).
- Flying between landing spaces uses horizontal distance, at least one
  point, ignoring obstacles in between. It assumes open access to each
  landing, including overhangs, and never uses the road bonus.
- The graph uses land and fluid surfaces with vertical room for the
  selected height. It models neither special floors nor edge barriers,
  ladder transitions, figure collisions, special powers or damage.
  Always check unusual builds and scenario rules at the table.

## Available in slice 5

**Double-space movement** lets you select a leading and trailing starting
space and inspect reachable orientations over one to three activations.
Walking tracks both halves, permits free flips and requires equal-height end
spaces. Flying tracks both halves through the hex grid and tests equal-height
landing clearance. The flying estimate crosses empty gaps, with open access
to the landing. Neither mode evaluates edge barriers, other figures,
engagement, falling damage or special abilities. Molten-lava routes assume
survival.

In **Zelrig**, terrain-aware movement requires an adjacent pair of starting
spaces and a valid two-space landing. The map combines orientations by
firing hex, including both halves. Choose a defender height for vertical
adjacency. An optional pair of defending hexes models one double-space
figure when the hexes are adjacent. Terrain-aware analysis also requires
the same level. That figure is counted once and the other occupied spaces
are treated as single-space figures. The range-only view uses horizontal
adjacency. Terrain-aware splash uses defender height and elevation. Range
and line of sight remain estimates, and the interface does not model a
full mixed army deployment.

## Sight in threat overlays

In **Ranged threat** or **Zelrig**, enable **Check line of sight** to
filter direct targets through the geometric sight model. The option is
off initially, so range-only estimates remain available. Terrain-aware
movement is a separate switch.

Krav uses a Height 5 observer and an adjustable generic target height.
Zelrig uses Height 11 and the defender height chosen in the report. A
firing hex can represent several reachable levels. It remains a possible
firing position when at least one of those levels has a clear ray to a
usable target surface. Krav targets use any fitting surface in a target
column. Zelrig targets use the actual start-zone marker levels, and either
half of a selected double-space target may be visible.

For Zelrig, sight filters the primary target. Adjacent splash victims do
not need to be visible to the attacker. Target counts and the worst attack
are recomputed from the remaining shots. The display combines possible
orientations by firing hex. A selected target shows one actual clear ray
and reports the source and target levels. The direct-target and firing-
position lists provide the same information without relying on map colors.

Checks run in batches. Until they finish, the map and statistics show a
clearly labeled range-only preview. Pairs with no usable source or target
surface are reported as unavailable and excluded from the filtered result.
An unavailable pair should not be interpreted as a safe shot.

The sight model uses generic figures and simplified obstacle footprints.
It does not account for other figures, card-specific hit zones, engagement
or powers. Range remains horizontal, and the existing movement and gap
assumptions apply. See [Geometric line of sight](#geometric-line-of-sight)
for the underlying method.

## Geometric line of sight

Open **Analyze Map → Line of sight**. Choose an observer and target space,
including their levels, and set each figure's height. The status gives a
deterministic visible or blocked estimate. When blocked, it names the piece
that blocks the most sampled rays. Select **Check every target space** to
see a map overlay and an accessible list of results. The map can also select
spaces, zoom and pan. The report remembers its selections for the map during
the current session.

The observer's eye is at the center of its space, half a level below its
selected height. The target is a generic upright shape sampled at a fixed
set of central and side points at five heights. If any sample is reached,
the result is visible. A dashed line shows the first clear ray, or a blocked
ray ending at the reported blocker. This is a deterministic estimate for
a generic figure, with no figure rotation or manual sight-point adjustment.

Land tiles block as hexagonal prisms. For obstacles, the estimate uses the
editor's existing placement footprints, including edge and node cells, and
approximates other occupied obstacle columns as full hexagonal volumes. The
outlines on the map show those approximations. These shapes can block more
or less than a real model, particularly for trees, irregular ruins and
overhangs. Other figures, exact figure models and card-specific hit zones
are not modeled. The result does not check attack range or engagement.

The [movement rules audit](movement-rules-audit.md) records the related
height and overhang assumptions. Project Hexagon's private sight work and
Hexopolis were reviewed read-only. This implementation uses Hexoscape's
own terrain data and does not copy their code or assets.

## Contested ground

Open **Analyze Map → Contested ground** and select the players, figure
movement and height, and a one-to-three-activation horizon. Each player
starts from its best usable marked space. A space is colored and labeled for
the earliest player, marked with an equals sign for a tie, or shown in gray
when nobody reaches it within the limit. The counts include the starting
spaces at turn zero. Multiple player counts and disconnected start-zone
patches are supported.

Choose a space on the map or in the **Inspect a space** selector to see each
player's earliest arrival and an example route. Route colors are labeled in
the legend. **Results by space** provides the same ownership and arrival
information in text. Missing or unsupported start spaces are reported and
can make the comparison incomplete.

Enable **Show sight from the inspected space** to mark and list spaces that
the generic figure can see from there. This uses the geometric line-of-sight
estimate and the same figure height at both ends. Sight does not change
arrival times and does not imply that a space is in attack range. The
comparison represents independent alternatives for one figure per player.
It does not simulate initiative, opposing figures, attacks or engagement.
Movement, flying, obstacles and sight retain the assumptions described in
the sections below.

## Contents

- [Contested ground](#contested-ground)
- [Sight in threat overlays](#sight-in-threat-overlays)
- [Geometric line of sight](#geometric-line-of-sight)
- [Opening and revisiting the report](#opening-and-revisiting-the-report)
- [Overview and glyph access](#overview-and-glyph-access)
- [Start zones and development](#start-zones-and-development)
- [Movement and contested ground](#movement-and-contested-ground)
- [Ranged threat](#ranged-threat)
- [Zelrig vulnerability](#zelrig-vulnerability)
- [Mapmaking guidance](#mapmaking-guidance)
- [Comparing edits](#comparing-edits)
- [Implementation notes](#implementation-notes)
- [Release slices and checks](#release-slices-and-checks)
- [Open questions](#open-questions)

## Opening and revisiting the report

Add **Analyze Map** beside **View Map Inventory** and **View Pieces Grid**
in the [Map menu](../src/layout/MapMenu.tsx). Propose **Alt+A** as a
remappable shortcut. It's free in the [default bindings](../src/data/hotkeys.ts)
at the time of writing. Check browser and OS behavior before shipping.

Follow the [inventory dialog](../src/inventory/ViewMapInventoryDialog.tsx)
pattern with a wide desktop dialog and a full-screen view on small screens.
The report has its own read-only map. Opening it from either 3D or Bird's Eye
preserves the editor's camera, level, selection, pen and undo history.

Desktop sketch with illustrative numbers. Show only sections and controls
that are available in the current release.

```text
Analyze Map · The Shattered Crossing                              ×
───────────────────────────────────────────────────────────────────
Overview          │ Glyph access                     Hex distance ▾
  Map summary     │
  Glyph access  ◀ │ Glyph                 Red     Blue    Advantage
  Start zones     │ A  Astrid               8        8    Equal
                  │ B  Gerda              [ 7 ]      9    Red by 2
Threats           │ C  Random              10       10    Equal
  Ranged threat   │ D  Random               9        8    Blue by 1
  Zelrig          │
                  │ ┌────────────────────────────────────────────┐
Movement          │ │ Top-down map with B and the nearest Red    │
  Reachability    │ │ starting spaces highlighted                │
  High ground     │ └────────────────────────────────────────────┘
  Chokepoints     │ 7 hexes · Ignores terrain and elevation
                  │ How this works ▾               Show in editor
───────────────────────────────────────────────────────────────────
                                                         Close Esc
```

- Keep the contents visible on desktop. On phones, use a sticky section
  picker above the report and let the map expand to fill the screen.
- Open on Overview the first time. Remember the last section, selected
  players, glyph, movement profile and overlay per map during the session.
  Later, let people star sections to collect them at the top.
- Refresh results after edits. If a selected glyph was deleted, clear its
  highlight and keep the user in Glyph access. Never silently switch to
  a different glyph with the same name.
- Support pan, zoom, tap and keyboard selection. Link the table and map in
  both directions. Provide labels and patterns alongside color.
- Esc or Close returns to the untouched editor view. A separate **Show in
  editor** action could close the report and focus the inspected location.

## Overview and glyph access

Summarize start zone counts and sizes, glyph count, physical footprint,
lowest and highest playable elevations, playable space count and closest
start zone separation. Add each statistic when its calculation is reliable.
Keep the glyph table visible without scrolling past a long list of totals.

### One row per glyph placement

Assign short map labels such as A and B to distinguish duplicate and random
glyphs. Use placement identity for selection. Keep the labels consistent
between the table and map. Include glyph names when known.

Start with **hex distance**. For every player and glyph, take the minimum
horizontal hex distance from any of that player's start spaces to the glyph.
Adjacent spaces are one apart. The starting space costs zero. Ignore height,
gaps, terrain and obstacles. Highlight all tied nearest starts. A geometric
measurement across a river or void says nothing about a walkable route.

Select a row to compare all players, a cell to inspect one player's nearest
starts, or a glyph on the map to select its row. Later, draw actual paths
for movement results. Allow the same comparison for objective markers.

### More than two players

Default to one group per start zone color, including disconnected patches
of the same color. Keep group identity separate from color so scenarios
can later combine zones, define teams or distinguish reinforcements.
The editor currently offers eight colors. Calculations take a list of
groups of any length, with no Red/Blue assumptions.

| Glyph | Red | Blue | Green | Yellow | Spread |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 7 | 7 | 8 | 8 | 1 |
| B | 9 | 6 | 9 | 6 | 3 |
| C | 8 | 8 | 8 | 8 | 0 |

For two players show the nearer side and difference. For more, show the
largest minus smallest distance among selected players and highlight all
ties for nearest. Allow filtering, sticky row labels and horizontal scrolling.
On phones, try one expandable card per glyph.

With one zone, show its distances without an advantage. With no zones or
glyphs, explain what's missing in that section and leave the rest usable.
Distinguish missing inputs, unsupported rules and unreachable destinations
from a real zero. If a player cannot reach a glyph, say which player and
suppress the numeric spread.

### How many good deployment options?

Equal minima can hide an advantage. Expand a glyph row to show cumulative
counts of starting spaces within a chosen budget. Tap a count to see them.

| Example for glyph A | Red | Blue |
| --- | ---: | ---: |
| Closest start | 6 | 6 |
| Within 6 hexes | 1 | 5 |
| Within 7 hexes | 4 | 11 |
| Within 8 hexes | 9 | 17 |

Later, switch the units to movement points or activations. For a Move 5
walker, ask how many starting spaces allow a two-turn glyph grab.

## Start zones and development

- Compare space counts, elevation ranges, elevated spaces, water, jungle
  adjacency, disconnected groups and valid double-space placements.
- For two players show the closest pair of start spaces. For more, offer
  a symmetric distance matrix. Select a cell to see the pair on the map.
- Compare how Move 5 and Move 6 walkers leave the back of each zone.
  Highlight starts that can reach level 2 in one activation, exits onto
  roads and places where several routes funnel through a single space.
- Let the designer select front or back spaces manually for irregular
  deployments. A nearest pair alone doesn't define a whole front line.

## Movement and contested ground

Keep three measures separate wherever distances appear.

| Measure | Question |
| --- | --- |
| Hex distance | How far apart are these coordinates horizontally? |
| Movement cost | How many movement points does a route require under this profile? |
| Activations | How many turns does the figure need, including forced stops and unused movement? |

A route costing ten points might take more than two Move 5 activations.
Track turn boundaries and show where a figure must stop. Explain supported
rules for climbing, water, roads, flying and special terrain beside the result.

1. Pick two spaces for a ruler with horizontal distance and elevation change.
2. Pick a starting space and Move value for a reachability overlay. Inspect
   a destination to trace a route and see individual costs and stops.
3. Compare earliest arrivals from selected zones over one to three
   activations. Change Move from 4 to 6 to see which crossings change hands.
   Mark the earliest player, ties and spaces nobody reaches within the limit.
   Show actual counts on inspection, including all tied players.
4. Inspect a glyph race with routes side by side. Compare walkers and flyers
   and check whether a slower army can contest the approach from height.

Later views could show connected peaks, attack routes uphill, isolated
regions, chokepoints, headroom under bridges, double-space orientations,
figure stand-ins and a figure's-eye camera. See [the original brainstorm](ideas.md#analyze-mode).

## Ranged threat

Start with editable profiles. They model the named properties only. Avoid
requiring a complete army card database.

| Profile | Move | Range | Movement | Use |
| --- | ---: | ---: | --- | --- |
| Basic melee | 5 | 1 | Walking | Engagement |
| Fast melee | 6 | 1 | Walking | Engagement |
| Basic ranged | 5 | 6 | Walking | Threat |
| Krav Maga Agents | 6 | 7 | Walking | Single-agent threat |
| Zelrig | 6 | 7 | Flying | Double-space landing and area attack |
| Custom | Adjustable | Adjustable | Selectable | Experiment |

Choose a start space or an entire zone. Highlight possible movement
destinations, spaces in attack range from those destinations and optionally
the number of distinct firing positions covering each space. Count each
firing position once even when several starts can reach it.

- Tap a firing position to isolate its coverage.
- Tap a threatened space to work backward to firing positions and starts.
- Show a selected attack line and distinguish it from the movement path.
- Later, save custom profiles locally and share sets of benchmark profiles.

A whole-zone overlay combines alternatives. It doesn't imply a squad can
occupy all those positions at once. Label geometric previews **Range only**
and list ignored constraints on the map. A Move 6 plus Range 7 outline
is a first estimate. Terrain, legal landing spaces, engagement and line of
sight can change the result. Never label a range-only result a legal attack.

## Zelrig vulnerability

Choose attacking and defending zones, then offer **Swap sides**. Use the
Move 6 flying, Range 7 special attack profile. Begin with a hypothetical
defender occupying every starting space with a separate single-space figure.
Keep deployment assumptions visible.

| Example opening attack report | Result |
| --- | ---: |
| Directly targetable starting spaces | 9 of 24 |
| Starting spaces exposed including splash | 16 of 24 |
| Starting spaces outside modeled exposure | 8 of 24 |
| Most figures affected by one attack | 6 |
| Landing positions for that best target | 3 |

Offer **Show worst attack** and **Show all attacks**. Connect three layers.

1. **Landings.** Highlight candidate placements from the attacking zone.
   For terrain-aware results, check both halves of the base at deployment
   and landing, including orientation and clearance.
2. **Targets.** Select a landing to narrow the direct targets. Label each
   target with the largest number of figures one attack there could affect.
3. **Splash.** Select a target to show the primary figure and adjacent
   figures affected together. Highlight landing positions that allow it.

Keep the union of exposed spaces separate from the maximum in one attack.
Also count distinct primary targets exposing five or more figures, so one
target reachable from several landings doesn't inflate the count.

For a flat, filled single-space cluster, test a center target surrounded by
six figures. Later, allow explicit deployments with double-spaced targets.
Evaluate adjacency around both occupied spaces, account for elevation and
count each figure once. Verify the reported eight-figure example against
the rules and a concrete layout before adopting any fixed cap. Show which
checks are approximate, especially adjacency, landing legality and LOS.

## Mapmaking guidance

These starting points come from **Shurrig** and **Superfrog**, as shared
by the project owner. Keep author attribution with each recommendation.
They're competitive 1v1 design heuristics. Offer them as an optional checklist
with measurements and map highlights. Leave the final judgment to the
designer and avoid an overall balance score.

### Shurrig

| Advice | What Analyze could show |
| --- | --- |
| Use 24 spaces per competitive start zone. | Counts by player, with 24 as the competitive reference. |
| Aim for about 13–16 hexes from front to front and a similar span across the glyphs or map edges. | Closest starts, glyph separation and a ruler for chosen edges. Confirm the intended axes and counting convention. |
| Aim for 7–10 movement from the front to a glyph, reachable in two non-flying turns. | Show walking cost and actual activations to each glyph from both sides. Geometric distance alone can't evaluate this. |
| Level 4 is typical, with some level 5. Higher ground can favor flyers and ranged flyers. | Show highest playable level, its area and the arrival gap between walkers and flyers. |
| Can Move 5 figures develop from the back as well as Move 6 figures? | Compare access to level 2 from the same rear spaces. |
| Can non-flyers reach both glyphs fairly and attack them from height? | Show routes and nearby higher attack positions for each glyph. |
| Can range or flying dominate? Are there single-space bottlenecks? | Compare threat coverage, alternate approaches and one-space passages. |

### Superfrog

| Advice | What Analyze could show |
| --- | --- |
| Aim for level 4, with 3 or 5 also workable. Provide at least two nearby areas at maximum height. | Group adjacent peak spaces, show their sizes and measure the gaps between groups. |
| Space glyphs evenly from both sides on levels 0–1, possibly 2. Give them nearby height 1–2 levels higher and keep them 5+ spaces from maximum height. | Show glyph level, access by player, nearby higher spaces and distance to the nearest peak. |
| Offer good approaches to peaks, often adjacent road or a clear path around level 2 without repeated climbs. | Trace uphill routes, road access and elevation changes. |
| Scatter intermediate height one level below maximum. | Highlight those spaces and their distribution. |
| Keep jungle near lower ground, preferably level 2 or below. | Highlight elevations of spaces adjacent to jungle. |
| Use shadow beside the next level up to protect climbers, for example five spaces from a start zone. | Mark candidate shadow approaches and distance from each zone. |
| Make deployment areas obvious by a line, a 24-hex piece, terrain type or another clear boundary. | Hide start markers temporarily and ask whether players can recognize the zones. |
| Use coherent terrain color regions. | Offer a clean top-down preview for visual review. |
| Keep LOS blockers adjacent or at least three spaces apart. Consider the same spacing around water and map edges. | Highlight narrow gaps for review. Confirm how to measure multi-hex footprints and which water and edge pairings to check. |

Some questions are best answered by looking at a map. For example, a
designer might deliberately put a glyph nearer one side to offset a safer
approach from the other. Keep the measurements available when guidance is off.

## Comparing edits

A later **Set baseline** action could retain current results locally while
the designer edits terrain. On reopening, show Before, Now and Change for
glyph access, peak arrival, maximum splash and exposed spaces. Compare the
same profiles, player groups and targets. Flag changed assumptions or removed
placements instead of reporting a misleading improvement. This can work
without full map version history.

## Implementation notes

Keep calculations independent of React and Three.js. A possible home is
`src/analysis/` with the dialog, navigation, settings and map there,
individual reports in `sections/`, editable presets in `profiles/` and pure
board, distance, movement, flying, adjacency, range and area calculations
in `engine/`.

- **First slice.** Read start and glyph placements from the current board.
  Use [hex utilities](../src/utils/hex-utils.ts) for coordinates. Preserve
  placement identity and elevation even for horizontal measurements.
- **Report map.** Reuse geometry and viewport calculations from the
  [SVG renderer](../src/svg-map/SvgMapDisplay.tsx) where useful. Keep
  overlays separate from export settings. Fit the built area on infinite
  maps and allow inspecting different levels at the same coordinate.
- **Playable surfaces.** For movement, derive where figures can stand from
  [piece cells](../src/data/hexGrid/pieceCells.ts) and
  [features](../src/data/hexGrid/pieceFeatures.ts). A bridge deck and the
  ground below it are separate destinations. Represent both occupied spaces
  and orientation for double-spaced figures. Distinguish fitting at a
  destination from being able to reach it.
- **Results.** Keep enough information to explain each number on the map.
  Calculate expensive sections on demand. Reuse results only while board
  contents, relevant profile settings and rule assumptions still match.

## Release slices and checks

Aim to ship the first two slices together. Each later slice should be useful
independently.

| Slice | Deliverable | Check before shipping |
| --- | --- | --- |
| 1 | Dialog, shortcut, contents, summary, glyph and zone distances | Test zero, one, two and four players, duplicate glyphs, ties, overlapping coordinates and missing inputs. |
| 2 | Interactive overview map and deployment counts | Link cells to highlights both ways. Edit a glyph and reopen. Verify fresh results, preserved editor state and phone navigation. |
| 3 | Range-only profiles and preliminary Zelrig exposure | Label approximations. Test overlap, edge targets and the difference between a union and one attack. |
| 4 | Terrain-aware movement, flying and activations | Test climbs, water stops, road routes, unreachable islands and a bridge over a playable space. |
| 5 | Double-space movement, adjacency and refined splash | Test orientation, clearance, uneven terrain and figures touching multiple affected spaces. |
| Later | LOS, high ground, chokepoints, contested ground, guidance and baselines | Compare results with hand-checked maps and playtests. |

## Open questions

- Which profiles and terrain rules should define the default two-turn glyph
  test? How do tournament designers count front-to-front and edge distances?
- For Zelrig, do designers want to avoid every opening shot or limit the
  number of figures at risk? Which other units should become benchmarks?
- Which guidance should be grouped into optional community checklists?
  Add links to the original advice when available.
