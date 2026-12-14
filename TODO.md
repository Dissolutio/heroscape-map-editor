# Hexoscape TODO

One bullet per item, 80 characters or less. Same text as the Project doc
`claude/roadmap.md`. ❓ = needs a decision, 👤 = waiting on John.

## In progress

- 👤 Send Renegade the Proxima Nova guide (docx)
- Licenses: waiting on LeafIt (credit wording) and Didier (VirtualScape)
- Renegade producer: may other fan apps use their models? (asked Dec 7)
- 👤 Tell Ryan what Project Hexagon may reuse (per ASSETS.md)
- 👤 Smoke-test the Windows desktop app on the next release
- Sentry: confirm the next web error reports the right release (#463)

## Next

- After next promotion: check /format/version.json and its docsUrl
- 👤 Ask Caps if he wants a Virtualscape compatibility doc
- Fortress Banner piece: 7 tall, on a battlement (GLB from Virtualscape ready)
- ❓ Confirm cells for obstacles still marked "full hex" (list in #404)
- 👤 Check Ruins 2/3 cells with `?cells=1` (some may be 1 level off)
- ❓ SVG key "Notice centers" wording, maybe "Size and border color"
- OHS picture preset: see-through jungle leaves, quiet glyphs, no table
- SVG: classic shapes that don't scale well (Marvel ruin)
- Virtualscape-style color option
- Edges and nodes step 5: 3D picking and previews on edges
- Edges and nodes step 6: SVG and PDF geometry on edges
- Edges and nodes step 7: occupancy and saving on edges (formatVersion?)
- ❓ Snow trees texture plan (no Virtualscape model)
- 👤 Laur Ruin 1 redo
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

- Bring back Classic fortress models only if users ask
- Arena of the Planeswalker sets (official; John's map coming)
- Freeform mat (Virtualscape's custom hex grid mats)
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
- Homepage: New map, Continue last map, Gallery, Settings (with accounts)
- Database: accounts, saved maps, short share links, browse by terrain
- ❓ Backend: Supabase free tier? (pauses when idle, no backups, 5 GB egress)
- Stay on Vite (no Next.js): Tauri needs a static build; edge functions do SEO
- Maps in Postgres, thumbnails in storage; nightly backup of saved maps
- Map search fields worked out at save (sets, levels, start zones, lava)
- Desktop app sign-in (browser login that hands back to the app)
- Gallery: privacy policy, upload terms, report button, official map credits
- Link preview images for saved gallery maps (from their thumbnails)
- MCP map search for AI assistants (after the Gallery ships)
- Collection in the database; tournament view with TOTK kits
- Shareable map image URL
- 2D builder: zoom, select, rotate, convert
- Copy/paste, saved templates, template library
- Combine selected pieces into one larger piece
- Mouse-only rotation (no wheel)
- Community custom terrain set, behind Include VC Content
- Arena of the Planeswalker terrain
- Custom colors, textures and models
- Virtualscape figure-piece import (needs the mappings)
- Pylon energy beam glow effect
- Glow-in-the-dark toxic tiles and Shroudshroom
- Palm fronds modeled from photos
