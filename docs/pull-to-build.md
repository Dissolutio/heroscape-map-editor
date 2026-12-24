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
| Double-tap a piece in the dock | Paint mode, until you double-tap again |

- **Paint mode:** 1-hex pieces paint while dragging; larger ones place one
  per tap.
- **Turning while dragging:** on touch the dock becomes one big turn button
  for the other thumb, and a second finger on the map also turns. With a
  mouse: the wheel or R.
- **The dock** shows only pieces the terrain sets allow, with how many are
  left. Full-height and half-height terrain drill down by terrain type, then
  size. Map marks drill down to start zones, power glyphs, treasure glyphs,
  objective markers, and available Marvel, C3V, playtest, and custom glyphs.
  Types with one size go straight to that piece; other families stay flat on
  both desktop and phones.
- **Active Piece:** the last used piece turns slowly in the middle of the dock.
- **Dock tools:** Paint, Pick from map, and Search sit to its left; viewing
  level controls sit to its right. Rotation stays beside the Active Piece
  while painting. Undo and Redo remain in the phone map-history controls and
  join the desktop dock toolbar.
- **Flying back** lands on the piece's own spot in the dock, or on its family
  when that is closed, which gives a small bounce.

## Using the editor

Scroll sideways to find a piece. Open a terrain or map-mark family, then a
type or category; use the leftmost `‹` button to go back. Returning to a level
restores its scroll position. Pull up from the row or down from the Active
Piece. Paint toggles painting with the Active Piece; double-tapping the Active
Piece or a stock tile still toggles the same state. Pick from map uses the
tapped piece itself on touch screens and returns to normal editing after the
pick. With a terrain limit, a zero count means that stock is exhausted.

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
`src/data/buildPickerFamilies.ts`; the same hierarchy is used on desktop and
phones. Pick from map resolves the piece hit by the map's pointer handler,
including touch, instead of relying on hover state.

The gesture thresholds live in `src/data/buildGestures.ts`. The browser
coverage in `e2e/pull-to-build.spec.ts` uses Chromium touch events as well
as the mouse.

[Desktop dock](examples/pull-to-build/dock-desktop.png) ·
[Phone dock prototype](examples/pull-to-build/dock-phone.png)
