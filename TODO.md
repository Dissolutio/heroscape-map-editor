# Hexoscape TODO

One bullet per item, 80 characters or less; detail goes in a linked doc.
Same text as the Project doc `claude/roadmap.md`.
❓ = needs a decision, 👤 = waiting on the owner.

## In progress

- 👤 Glyph sticker art: Renegade's OK before the next release
- Licenses: LeafIt wording in, awaiting their go-ahead; Didier hasn't replied
- Renegade: may other fan apps use their models? (asked Dec 7)
- 👤 Tell Project Hexagon what they may reuse (per ASSETS.md)
- 👤 Tell VirtualScape what they may reuse (per ASSETS.md)

## Next

### Bugs

- Tiles inside a ladder's hex don't render (one owner per hex; KNOWN GAP)

### Pieces and rules

- Fortress Banner piece: 7 tall, on a battlement (convert Virtualscape GLB)
- 👤 Check Ruins 2/3 cells with `?cells=1` (some may be 1 level off)
- 👤 Laur Wall Ruins 1–3: better 3D models, closer to the real pieces

### Bird's eye ([plan](docs/birds-eye-plan.md))

- 👤 One switch: Bird's eye, Free or Print (owner is designing it)
- Flat tiles: draw the last 11 partial pieces in full
- Bird's eye replaces the 2D view: remove its page in one clean commit
- "Download SVG" group in the menu: today's options, plus chosen levels

### Build dock

- Piece icons: small pictures of the real models, with a quality setting
- Final styling of the dock (owner's call once it has been used)

### Readability (Free and Bird's eye)

- Selected piece: a clear outline, not solid yellow
- Solid land in Medium and High: a clear seam between pieces
- Conflicts: click the badge to slide the pieces apart; no X's
- Table top: a cheap texture (#721)

### Phones

- Multi-select: the Select button becomes a switch; the pen comes back after
- The map must not shift when the dock changes height (#720)
- Action log: a tiny light that pulses in the action's color; tap for the log

### Map menu

- Convert the map shape from the menu in one tap (#722)
- Personal Inventory: its own "User" section, once there are accounts

### Map pictures

- 👤 Camera mode: you are the camera, settings around the edges (mockup)
- The picture becomes the camera's screen: crop, map portrait, download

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

### Bird's eye editing (after v1.1)

- On-screen joystick as an optional way to pan (gestures come first)
- Drag-to-paint rows of tiles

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

- 👤 Ask Caps if he wants a Virtualscape compatibility doc
- Snow trees: new model and texture (convert the Virtualscape model)
- Arena of the Planeswalker sets: template map, convert images and models
- Freeform mat (Virtualscape's custom hex grid mats)

### User-made pieces ([ideas](docs/ideas.md))

- Custom pieces: upload a model, set colors, mark the cells it blocks
- SVG editor for custom pieces, reused in the build instructions

### Effects

- Pylon energy beam glow; laser-cut hex pattern on the deflector shield
- Glow-in-the-dark toxic tiles and Shroudshroom gills
