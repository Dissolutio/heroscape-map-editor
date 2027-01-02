# Pull to build

Decided by the owner on 2026-12-23 after playing the prototype
([prototypes/pull-to-build.html](prototypes/pull-to-build.html), open it in a
browser). It replaces pen modes and the Select mode.

| You do | It does |
| --- | --- |
| Pull a piece out of the dock | Places a new piece where you drop it |
| Drag a piece on the map | Moves it |
| Tap a piece | Selects it |
| Tap empty space | Deselects; never places anything |
| Drag empty space | Moves the camera |
| Double-tap a piece on the map | It flies back into the dock |
| Flick a dragged piece down, or drop it on the dock | Same |
| Tap a piece in the dock | Makes it the Active Piece; the Paint button paints with it |

- **Paint mode:** 1-hex pieces paint while dragging; larger ones place one
  per tap.
- **Turning while dragging:** on touch the dock becomes one big turn button
  for the other thumb, and a second finger on the map also turns. With a
  mouse: the wheel or R.
- **The dock** shows only pieces the terrain sets allow, with how many are
  left. It has one layout for phones and one for desktop (600 px and wider),
  with the same pieces, tiles and limits.
- **Active Piece:** the last used piece turns slowly in the dock, in a fixed
  place, with the tools and the viewing level and its level stack beside it.
  Rotation shows with it while painting.
- **Dock tools:** Paint and Pick from map; desktop adds Undo, Redo and Search.
  On phones Undo and Redo stay in the map's corner.

## The dock on phones

One row: families, then terrain type or map-mark group, then size or piece.
Types with one size go straight to that piece. The other families have no
middle level.

- **The All button** at the left opens a sheet with every piece, over the map.
  There a tap makes a piece active and closes the sheet. Nothing is pulled from
  it, so it can scroll up and down where it doesn't fit.
- **All and All, condensed** (Settings, General) replace the families with two
  or three rows of every piece. They scroll sideways together and a pull upwards
  takes a piece out, as in the one row. A phone held sideways has two rows for
  both. As on desktop, a map limited to terrain sets starts with All, and the
  choice is remembered for each kind of map. Glyphs and markers have a button
  under All, and one in the sheet.

## The dock on desktop

- **Families** are always in view, with icon and name. The open one is marked
  and remembered.
- **The open family's pieces** wrap in a panel that only scrolls up and down.
  Terrain shows every type as a group with its sizes side by side. Other
  families show icon tiles. Map marks show one group at a time.
- **Categories, All, Condensed:** a switch beside the level. All shows every
  piece at once, scrolling up and down. Condensed shows them as small as they
  go; from 1280 px wide they all fit. Both name the piece under the pointer at
  the left. Glyphs and objective markers have a button at the left of the top bar. A map starts
  with Categories, a map limited to terrain sets with All, and the choice is
  remembered for each. A window under 840 px has no room for the switch and
  shows Categories. Under a finger, All and Condensed scroll sideways.
- **Height:** about a third of the window, the same for every family, so the
  map stays still. The fold button leaves one row of families, the Active
  Piece, tools and level (two rows where one is too narrow). The choice is
  remembered.
- **Search** takes the panel's place and lists every piece.
- **Keyboard:** Tab reaches the families and then the pieces, arrow keys move
  between pieces, and Enter makes a piece active. Paint is its own button.
- **A phone held sideways** (short and touch) keeps the phone dock. A short
  window with a mouse keeps the desktop dock.

- **Flying back** lands on the piece's own spot in the dock, or on its family
  when that is closed, which gives a small bounce.

## Using the editor

On a phone, scroll sideways to find a piece and use the leftmost `‹` button to
go back; returning to a level restores its scroll position. Pull up from the
row, up from the desktop panel, or down from the Active Piece. Paint toggles
painting with the Active Piece. Pick from map uses the tapped piece itself on touch screens and
returns to normal editing after the pick. With a terrain limit, a zero count
means that stock is exhausted.

Turn a held piece with R or the wheel. With touch, keep the first finger
down and tap with another finger on the map or the turn bar. The preview
sits above the finger. A drop on the dock cancels a new piece and returns
an existing one. A rapid downward flick returns a moved piece too.

In paint mode, use Escape or the Paint toggle to go back to editing. A
one-hex stroke visits each column once and Undo restores the whole stroke.
Larger pieces use individual taps. Objective markers use paint mode so
their name, number, color and footprint can be configured before placement.

## Implementation

The dock hands its pointer to the canvas after a vertical pull. A temporary
piece in the drag controller shares targeting, rotation, edge pan and border
clamping with moves. It enters the board only on drop. Placement goes
through the map click handler and its placement plan. The internal select
state represents normal editing. A placement pen represents painting. Picker
families and nested terrain/map-mark categories are declared in
`src/data/buildPickerFamilies.ts`; the same data is used on desktop and phones.
The dock's parts are in `src/controls/buildDock/`. Pick from map resolves the piece hit by the map's pointer handler,
including touch, instead of relying on hover state.

The gesture thresholds live in `src/data/buildGestures.ts`.

| Width | Light | Dark |
| --- | --- | --- |
| 1280 | [picture](examples/pull-to-build/dock-1280-light.png) | [picture](examples/pull-to-build/dock-1280-dark.png) |
| 700 | [picture](examples/pull-to-build/dock-700-light.png) | [picture](examples/pull-to-build/dock-700-dark.png) |
| 390 | [picture](examples/pull-to-build/dock-390-light.png) | [picture](examples/pull-to-build/dock-390-dark.png) |
