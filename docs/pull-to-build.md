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
