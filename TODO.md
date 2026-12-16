# Hexoscape TODO

One bullet per item, 80 characters or less. Same text as the Project doc
`claude/roadmap.md`. ❓ = needs a decision, 👤 = waiting on John.

## In progress

<<<<<<< Updated upstream
=======
- Renegade producer: may other fan apps use their models? (asked Dec 7)
- 👤 Tell Ryan what Project Hexagon may reuse (per ASSETS.md)
- 👤 Smoke-test the Windows desktop app on the next release
>>>>>>> Stashed changes
- Sentry: confirm the next web error reports the right release (#463)
- Licenses: wording received from LeafIt, awaiting deployment greenlight from their team, and awaiting response from Didier (VirtualScape)
- Renegade producer: may other fan apps use their models? (asked Dec 7)
    * Tell Project Hexagon what they may reuse (per ASSETS.md)
    * Tell VirtualScape what they may reuse (per ASSETS.md)

## Next
- `dockyard-svg-walls.test.ts` This is a whole user created map just to test some small things. We can make a new, smaller example map to tighten this up.
- Edges and nodes step 5: 3D picking and previews on edges
- Edges and nodes step 6: SVG and PDF geometry on edges
- Edges and nodes step 7: occupancy and saving on edges (formatVersion?)
- Fortress Banner piece: 7 tall, on a battlement (convert GLB from Virtualscape)
- 👤 Check Ruins 2/3 cells with `?cells=1` (some may be 1 level off)
- 👤  `hexColor.ts`: cleanup this file and cleanly separate colors for different presets:
    * Renegade color option
    * Virtualscape color option
    * Custom color options
- 👤 Laur Wall Ruins: new 3D models. Currently 3 variants of laur ruin exist: 
  `Pieces.laurWallRuin1`, `Pieces.laurWallRuin2`, `Pieces.laurWallRuin3`.
  We should find or make some better 3D models that more closely model the physical pieces.
- Link previews: edge function shows the map name from share links
- Fluid stacks: show the tall-stack warning once, not on every click
- Castle arch: wall walk pen shows no preview on its 3 top hexes
- Convert terrain dropdown: give focus back after a choice (as pen mode)
- Attached pieces: block the cells the template maps show (prompt ready)
- Placing or dragging ladders, battlements etc.: show amber in the preview
- Glyphs, objective markers, start zones float up and sink (with a toggle)
- Rope ladder below level 6: allowed, but a red conflict with the table
- Ladder column: block one more level above the top ladder (connectors)
- Road wall on fluid: lower it onto the fluid in 3D only
- Ship Bow: warn when deck-side land joins land half a level off

## Upgrades (Dependabot skips these on purpose)

- React 19, @react-three/fiber 9 and drei 10
- Vite 8 and its React plugin
- TypeScript 7 (native compiler)
- Vitest 5
- three and @types/three, together
- opentype.js 2 (can't read our Inter font yet)

## Later
### TODO UI
- 👤 UI layout rework: fewer clicks, no tabs on the left
- Map inventory always visible
- Tray of unused pieces by terrain set, drag and drop from it
- Always-visible pen, level and errors
- Inventory hints in the pen selector
- Conflict lens (heat map of problem pieces)
- ❓ Conflict override: let authors accept a conflict (how is it saved?)
- Tell gameplay-rule problems apart from physical ones (Ship Wall, road wall)
- Red-conflict recompute: about 8 s per edit on a 5,000-piece board
- Command palette, help, tutorial, About
- Stay on Vite (no Next.js): Tauri needs a static build; edge functions do SEO
- Copy/paste piece/groups of pieces/templates
- Combine selected pieces into one larger piece (for instance, 2 2-hex pieces and 1 3-hex piece can form a 7-hex piece, and vice versa), the 24-hex piece is the one that easily branches into hundreds of possibilities, so we need some kind of guiding UI that relinquishes control back to the user anytime the user wants

  ### TODO VirtualScape
- 👤 Ask Caps if he wants a Virtualscape compatibility doc
- Snow trees, update model and texture, convert Virtualscape model
- Arena of the Planeswalker (AotP) terrain sets: just needs a template map and conversion of images and models from latest VirtualScape build into .glb format for R3F render.
- Freeform mat (Virtualscape's custom hex grid mats)

  ### TODO Database (Supabase)
- ❓ Backend: Supabase free tier? (pauses when idle, no backups, 5 GB egress)
- User saved templates: public or non, template gallery
- Homepage: New map, Continue last map, Gallery, Settings (with accounts)
- Database: accounts, saved maps, short share links, browse by terrain
- Maps in Postgres, thumbnails in storage; nightly backup of saved maps
- Map search fields worked out at save (sets, levels, start zones, lava)
- Desktop app sign-in (browser login that hands back to the app)
- Gallery: privacy policy, upload terms, report button, official map credits
- Link preview images for saved gallery maps (from their thumbnails)
    * Shareable map image URL. Could be an image generated from map data, 
    or an image saved when the user saves a map. Maybe we could save multiple
    rotations and user can choose the best looking one to be the public facing thumbnail?
- MCP map search for AI assistants (after the Gallery ships)
- Collection in the database; tournament view with TOTK kits

  ### TODO 2D Builder (Mobile first)
- 2D builder: zoom, select, rotate, convert, this needs a lot of detail, and is blocked by a UI overhaul

  ### TODO User Generated Pieces
- Custom colors, textures and models. User can upload a model to R2 if they it to be shareable, or just import one from their own computer locally. The app automatically applies a decimation to get the object under 5000 polygons. If they want a texture object, they need to host it on R2, our app would just let them assign colors to meshes that are part of their model. Filesize has to be under a certain amount. Then just like we assemble our text fixture maps to check conflicts between pieces, we would allow them to place their piece, adjust the size and scale and position, and mark hex by hex which hex coordinates are blocked by their new piece. We could even add edges and nodes, so the user can make precise templates. Once the template for rotation 0 is established, they can choose if the piece has 6 rotations like most pieces, 12 rotations like some pieces, or maybe more rotations if our future app supports it.
- SVG editor, with some basic options like fill, border, text displayed for the whole shape and how to position it (we can do the math on repositioning for each rotation), they can make adjustments per-rotation if they want to, or leave some things on auto. They can choose fill color, border color and thickness, sub-level colors can be auto (mimicking 50% opacity against white background) or manual. This same 2D shape that they make for their custom piece can be used in the build instructions.

  ### TODO Special FX
- Pylon energy beam glow effect, deflector shield hex pattern to resemble real life laser cut acrylic.
- Glow-in-the-dark toxic tiles and Shroudshroom gills
  ### TODO SVG:
- These pieces do not scale correctly in Illustrator. This is not a big problem, but if we wanted these shapes to behave as well as other shapes do (no stroke on paths or polygons, tracing text to paths). Marro Hive, Ruins 2, Ruins 3, Ruins Marvel, Battlement, Ladder, Castle Corner / End / Straight / Arch