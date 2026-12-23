# Fortress Banner

Fortress Banner is a separate Fortress-family piece placed on an existing
Battlement. It must match the Battlement's edge, rotation, and altitude, and
only one Banner may be attached to a Battlement. Removing the Battlement does
not remove the Banner; the remaining Banner is reported as unsupported.

The two instances stay separate in `boardPieces`. Selection transforms pair a
Banner with its Battlement so they move and rotate together. The Banner's
derived blocked footprint spans seven levels and includes the land held by the
Battlement. SVG, PDF, and Flat-tile output draw the piece as a striped
Battlement; the 3D view uses the converted Fortress Banner model.

The Banner has a zero-count entry in the blank inventory. Its terrain-set
quantities and VirtualScape numeric IDs are not established, so no quantities
or import/export identifiers are inferred here.
