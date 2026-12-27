# Assets: sources, licenses and credits

Hexoscape's code and the assets Hexoscape made itself are dedicated to the
public domain under [CC0 1.0](./LICENSE). **Everything else listed here keeps
its own terms, and CC0 does not apply to it.** Before reusing any file from
`public/` or `assets-src/`, find it below.

HeroScape is a trademark of Hasbro, licensed to Renegade Game Studios.
Hexoscape is a fan-made map editor. It is not affiliated with or endorsed by
Hasbro.

Model files are in `public/` unless noted. Several files were decimated
(simplified), scaled or positioned in Blender by John (Dissolutio) for use in
the app; that work doesn't change the original terms.

## Renegade Game Studios: all rights reserved, used with permission

© Renegade Game Studios. Used in Hexoscape with permission. Not covered by
CC0. No reuse in other projects.

- `shroudshroom7.glb`, `shroudshroom10.glb`, `shroudshroom13_2.glb`
- `FortifiedWall.glb`, `cannon.glb`
- `ship-bow_v3.glb`, `ship-wall_v2.glb`, `rope-ladder_v2.glb`

Only decimated versions are hosted, never Renegade's full-detail files.

## SkyWhaIe (Thingiverse): CC BY-NC-SA

[SkyWalls (for Heroscape)](https://www.thingiverse.com/thing:6060285) and
[SkyWalls (for Heroscape) Thickened](https://www.thingiverse.com/thing:6732242)
by [SkyWhaIe](https://www.thingiverse.com/SkyWhaIe/designs), licensed under
Creative Commons Attribution-NonCommercial-ShareAlike (version as stated on
each Thingiverse page). SkyWhaIe confirmed Hexoscape may keep using them
(2026-12-06). Hexoscape's changes to these models are shared under the same
license. Not CC0; no commercial use.

- `laur-pillar-from-hs-blendfile.glb`,
  `laur-triangle-pillar-from-hs-blendfile.glb`: the pillar top is from
  SkyWalls; the rest of each pillar (sub-decor, facade, inner facade, base)
  was made by John.
- `laurwall-long_v2.glb`: from SkyWalls Thickened, decimated and edited.
- `laurwall-long-arch_v2.glb`: made by altering `laurwall-long_v2.glb`.

## aschlauch (Thingiverse)

By [Arthur Schlauch (aschlauch)](https://www.thingiverse.com/aschlauch/designs).

- `forgotten-forest-tree-low-poly-colored.glb` (Low-tier snow evergreen): from
  [Evergreen Trees](https://www.thingiverse.com/thing:4775433), Creative
  Commons Public Domain Dedication (CC0). Decimated and adjusted, with a
  shader written for Hexoscape.
- `uncolored-decimated-glacier-outcrop-1.glb`, `-3.glb`, `-4.glb`, `-6.glb`:
  from [Heroscape Glaciers Rock Outcrops with Pins](https://www.thingiverse.com/thing:5520244),
  Creative Commons Attribution (CC BY). Decimated and adjusted. Credit
  aschlauch when reusing.

## VirtualScape: free to share, no commercial use

Converted from the terrain models in the original VirtualScape (release 1.070,
2009) by Didier (virtualscape@free.fr), not from later re-releases.
VirtualScape's terms: it may be used and distributed freely, but no one may
earn money with it. Hexoscape is free and earns nothing from these models.
Not CC0. Don't use them in anything sold or paid for, and credit VirtualScape.

- `vs-castle-base.glb`, `vs-castle-wall.glb`, `vs-fortress-arch.glb`,
  `vs-fortress-door.glb`, `vs-fortress-ladder.glb`,
  `vs-fortress-battlement.glb`, `vs-fortress-banner.glb`
- `forgotten-forest-tree-textured.glb`, `big-tree-415-textured.glb`
- `ruins2-textured.glb`, `ruins3-textured.glb`,
  `marvel-ruin-6-textured.glb`, `marro-hive-6-textured.glb`
- `road-wall-textured.glb`

## Snow evergreens from VirtualScape 1.2.1

`snow-evergreens.glb` contains the two separate meshes from
`Terrain/models/snow_tree_10` and `snow_tree_12`, used with superfrog's
permission for Hexoscape. The meshes are simplified and Meshopt-compressed,
with smooth normals and a shared 512 × 512 JPEG converted from the identical
BMPs. Both fit the existing evergreen height scales and sit on Hexoscape's
base. Credit VirtualScape and superfrog. Ask before reusing elsewhere.

## Land textures: VirtualScape, superfrog and John

`public/textures/caps-*.png` and `public/textures/sides-*.png`: diffuse
textures from VirtualScape (terms above), some upgraded by superfrog
(Superfrog Tiles; HeroScape community member); the normal, ORM and PBR maps were made by John with Materialize
(Bounding Box Software), GIMP and ImageMagick. superfrog gave permission to
use his textures in Hexoscape (2026-12-06). Not CC0; ask superfrog before
reusing his textures elsewhere.

## Jungle models: superfrog and LeafIt

By superfrog (HeroScape community member). LeafIt (HeroScape community member)
made the large jungle leaf that superfrog added to his underbrush. The models are made to resemble Renegade's
jungle pieces; HeroScape and its designs belong to their owners (see the
trademark note at the top). VirtualScape and Project Hexagon already use them,
and superfrog shared them for Hexoscape.

**Used in Hexoscape with superfrog's permission. No license, so there is no
license file. Not CC0. Anyone else who wants to use these models, including
Hexoscape's optimized versions, must ask superfrog, and LeafIt for his leaf.**

Hexoscape merged each jungle set into one file, scaled it to the hex, and
deduplicated and compressed it (meshopt) with
`scripts/optimize-superfrog-jungle.mjs`. The originals are not in this
repository.

- `superfrog-laur-jungle_v3.glb`: Laur Palm 13, 14 and 15, Laur Underbrush, and
  Swamp Underbrush (superfrog's `aoa_palm_13`, `aoa_palm_14`, `aoa_palm_15`,
  `aoa_bush_assembly` and `Aoa_swamp_bush`).
- `superfrog-ticalla-jungle.glb`: Ticalla Palm 14, 15 and 16, and Ticalla
  Underbrush (superfrog's `jungle_palm_14`, `jungle_palm_15`,
  `jungle_palm_16` and `jungle_bush`).

## Void and Pylons: provided by LeafIt for Hexoscape

A community custom terrain set. LeafIt provided the model files and asked for
them to be added to Hexoscape (full credit wording to come from LeafIt). Not CC0; ask LeafIt
before reusing them elsewhere.

- `pylon2.glb`, `pylon3.glb`, `deflector-shield.glb`: decimated and
  adjusted.
- `textures/void-mat.webp` and `assets-src/void-and-pylons/printable-void-terrain-mats.pdf`
- `assets-src/void-and-pylons/map-pylon-2-way.svg`, `map-pylon-3-way.svg`

## Piece pictures: same terms as the models

`public/piece-icons/*.webp`, and the pictures of them in
`docs/examples/icon-studio/`, are rendered from the 3D models and land textures by
`npm run icons:build` ([docs/icon-studio.md](docs/icon-studio.md)). They are
derived from the models, so each picture keeps its model's terms. **They are
not CC0, except where the table says so.** File names are piece IDs (`src/types.ts`).

| Pictures | Model's entry in this file |
| --- | --- |
| `m7`, `m10`, `m13`, `fw`, `cn`, `sb`, `sl`, `rl` | Renegade Game Studios: all rights reserved, used with permission |
| `lwp`, `lwp2`, `lwt`, `lwl`, `lwl2`, `lwa` | SkyWhaIe: CC BY-NC-SA |
| `str10`, `str12` | Snow evergreens from VirtualScape 1.2.1 and superfrog, ask before reuse |
| `o1`, `o3`, `ol1`, `ol3`, `ot1`, `ot3`, `og1`, `og3`, `og4`, `og6` | aschlauch, Glaciers: CC BY, credit aschlauch |
| `tr10`, `tr11`, `tr12`, `tr15`, `h`, `rs2`, `rs3`, `rm`, `rmb`, `rmn`, `rmnb`, `rw`, `cbe`, `cbs`, `cbc`, `cwe`, `cws`, `cwc`, `ca`, `cab`, `bt`, `fb`, `ld` | VirtualScape: free to share, no commercial use |
| `lp13`, `lp14`, `lp15`, `tp14`, `tp15`, `tp16`, `lb10`, `sb10`, `tb9` | Jungle models: superfrog and LeafIt, ask before reuse |
| `vc1`, `vc2`, `vc3`, `vc4`, `vc5` | Void and Pylons: LeafIt, ask before reuse |
| `lws`, `lws2`, `lwr`, `lwr2`, `lwr3` | Hexoscape's own work: CC0 |
| Land tiles (`g1`, `w3` and the like) | [Land textures](#land-textures-virtualscape-superfrog-and-john): VirtualScape, superfrog and John, not CC0 |

The mini models in `public/piece-minis/*.bin`, which turn on the Build dock's
Active Piece, are simplified copies of the same models, made by
`npm run minis:build`. **Each keeps its model's terms**, as in the table above
(file names are the same piece IDs), and so do the pictures of them in
`docs/examples/piece-minis/`.

## Official scenario maps

`public/json-maps/` files named `AoA_*`, `BWBB_*` and `Web_*` record official
HeroScape scenario map layouts by Renegade Game Studios (and earlier
Hasbro/Wizards of the Coast). Not CC0. Included as official scenarios; credit
the publisher.

## Glyph sticker art: Hasbro and Renegade Game Studios

`public/glyphs/*.webp`: the art from the stickers on the physical glyphs.
© Hasbro and Renegade Game Studios, who made the original images; each
sticker carries its own © line. All rights reserved by them. Not CC0.

Hexoscape copied the images from
[heroscapehelper.com](https://heroscapehelper.com/glyphs), which also uses
them, then trimmed each one, resized it to 256 × 222 and saved it as WebP
with ImageMagick. heroscapehelper.com does not own the art. John is asking
Renegade Game Studios to confirm that Hexoscape may use these images
(December 2026). No license, so there is no license file. Don't reuse them
in other projects.

## Glyph data: heroscapehelper.com and heroscape.org

The glyph names, letters and rules text in `src/data/glyphs.ts` were checked
against, and the glyphs added in December 2026 were taken from,
heroscapehelper.com and [heroscape.org](https://heroscape.org/maps/glyphs/).
Both sites gave John permission to reuse their data entry. The rules text is
the glyphs' printed text (© Hasbro and Renegade Game Studios). Credit both
sites.

## Unit data

The unit data snapshot (`scripts/sync-units.mjs`) comes from
[heroscape.org](https://heroscape.org)'s API. Credit heroscape.org.

## Fonts

- `public/fonts/Inter*`: [Inter](https://github.com/rsms/inter), © The Inter
  Project Authors, SIL Open Font License 1.1 (`public/fonts/Inter-OFL.txt`).
- `public/fonts/SofiaSansCondensed-Black.ttf`: [Sofia Sans Condensed](https://github.com/lettersoup/Sofia-Sans/blob/master/fonts/ttf/Condensed/SofiaSansCondensed-Black.ttf),
  © The Sofia Sans Project Authors (Lettersoup, Botio Nikoltchev and Ani
  Petrova), SIL Open Font License 1.1 (`public/fonts/SofiaSans-OFL.txt`).
- The optional SVG setting names Proxima Nova for Renegade's designers;
  Hexoscape doesn't ship it.

## Hexoscape's own work: CC0

Made by John (Dissolutio) for Hexoscape, dedicated to the public domain under
[CC0 1.0](./LICENSE):

- Land tile bodies: `subterrain_1.glb` … `subterrain_24.glb` (11 files)
- `laurwall-short-from-hs-models-blendfile.glb`,
  `laurwall-ruin-from-hs-models-blendfile.glb`
- `adjustable-castle-walls.glb`, `castle-arch-handmade.glb` (old castle
  models, kept as click targets)
- `glyph-with-logo.glb`. The model is CC0; the HeroScape logo on it is
  Hasbro's trademark.
- The source code, tests, generated data and other example maps in
  `public/json-maps/`.

## Adding an asset

Add every new model, texture, font or map from someone else here, with its
source, author, license or permission, and credit line, in the same change
that adds the file.
