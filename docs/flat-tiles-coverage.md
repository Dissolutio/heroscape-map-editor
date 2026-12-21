# Flat-tile SVG coverage

Generated from `piecesSoFar` (226 catalogue entries).

| Status | Count |
| --- | ---: |
| Full | 15 |
| Partial | 207 |
| None | 4 |

“Full” means the converter reproduces the simple grass, rock, or sand
footprint fill and border only. It does not claim whole-SVG or export parity.
Partial entries have a footprint recipe but omit the feature(s) listed below;
none entries have no supported flat footprint recipe and must use the later
3D-model fallback.
Stroked SVG paths are intentionally omitted pending SVG cleanup; no
stroke-to-ribbon geometry is generated because the current converter
has no other caller that needs it.

The catalogue, SVG dispatch branches, origin-hex policy, `undrawnExportPieces`,
auxiliary paths, and per-level filtering are separate sources. SVG fall-through
branches have not been exhaustively characterized. The empty
`undrawnExportPieces` set is not evidence of full coverage.

| Piece ID | Catalogue name | Status | Missing / caveat |
| --- | --- | --- | --- |
| `a1` | 1-hex Asphalt | partial | Terrain decorations, optional labels, and level-specific filtering |
| `a2` | 2-hex Asphalt | partial | Terrain decorations, optional labels, and level-specific filtering |
| `a24` | 24-hex Asphalt | partial | Terrain decorations, optional labels, and level-specific filtering |
| `a3` | 3-hex Asphalt | partial | Terrain decorations, optional labels, and level-specific filtering |
| `a7` | 7-hex Asphalt | partial | Terrain decorations, optional labels, and level-specific filtering |
| `at1` | 1-hex Ancient Terrain | partial | Terrain decorations, optional labels, and level-specific filtering |
| `at2` | 2-hex Ancient Terrain | partial | Terrain decorations, optional labels, and level-specific filtering |
| `at24` | 24-hex Ancient Terrain | partial | Terrain decorations, optional labels, and level-specific filtering |
| `at3` | 3-hex Ancient Terrain | partial | Terrain decorations, optional labels, and level-specific filtering |
| `at7` | 7-hex Ancient Terrain | partial | Terrain decorations, optional labels, and level-specific filtering |
| `bt` | Battlement | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `c1` | 1-hex Concrete | partial | Terrain decorations, optional labels, and level-specific filtering |
| `c2` | 2-hex Concrete | partial | Terrain decorations, optional labels, and level-specific filtering |
| `c24` | 24-hex Concrete | partial | Terrain decorations, optional labels, and level-specific filtering |
| `c3` | 3-hex Concrete | partial | Terrain decorations, optional labels, and level-specific filtering |
| `c6` | 6-hex Concrete | partial | Terrain decorations, optional labels, and level-specific filtering |
| `c7` | 7-hex Concrete | partial | Terrain decorations, optional labels, and level-specific filtering |
| `ca` | Fortress Doorway | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `cab` | Fortress Doorway (No door) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `cbc` | Fortress Wall Base (Corner) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `cbe` | Fortress Wall Base (End) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `cbs` | Fortress Wall Base (Straight) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `cg1` | 1-hex Wall Walk | partial | Terrain decorations, optional labels, and level-specific filtering |
| `cg7` | 7-hex Wall Walk | partial | Terrain decorations, optional labels, and level-specific filtering |
| `cg9` | 9-hex Wall Walk | partial | Terrain decorations, optional labels, and level-specific filtering |
| `cn` | Cannon | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `cwc` | Fortress Wall (Corner) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `cwe` | Fortress Wall (End) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `cws` | Fortress Wall (Straight) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `d1` | 1-hex Dungeon | partial | Terrain decorations, optional labels, and level-specific filtering |
| `d2` | 2-hex Dungeon | partial | Terrain decorations, optional labels, and level-specific filtering |
| `d24` | 24-hex Dungeon | partial | Terrain decorations, optional labels, and level-specific filtering |
| `d3` | 3-hex Dungeon | partial | Terrain decorations, optional labels, and level-specific filtering |
| `d7` | 7-hex Dungeon | partial | Terrain decorations, optional labels, and level-specific filtering |
| `fw` | Fortified Wall | none | No flat footprint geometry for this catalogue size |
| `g1` | 1-hex Grass | full | — |
| `g2` | 2-hex Grass | full | — |
| `g24` | 24-hex Grass | full | — |
| `g3` | 3-hex Grass | full | — |
| `g7` | 7-hex Grass | full | — |
| `gf1` | Generic 1-hex (fluid) | partial | Terrain decorations, optional labels, and level-specific filtering |
| `gf2` | Generic 2-hex (fluid) | partial | Terrain decorations, optional labels, and level-specific filtering |
| `gf24` | Generic 24-hex (fluid) | partial | Terrain decorations, optional labels, and level-specific filtering |
| `gf3` | Generic 3-hex (fluid) | partial | Terrain decorations, optional labels, and level-specific filtering |
| `gf7` | Generic 7-hex (fluid) | partial | Terrain decorations, optional labels, and level-specific filtering |
| `gn1` | Generic 1-hex | partial | Terrain decorations, optional labels, and level-specific filtering |
| `gn2` | Generic 2-hex | partial | Terrain decorations, optional labels, and level-specific filtering |
| `gn24` | Generic 24-hex | partial | Terrain decorations, optional labels, and level-specific filtering |
| `gn3` | Generic 3-hex | partial | Terrain decorations, optional labels, and level-specific filtering |
| `gn7` | Generic 7-hex | partial | Terrain decorations, optional labels, and level-specific filtering |
| `h` | Marro Hive | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; Hive labels and non-path decorative marks; strokes pending SVG cleanup |
| `i1` | 1-hex Ice | partial | Terrain decorations, optional labels, and level-specific filtering |
| `i3` | 3-hex Ice | partial | Terrain decorations, optional labels, and level-specific filtering |
| `i4` | 4-hex Ice | partial | Terrain decorations, optional labels, and level-specific filtering |
| `i6` | 6-hex Ice | partial | Terrain decorations, optional labels, and level-specific filtering |
| `l1` | 1-hex Molten Lava | partial | Terrain decorations, optional labels, and level-specific filtering |
| `l3` | 3-hex Molten Lava | partial | Terrain decorations, optional labels, and level-specific filtering |
| `lb10` | Laur Underbrush  | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `ld` | Ladder | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `lf1` | 1-hex Lava Field | partial | Terrain decorations, optional labels, and level-specific filtering |
| `lf2` | 2-hex Lava Field | partial | Terrain decorations, optional labels, and level-specific filtering |
| `lf24` | 24-hex Lava Field | partial | Terrain decorations, optional labels, and level-specific filtering |
| `lf3` | 3-hex Lava Field | partial | Terrain decorations, optional labels, and level-specific filtering |
| `lf7` | 7-hex Lava Field | partial | Terrain decorations, optional labels, and level-specific filtering |
| `lp13` | Laur Jungle Tree (13) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lp14` | Laur Jungle Tree (14) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lp15` | Laur Jungle Tree (15) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lwa` | Laur Wall Arch | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lwl` | Laur Wall (Long) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lwl2` | Laur Wall (Long) (Stackable) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lwp` | Laur Pillar | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lwp2` | Laur Pillar (Stackable) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lwr` | Laur Wall Ruin | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lwr2` | Laur Wall Ruin (style 2) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lwr3` | Laur Wall Ruin (style 3) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lws` | Laur Wall (Short) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lws2` | Laur Wall (Short) (Stackable) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `lwt` | Laur Triangle Pillar | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `m10` | Shroudshroom (10) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `m13` | Shroudshroom (13) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `m7` | Shroudshroom (7) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `o1` | Rock Outcrop (1) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `o3` | Rock Outcrop (3) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `og1` | Glacier (1) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `og3` | Glacier (3) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `og4` | Glacier (4) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `og6` | Glacier (6) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `ol1` | Lava Rock Outcrop (1) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `ol3` | Lava Rock Outcrop (3) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `ot1` | Toxic Rock Outcrop (1) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `ot3` | Toxic Rock Outcrop (3) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `r1` | 1-hex Rock | full | — |
| `r2` | 2-hex Rock | full | — |
| `r24` | 24-hex Rock | full | — |
| `r3` | 3-hex Rock | full | — |
| `r7` | 7-hex Rock | full | — |
| `rd1` | 1-hex Road | partial | Terrain decorations, optional labels, and level-specific filtering |
| `rd2` | 2-hex Road | partial | Terrain decorations, optional labels, and level-specific filtering |
| `rd5` | 5-hex Road | partial | Terrain decorations, optional labels, and level-specific filtering |
| `rl` | Rope Ladder | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `rm` | Warehouse Ruin | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `rmb` | Warehouse Ruin - No Wall | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `rmn` | Warehouse Ruin - No Upper Floor | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `rmnb` | Warehouse Ruin- No Upper Floor / No Wall | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility; strokes pending SVG cleanup |
| `rs2` | Ruins (2) | none | No flat footprint geometry for this catalogue size; strokes pending SVG cleanup |
| `rs3` | Ruins (3) | none | No flat footprint geometry for this catalogue size; strokes pending SVG cleanup |
| `rw` | Stone Wall | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `s1` | 1-hex Sand | full | — |
| `s2` | 2-hex Sand | full | — |
| `s24` | 24-hex Sand | full | — |
| `s3` | 3-hex Sand | full | — |
| `s7` | 7-hex Sand | full | — |
| `sb` | Ship Bow | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `sb10` | Swamp Underbrush | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `sh1` | 1-hex Shadow | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sh3` | 3-hex Shadow | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sl` | Ship Wall | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `sn1` | 1-hex Snow | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sn2` | 2-hex Snow | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sn24` | 24-hex Snow | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sn3` | 3-hex Snow | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sn7` | 7-hex Snow | partial | Terrain decorations, optional labels, and level-specific filtering |
| `str10` | Snow Covered Evergreen Tree (10) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `str12` | Snow Covered Evergreen Tree (12) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `sw1` | 1-hex Swamp | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sw2` | 2-hex Swamp | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sw24` | 24-hex Swamp | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sw3` | 3-hex Swamp | partial | Terrain decorations, optional labels, and level-specific filtering |
| `sw7` | 7-hex Swamp | partial | Terrain decorations, optional labels, and level-specific filtering |
| `tb9` | Ticalla Underbrush | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `tp14` | Ticalla Jungle Palm (14) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `tp15` | Ticalla Jungle Palm (15) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `tp16` | Ticalla Jungle Palm (16) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `tr10` | Evergreen Tree (10) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `tr11` | Evergreen Tree (11) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `tr12` | Evergreen Tree (12) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `tr15` | Large Evergreen Tree (15) | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `vc1` | Void Mat | none | No flat footprint geometry for this catalogue size |
| `vc2` | Two-Way Pylon | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `vc3` | Three-Way Pylon | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `vc4` | Deflector Shield | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `vc5` | Void Marker | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `w1` | 1-hex Water | partial | Terrain decorations, optional labels, and level-specific filtering |
| `w3` | 3-hex Water | partial | Terrain decorations, optional labels, and level-specific filtering |
| `wd2` | 2-hex Wood | partial | Terrain decorations, optional labels, and level-specific filtering |
| `ws1` | 1-hex Swamp Water | partial | Terrain decorations, optional labels, and level-specific filtering |
| `ws3` | 3-hex Swamp Water | partial | Terrain decorations, optional labels, and level-specific filtering |
| `ws6` | 6-hex Swamp Water | partial | Terrain decorations, optional labels, and level-specific filtering |
| `ww1` | 1-hex WellspringWater | partial | Terrain decorations, optional labels, and level-specific filtering |
| `x1` | 1-hex Toxic | partial | Terrain decorations, optional labels, and level-specific filtering |
| `x3` | 3-hex Toxic | partial | Terrain decorations, optional labels, and level-specific filtering |
| `xw1` | 1-hex Toxic Water | partial | Terrain decorations, optional labels, and level-specific filtering |
| `y0` | Power Glyph | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y1` | Treasure Glyph | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y10` | Nilrend | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y11` | Xenithrax Vines | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y12` | Oreld | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y13` | Astrid | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y14` | Gerda | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y15` | Valda | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y16` | Ivor | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y17` | Dagmar | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y18` | Jalgard | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y19` | Lodin | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y2` | Haukeland | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y20` | Rannveig | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y21` | Crevcor | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y22` | Thorian | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y23` | Proftaka | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y24` | Ulaniva | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y25` | Wannok | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y26` | Yadulkia | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y27` | Zipline | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y28` | Object of Power | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y29` | Mysterious Item | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y3` | Quillivon | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y30` | Heroic Rune | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y31` | Talisman of Defense | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y32` | Brandar's Chest | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y33` | Holy Symbol of Pelor | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y34` | Brooch of Shielding | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y35` | Oceanstrider Amulet | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y36` | Giant Hunter Stone | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y37` | Nanotoxin Coating | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y38` | Nanite Shielding | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y39` | Jump Pack | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y4` | Felaron | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y40` | Potion of Healing | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y41` | Whetstone of Venom | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y42` | Ring of Protection | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y43` | Elixir of Speed | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y44` | Bracers of Teleportation | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y45` | Cloak of Invisibility | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y46` | Belt of Giant Strength | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y47` | Scarab of Invulnerability | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y48` | Bolt of the Witherwood | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y49` | Revenant's Tome | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y5` | Brandar | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y50` | Frosa | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y51` | Holdir | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y52` | Lorja Ivor | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y53` | Xipta | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y54` | Yngvild | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y55` | Zawit | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y56` | Gem of Lava Resistance | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y57` | Searing Amulet | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y58` | Lorja Valda | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y59` | Quathiel | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y6` | Erland | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y60` | Kasfa | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y61` | Manig Lodin | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y62` | Dualig Lodin | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y63` | Nifl | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y64` | Sola Astrid | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y65` | Sola Gerda | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y7` | Kelda | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y8` | Mitonsoul | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `y9` | Sturla | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `z1` | Start Zone: Player 1 | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `z2` | Start Zone: Player 2 | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `z3` | Start Zone: Player 3 | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `z4` | Start Zone: Player 4 | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `z5` | Start Zone: Player 5 | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `z6` | Start Zone: Player 6 | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `z7` | Start Zone: Player 7 | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
| `z8` | Start Zone: Player 8 | partial | Piece symbols/auxiliary SVG, fall-through branches, and export visibility |
