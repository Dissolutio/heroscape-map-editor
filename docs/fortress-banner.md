# Fortress Banner

Fortress Banner is a separate Fortress-family piece. Pointing at a Battlement
mounts it there, at the Battlement's pose; only one Banner fits on a Battlement.
On any other hex it stands like an obstacle, at its own rotation, and is
reported as unsupported.

Banner and Battlement move, turn and are deleted separately. Select both to
move them together. The Banner's
derived blocked footprint spans seven levels and includes the land held by the
Battlement. SVG, PDF, and Flat-tile output draw the piece as a striped
Battlement; the 3D view uses the converted Fortress Banner model.

In 3D the Banner is 10 levels tall: its clip slides 3 levels down over the top
of the 5-level Battlement, and 7 levels stand above it
(`CLASSIC_HEIGHTS.fortressBanner`). The converted model still points at
VirtualScape's edge, so `FORTRESS_BANNER_ON_EDGE` turns it onto the
Battlement's.

One Banner comes in Fortress of the Archkyrie, and in no other set. Its
VirtualScape ID is not known yet, so import and export leave it out.
