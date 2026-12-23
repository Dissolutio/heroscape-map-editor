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
- **The dock** shows every piece the terrain set limits allow, with how many
  are left. Desktop shows them all; phones drill down by family.
- **Active Piece:** the last used piece turns slowly at the top middle.
- **Flying back** lands on the piece's own spot in the dock, or on its family
  when that is closed, which gives a small bounce.

## Using the editor

Scroll sideways to find a piece. On a phone, open a family and use its
leftmost button to go back. Pull up from the row or down from the Active
Piece above the map. The eyedropper and terrain shortcuts can also change
the Active Piece. With a terrain limit, a zero count means that stock is
exhausted.

Turn a held piece with R or the wheel. With touch, keep the first finger
down and tap with another finger on the map or the turn bar. The preview
sits above the finger. A drop on the dock cancels a new piece and returns
an existing one. A rapid downward flick returns a moved piece too.

In paint mode, use Escape or Stop painting to go back to editing. A
one-hex stroke visits each column once and Undo restores the whole stroke.
Larger pieces use individual taps. Objective markers use paint mode so
their name, number, color and footprint can be configured before placement.

## Implementation

The dock hands its pointer to the canvas after a vertical pull. A temporary
piece in the drag controller shares targeting, rotation, edge pan and border
clamping with moves. It enters the board only on drop. Placement goes
through the map click handler and its placement plan. The internal select
state represents normal editing. A placement pen represents painting.

The gesture thresholds live in `src/data/buildGestures.ts`. The browser
coverage in `e2e/pull-to-build.spec.ts` uses Chromium touch events as well
as the mouse.

[Desktop dock](examples/pull-to-build/dock-desktop.png) ·
[Phone dock with Land open](examples/pull-to-build/dock-phone.png)
