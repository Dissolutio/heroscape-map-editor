# Hexoscape TODO

## In progress

- Glyph sticker art asset permissions
- Relay Renegade assets decisions to downstream builders

### Bugs

- Tiles inside a ladder's hex don't render (one owner per hex; KNOWN GAP)

### Pieces and rules

- Fortress Banner needs to be rendered about 0.18 higher (half hex height).
- 👤 Check Ruins 2/3 cells with `?cells=1` (some may be 1 level off)
- 👤 Laur Wall Ruins 1–3: better 3D models, closer to the real pieces
- Fortified Wallcan support land, because it is an exact height to do so. If a land piece has a hex that goes on a level right above a fortified wall's occupied vertical obstruction hexes, it is supported.

### Build dock

- Final styling of the dock (owner's call once it has been used)

### Readability (Free and Bird's eye)

- Selected piece: a clear outline, not solid yellow
- Table top: a cheap texture(s)

### Map menu

- Personal Inventory: its own "User" section, once there are accounts

### Map pictures

- Camera control (FOV+), graphics settings, light/shadow control, all surfaced in the "Take a picture" flow, options to download right after.

### First visit

- 👤 Default map: has 1 sand and 1 rock more than one AoA set; which is wrong?
- 👤 A new default map before the next release?

### Terrain sets

- 👤 Set pictures in the picker: ask Renegade

### Edges and nodes ([design](docs/edges-and-nodes-design.md))

- Step 5: 3D picking and previews on edges
- Step 6: SVG and PDF geometry on edges
- Step 7: occupancy and saving on edges (formatVersion?)

### Code and tests

- CI: 8 to 10 shards for the release PR only
- CI: run a PR's new or edited specs first, in their own job
- Move browser tests that need no browser to Vitest, one spec at a time
- 👤 `hexColors.ts`: split into presets (Renegade, Virtualscape, custom)
- Lighting: measure frame time on a real phone before heavier lighting
- Feedback: triage Sentry reports into issues (PM, when asked)

## Upgrades (Dependabot skips these on purpose)

- React 19, @react-three/fiber 9 and drei 10
- Vite 8 and its React plugin
- TypeScript 7 (native compiler)
- Vitest 5
- three and @types/three, together

## Later

Bigger ideas, with detail in [docs/ideas.md](docs/ideas.md).

### Rules and conflicts

- ❓ Conflict override: let authors accept a conflict (how is it saved?)
- Tell gameplay-rule problems apart from physical ones (Ship Wall, road wall)
- Obstacles: physical shapes and conflicts, their own pass
- Red-conflict recompute: about 8 s per edit on a 5,000-piece board

### UI

- Quick inventory: pieces left, always easy to scan, without another dock
- Tray of unused pieces by terrain set, drag and drop from it
- Lay out my set: place one of each piece from my terrain sets (after the
  infinite grid)
- Inventory hints in the pen selector
- Conflict lens (heat map of problem pieces)
- Command palette, help, tutorial, About
- Copy/paste pieces, groups of pieces and templates
- Combine pieces into a larger one and split it back ([ideas](docs/ideas.md))

### Database (Supabase)

- ❓ Backend: Supabase free tier? (pauses when idle, no backups, 5 GB egress)
- Database: accounts, saved maps, short share links, browse by terrain
- Homepage: New map, Continue last map, Gallery, Settings (with accounts)
- Maps in Postgres, thumbnails in storage; nightly backup of saved maps
- Map search fields worked out at save (sets, levels, start zones, lava)
- Desktop app sign-in (browser login that hands back to the app)
- Gallery: privacy policy, upload terms, report button, official map credits
- Link previews with short links: map name and picture ([ideas](docs/ideas.md))
- Saved templates, public or private, and a template gallery
- Collections in the database; tournament view with TOTK kits
- MCP map search for AI assistants (after the Gallery ships)
- Stay on Vite (no Next.js): Tauri needs a static build; edge functions do SEO

### Virtualscape

- Arena of the Planeswalker sets: template map, convert images and models
- Freeform mat (Virtualscape's custom hex grid mats)

### User-made pieces ([ideas](docs/ideas.md))

- Custom pieces: upload a model, set colors, mark the cells it blocks
- SVG editor for custom pieces, reused in the build instructions

### Effects

- Pylon energy beam glow; laser-cut hex pattern on the deflector shield
- Glow-in-the-dark toxic tiles and Shroudshroom gills
