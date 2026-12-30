# Piece pictures and the icon studio

The Build dock shows a picture of the 3D model for trees and plants, rocks,
Laur wall, ruins, fortress, and ship and void, made from the app's own models
with a look you tune in the studio. Land tiles are shown from above, with one
fixed look (below). Map marks keep their flat 2D shapes.

![Every picture on both dock backgrounds](examples/icon-studio/all-icons.png)

## Tune the look

1. Run `npm run dev` and open <http://localhost:5173/icon-studio> on the same
   computer. The page exists in development only.
2. Click an icon in the grid, or step through them with the left and right
   arrow keys.
3. Choose what to change: all pieces, one family, or one piece. The line above
   the sliders says which. A piece follows its family, and a family follows
   the global look, for every value it doesn't set itself.
4. Move the sliders. The icon at 28, 40 and 64 px beside the big picture is
   what players see. Each slider has its own reset.
5. **Save**, then build the pictures (below) and commit both.

A dot in the grid marks an icon that differs from the global look. **Copy to
family** gives the whole family this piece's look. **Reset to global** gives
the piece or family the global look again.

**Same scale in family** shows real height differences: at 1, every piece in
the family is drawn at one scale and stands on the same line; at 0, each piece
fills its own icon.

Save writes `src/data/pieceIconSettings.json`, and nothing else. The endpoint
is part of the dev server, checks every value, and refuses requests from other
computers (`npm run dev` is also visible on the local network).

## Build the pictures

```sh
npm run icons:build                       # all
npm run icons:build -- --piece tr10       # one piece, by its ID in src/types.ts
npm run icons:build -- --family Fortress  # one family
npm run icons:build:land                 # every land tile
```

This opens the studio page in Playwright's browser, so the files match the
preview. It writes 192 px transparent WebP files (64 px at pixel ratio 3) to
`public/piece-icons/`, and the list `src/data/pieceIconManifest.json`. The
same settings give the same files on the same computer; another computer may
differ by a few bytes. A picture over 8 KB is saved again at a lower quality.

## Land tiles

Land icons follow the graphics tier, like the Active Piece:

- **Medium and High:** a picture of the textured tile from above, built with
  the others. Its look is `LAND_LOOK` in `src/icon-studio/iconSettings.ts`;
  land is not in the studio's grid.
- **Low:** drawn in code with the Low map's cap and side colors
  (`src/controls/LandTileIcon.tsx`). It also stands in while a picture loads.
- **Generic** terrain uses the Low icon on every tier, also as the Active
  Piece: there is no real piece, and players choose its colors.

Build the land pictures again after changing a terrain texture.

## A new piece

A new land tile, or a piece in one of the six families, is picked up from the Build picker.
For the families, open the studio to check its look. Then run
`npm run icons:build -- --piece <id>`. Until then the app shows the family's
symbol or the Low land icon, and `src/__tests__/piece-icon-manifest.test.ts` fails. Build the
pictures again after changing a model or its materials.

## Active Piece models

The Active Piece on the Build dock shows its regular icon on Low. On Medium
and High it shows the same textured 3D model as the map, turning slowly. The
preview stays blank until the model has loaded and its camera framing is
finished; pieces without a model keep their icon.

## Legacy mini model files

The mini model pipeline remains for its generated files and format tests, but
the app no longer loads these files for the Active Piece.

```sh
npm run minis:build                   # all pictured pieces
npm run minis:build -- --piece tr10   # one piece
```

The command loads the studio page, reads each model's triangles and texture
colors, and writes `public/piece-minis/<id>.bin` (the format is described in
`src/data/pieceMini.ts`; at most 400 faces and 6 KB). The same models give the
same files on the same computer. It takes about four minutes for all of them.
The look saved in the studio does not apply to minis. Build a piece's mini
again after changing its model or materials, and look at it turning: a very
thin or very tangled model may come out poorly (`src/icon-studio/miniBake.ts`).
The icon studio and Active Piece share the map's piece renderers through
`src/world/PiecePreviewModel.tsx`.

Land tiles have no files. Above Low, `src/world/LandPreviewModel.tsx` draws the
map's textured hexes with Medium's look: no lights or shadows. The unused
`src/data/landMini.ts` builds land minis from hexes and terrain colors. Glyphs,
start zones and objective markers keep their flat pictures.

## Where the code is

- `src/icon-studio/`: the page, the settings rules, and the rendering.
- `scripts/icon-studio/`: the save endpoint and the build command. The plugin
  also stops a production build that contains the studio.
- `src/controls/ActivePieceModel.tsx`: the tier-aware Active Piece preview.
- `src/world/PiecePreviewModel.tsx`: the map model used by the preview and
  icon studio.
- `src/data/pieceMinis.ts`: the legacy mini file loader.
- `scripts/icon-studio/minis.mjs` and `src/icon-studio/mini*.ts`: the mini
  build.
- `src/data/pieceIcons.ts`: which families have pictures, and each piece's
  file. `src/controls/PiecePickerIcon.tsx` shows it, with the symbol as
  fallback.

The pictures keep the terms of the models they show. See
[ASSETS.md](../ASSETS.md#piece-pictures-same-terms-as-the-models).

## Category pictures

The studio grid includes a separate category scene for Trees & plants, Outcrops,
Laur Wall, Structures, Fortress, Ship, and Ship & Void. Select a category scene
and choose its **Piece** setting to tune its picture independently of the
individual pieces. Ship is used when VC content is off, and Ship & Void when
it is on. The scene maps are in `src/icon-studio/category-maps/`.

Save the settings and run `npm run icons:build` to generate the category
pictures along with the piece pictures. To build one scene, use for example
`npm run icons:build -- --piece category-outcrops`. The dock uses the existing
family picture until the new category picture has been built.
