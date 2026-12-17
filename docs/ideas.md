# Ideas

Bigger ideas from `TODO.md`, in more detail. Nothing here is planned yet.

## Combine and split pieces

Combine selected pieces into one larger piece, and split it back: for
example two 2-hex pieces and a 3-hex piece make a 7-hex piece, and the other
way round. The 24-hex piece branches into hundreds of possibilities, so this
needs guiding UI that hands control back to the user whenever they want it.

## Map thumbnails and link previews

A shareable image of a map. It could be generated from the map data, or saved
when the user saves the map. We could save several rotations and let the user
choose the best-looking one as the public thumbnail. The same image serves as
the link preview for saved gallery maps.

## User-made pieces

**Models.** A user can upload a model to R2 to share it, or import one from
their own computer. The app decimates it to under 5,000 polygons and keeps
the file under a size limit. Textured models must be hosted on R2; otherwise
the app lets the user assign colors to the model's meshes.

**Cells.** Just as our template maps check conflicts between pieces, the user
places their piece, adjusts its size, scale and position, and marks hex by
hex which cells it blocks, including edges and nodes for precise templates.
Once rotation 0 is set, they choose whether it has 6 rotations like most
pieces, 12 like some, or more if the app supports it later.

**2D shape.** An SVG editor with fill, border and text for the whole shape,
and where to place the text (we do the math for each rotation). Users can
adjust each rotation or leave it automatic. They choose fill color, border
color and thickness; sub-level colors are automatic (like 50% opacity on
white) or manual. The same 2D shape is used in the build instructions.
