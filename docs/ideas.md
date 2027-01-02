# Ideas

Brainstorms and longer notes on items from [TODO.md](../TODO.md).
Nothing here is planned yet.

## Analyze mode

See [Analyze Map](analyze-mode.md) for the current proposal, starting
with a competitive 1v1 glyph report that also supports multiplayer maps.

Can both armies reach the central hill before the fighting starts? Does
moving a ruin one hex give one side a faster route to a glyph? Let a
designer investigate those questions on the board, make an edit, then
switch back to Analyze with the same settings to see what changed.

### Original movement experiments

1. **Distance ruler.** Pick two spaces and show horizontal distance in
   hexes and elevation difference in levels. Add walking cost and trace
   the route once movement is available.
2. **Movement heatmap.** Pick a starting space and set Move to 5. Highlight
   every space a figure can reach in one activation. Tap a destination to
   see the path and where it costs extra movement. Start with a single-space
   walking figure. Show how the calculation handles climbing, water and
   roads, and which rules or abilities it leaves out.
3. **Contested ground.** Starting from the best available space in each
   start zone, calculate the fewest activations each side needs to reach
   every space. Set a limit of one, two or three activations. Scrub Move
   from 4 to 6 and watch which hills and crossings change hands.
4. **Glyph races.** Summarize those results for each glyph and objective.
   Select one to see both routes side by side. Try moving the glyph one
   space and see whether the advantage disappears.

For contested ground, try this legend with patterns as well as colors.

| Overlay | Who can get there within the chosen limit? |
| --- | --- |
| Blue | Blue needs fewer activations or only Blue can reach it |
| Red | Red needs fewer activations or only Red can reach it |
| Purple | Both need the same number of activations |
| Gray | Neither can reach it yet |

On a purple hex, show the actual counts for both sides. A tie on the
first activation means something different from a tie on the third.
These are opportunities to investigate in playtesting. Initiative,
deployment and opposing figures can change who actually gets there first.

### More ways to inspect a battlefield

- **Figure's-eye view.** Put the camera at a figure's eye level and
  adjust its height to check sight lines around ruins and trees.
- **High ground.** Highlight local peaks and show how much of the
  battlefield a figure there can see.
- **Figure stand-ins.** Drop adjustable-height silhouettes on single-
  or double-space bases to check scale, clearance and sight lines.
- **Double-spaced access.** Show valid base orientations and distinguish
  places a figure can stand from places it can walk to.
- **Headroom.** Label spaces under bridges and overhangs with the
  maximum figure height that fits.
- **Chokepoints and islands.** Find narrow passages, spaces whose loss
  disconnects a route, and isolated regions of playable terrain.

## Building at the table

**Build Along.** A full-screen phone view with big previous and next
level buttons. Dim completed levels, show the pieces and quantities
needed for this level, and tap each piece to check it off. Rotate the
instructions to match your seat, keep the screen awake and remember
your place when you close the app.

**Will it fit?** Enter table dimensions and draw the table boundary
around the actual build, even on an infinite map. Reserve room for army
cards, dice trays and drinks. Suggest the rotation with the most room
and flag pieces that hang over the edge as you build.

- Print a tiled, actual-size foundation plan to lay the first level on.
- Divide the instructions between two builders and show where their
  sections join.
- Make packing lists by level or region for bagging tournament maps.
- Estimate build time from piece count, levels and complexity.
- Walk backward through the levels at teardown, checking off inventory
  as pieces go back in the box.

## Editing and inspecting the map

- **Cutaway.** Drag a vertical plane through a hill, tunnel or castle
  to inspect its supports and interior.
- **Exploded view.** Slide levels apart vertically while keeping the
  pieces on each level together.
- **Recent pieces.** Keep the last eight pieces and their rotations
  handy in a strip, especially on phones.
- **Locks and visibility.** Lock a finished foundation, isolate the
  selection or temporarily hide a whole type of terrain.
- **Named regions.** Save areas like West Ridge for selection and
  navigation. Bookmark camera angles and flip to the opponent's view.
- **Coordinates and symmetry.** Show optional hex coordinates for
  discussing a map. Jump from a piece to its symmetry counterpart.
- **Terrain shaping.** Raise or lower a region by one level, filling
  underneath where possible. Flood a bounded depression with water or
  fill a selection with terrain.
- **Start zone counts.** Show progress such as `22/24` over each zone
  while painting.

## Revisions, playtesting and recovery

- **Checkpoints.** Save named versions inside a map, then restore one
  or branch from it to try another design.
- **Visual comparison.** Compare two maps or checkpoints. Highlight
  additions in green, removals in red and terrain changes in yellow.
  Summarize inventory and start zone changes. Also useful for checking
  VirtualScape and PDF round trips.
- **Playtest notebook.** Pin a note like “Move this ruin one hex toward
  the center” to a space. Resolve or hide notes and choose whether to
  include them when sharing.
- **PDF import review.** Keep the location of each ambiguous match.
  Step through them, zoom to the affected piece and confirm or correct it.
- **Local backups.** Download all of My maps in one archive.
- **Map fingerprint.** Show a short code derived from the map contents
  so two builders can check they're using the same revision.

## Making the most of a collection

- **Simultaneous builds.** Pick five maps and see which combinations
  can be on the tables at once. List shortages, what to borrow and
  which map to swap out to make the rest fit.
- **Collection upgrades.** Once there's a gallery, show how many more
  favorites each additional terrain set would let you build.
- **Terrain budget.** Break down piece usage by region and elevation.
  How much terrain is under the castle? How many playable spaces do you
  get per physical piece?
- **Lending.** Pool collections temporarily by QR code and generate a
  return checklist for each owner after the event.

## Scenarios, challenges and sharing

- **Scenario designer.** Add victory conditions, round and army point
  limits, reinforcement zones, special terrain rules, interactive
  objectives and setup instructions. Export a scenario booklet with
  the build instructions.
- **Environmental previews.** Try rising water, advancing lava or
  collapsing terrain at different rounds. Experiment with winter,
  nighttime lighting and jungle fog for pictures.
- **Design challenges.** Generate a prompt and track constraints live.
  Try a two-player map with one Master Set, one jungle expansion, two
  glyphs, a central river and no elevated start zones.
- **Cinematic flythrough.** Orbit the map and visit start zones, glyphs
  and landmarks in a short shareable camera tour.
- **Map statistics card.** Share a picture with dimensions, terrain
  sets, height, piece count and start zones.
- **Random map names.** Suggest a name when the map is ready to share.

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

**Everything a piece needs.** A user-made piece is only part of Hexoscape
when it has all of this, and so is a piece we add ourselves:

- a model at a usable size, with its position and scale set in 3D
- its origin hex, the other hexes it covers, and its possible rotations
- which solid or fluid hexes may touch it
- support: can it sit at a half level, or does it count as a full level up
  while still being drawn half a level lower
- the 2D and PDF look: fill, border, text for each hex, with position, scale
  and rotation, adjustable for each rotation
- a dock icon, and a tiny low-poly version for the spinning Active Piece

**Sharing.** A map that uses a user-made piece carries it along, so people
who don't have the piece still see it. Later maybe a shared library of
pieces. That needs a rule that uploaders own the model or may share it, the
model's license and credit shown with it, and a way to report and remove one.
