import { type HexoscapeGlyph, PiecePrefixes, Pieces } from '../types'
import {
  c3vGlyphs,
  c3vPlaytestGlyphs,
  customGlyphs,
  marvelGlyphs,
  powerGlyphs,
  treasureGlyphs,
} from './glyphs'
import { OBJECTIVE_MARKER_PEN_MODE } from './objectiveMarkerConstants'
import { piecesSoFar } from './pieces'

type Group = { family: string; heading?: string; ids: string[] }

export const landNames: Record<string, string> = {
  [PiecePrefixes.grass]: 'Grass',
  [PiecePrefixes.rock]: 'Rock',
  [PiecePrefixes.sand]: 'Sand',
  [PiecePrefixes.road]: 'Road',
  [PiecePrefixes.wallWalk]: 'Wall Walk',
  [PiecePrefixes.lavaField]: 'Lava Field',
  [PiecePrefixes.snow]: 'Snow',
  [PiecePrefixes.concrete]: 'Concrete',
  [PiecePrefixes.asphalt]: 'Asphalt',
  [PiecePrefixes.swamp]: 'Swamp',
  [PiecePrefixes.dungeon]: 'Dungeon',
  [PiecePrefixes.toxic]: 'Toxic',
  [PiecePrefixes.ancientTerrain]: 'Ancient Terrain',
  [PiecePrefixes.wood]: 'Wood',
  [PiecePrefixes.generic]: 'Generic',
  [PiecePrefixes.water]: 'Water',
  [PiecePrefixes.wellspringWater]: 'Wellspring Water',
  [PiecePrefixes.toxicWater]: 'Toxic Water',
  [PiecePrefixes.ice]: 'Ice',
  [PiecePrefixes.lava]: 'Molten Lava',
  [PiecePrefixes.swampWater]: 'Swamp Water',
  [PiecePrefixes.shadow]: 'Shadow',
  [PiecePrefixes.genericFluid]: 'Generic Fluid',
}

const basePickerGroups: Group[] = [
  {
    family: 'Full-height terrain',
    ids: [
      Pieces.grass1,
      Pieces.grass2,
      Pieces.grass3,
      Pieces.grass7,
      Pieces.grass24,
      Pieces.rock1,
      Pieces.rock2,
      Pieces.rock3,
      Pieces.rock7,
      Pieces.rock24,
      Pieces.sand1,
      Pieces.sand2,
      Pieces.sand3,
      Pieces.sand7,
      Pieces.sand24,
      Pieces.road1,
      Pieces.road2,
      Pieces.road5,
      Pieces.wallWalk1,
      Pieces.wallWalk7,
      Pieces.wallWalk9,
      Pieces.lavaField1,
      Pieces.lavaField2,
      Pieces.lavaField3,
      Pieces.lavaField7,
      Pieces.lavaField24,
      Pieces.snow1,
      Pieces.snow2,
      Pieces.snow3,
      Pieces.snow7,
      Pieces.snow24,
      Pieces.concrete1,
      Pieces.concrete2,
      Pieces.concrete3,
      Pieces.concrete6,
      Pieces.concrete7,
      Pieces.concrete24,
      Pieces.asphalt1,
      Pieces.asphalt2,
      Pieces.asphalt3,
      Pieces.asphalt7,
      Pieces.asphalt24,
      Pieces.swamp1,
      Pieces.swamp2,
      Pieces.swamp3,
      Pieces.swamp7,
      Pieces.swamp24,
      Pieces.dungeon1,
      Pieces.dungeon2,
      Pieces.dungeon3,
      Pieces.dungeon7,
      Pieces.dungeon24,
      Pieces.toxic1,
      Pieces.toxic3,
      Pieces.ancientTerrain1,
      Pieces.ancientTerrain2,
      Pieces.ancientTerrain3,
      Pieces.ancientTerrain7,
      Pieces.ancientTerrain24,
      Pieces.wood2,
      Pieces.generic1,
      Pieces.generic2,
      Pieces.generic3,
      Pieces.generic7,
      Pieces.generic24,
    ],
  },
  {
    family: 'Half-height terrain',
    ids: [
      Pieces.water1,
      Pieces.water3,
      Pieces.wellspringWater1,
      Pieces.toxicWater1,
      Pieces.ice1,
      Pieces.ice3,
      Pieces.ice4,
      Pieces.ice6,
      Pieces.lava1,
      Pieces.lava3,
      Pieces.swampWater1,
      Pieces.swampWater3,
      Pieces.swampWater6,
      Pieces.shadow1,
      Pieces.shadow3,
      Pieces.genericFluid1,
      Pieces.genericFluid2,
      Pieces.genericFluid3,
      Pieces.genericFluid7,
      Pieces.genericFluid24,
    ],
  },
  {
    family: 'Trees and plants',
    ids: [
      Pieces.tree10,
      Pieces.tree11,
      Pieces.tree12,
      Pieces.tree415,
      Pieces.snowTree10,
      Pieces.snowTree12,
      Pieces.laurPalm13,
      Pieces.laurPalm14,
      Pieces.laurPalm15,
      Pieces.palm14,
      Pieces.palm15,
      Pieces.palm16,
      Pieces.swampBrush10,
      Pieces.laurBrush10,
      Pieces.brush9,
      Pieces.shroudshroom7,
      Pieces.shroudshroom10,
      Pieces.shroudshroom13,
    ],
  },
  {
    family: 'Rocks',
    ids: [
      Pieces.outcrop1,
      Pieces.outcrop3,
      Pieces.lavaRockOutcrop1,
      Pieces.lavaRockOutcrop3,
      Pieces.toxicOutcrop1,
      Pieces.toxicOutcrop3,
      Pieces.glacier1,
      Pieces.glacier3,
      Pieces.glacier4,
      Pieces.glacier6,
      Pieces.hive,
    ],
  },
  {
    family: 'Laur Wall',
    ids: [
      Pieces.laurWallSquarePillar,
      Pieces.laurWallPillarStackable,
      Pieces.laurWallTrianglePillar,
      Pieces.laurWallShort,
      Pieces.laurWallShortStackable,
      Pieces.laurWallLong,
      Pieces.laurWallLongStackable,
      Pieces.laurWallArch,
      Pieces.laurWallRuin1,
      Pieces.laurWallRuin2,
      Pieces.laurWallRuin3,
    ],
  },
  {
    family: 'Ruins',
    ids: [
      Pieces.ruins2,
      Pieces.ruins3,
      Pieces.fortifiedWall,
      Pieces.marvel,
      Pieces.marvelBroken,
      Pieces.marvelNoUpper,
      Pieces.marvelNoUpperBroken,
    ],
  },
  {
    family: 'Fortress',
    ids: [
      Pieces.castleBaseEnd,
      Pieces.castleBaseStraight,
      Pieces.castleBaseCorner,
      Pieces.castleArch,
      Pieces.castleArchNoDoor,
      Pieces.castleWallEnd,
      Pieces.castleWallStraight,
      Pieces.castleWallCorner,
      Pieces.battlement,
      Pieces.fortressBanner,
      Pieces.ladder,
      Pieces.roadWall,
    ],
  },
  {
    family: 'Ship and gear',
    ids: [
      Pieces.shipWall,
      Pieces.shipBow,
      Pieces.cannon,
      Pieces.ropeLadder,
      Pieces.voidMat,
      Pieces.voidMarker,
      Pieces.twoWayPylon,
      Pieces.threeWayPylon,
      Pieces.deflectorShield,
    ],
  },
  {
    family: 'Map marks',
    heading: 'Start zones',
    ids: [
      Pieces.startZone1,
      Pieces.startZone2,
      Pieces.startZone3,
      Pieces.startZone4,
      Pieces.startZone5,
      Pieces.startZone6,
      Pieces.startZone7,
      Pieces.startZone8,
    ],
  },
  {
    family: 'Map marks',
    heading: 'Power glyphs',
    ids: [Pieces.glyphPower],
  },
  {
    family: 'Map marks',
    heading: 'Treasure glyphs',
    ids: [Pieces.glyphTreasure],
  },
  {
    family: 'Map marks',
    heading: 'Objective markers',
    ids: [OBJECTIVE_MARKER_PEN_MODE],
  },
]

function terrainGroups(group: Group): Group[] {
  const byPrefix = new Map<string, string[]>()
  for (const id of group.ids) {
    const prefix = piecesSoFar[id]?.landPrefix ?? id
    const ids = byPrefix.get(prefix) ?? []
    ids.push(id)
    byPrefix.set(prefix, ids)
  }
  return [...byPrefix]
    .sort(([a], [b]) => {
      const aGeneric =
        a === PiecePrefixes.generic || a === PiecePrefixes.genericFluid
      const bGeneric =
        b === PiecePrefixes.generic || b === PiecePrefixes.genericFluid
      return Number(aGeneric) - Number(bGeneric)
    })
    .map(([prefix, ids]) => ({
      family: group.family,
      heading: landNames[prefix] ?? prefix,
      ids,
    }))
}

export const buildPickerGroups = basePickerGroups.flatMap((group) =>
  group.family === 'Full-height terrain' ||
  group.family === 'Half-height terrain'
    ? terrainGroups(group)
    : [group],
)

const glyphGroups = [
  ['Power glyphs', powerGlyphs],
  ['Marvel glyphs', marvelGlyphs],
  ['Treasure glyphs', treasureGlyphs],
  ['C3V glyphs', c3vGlyphs],
  ['C3V playtest glyphs', c3vPlaytestGlyphs],
  ['Custom glyphs', customGlyphs],
] as const

export const pickerGlyphs = new Map<string, HexoscapeGlyph>(
  glyphGroups.flatMap(([, glyphs]) =>
    glyphs.map(
      (glyph) => [`${PiecePrefixes.glyph}${glyph.id}`, glyph] as const,
    ),
  ),
)

for (const [heading, glyphs] of glyphGroups) {
  const ids = [
    ...new Set(glyphs.map((glyph) => `${PiecePrefixes.glyph}${glyph.id}`)),
  ]
  const existing = buildPickerGroups.find(
    (group) => group.family === 'Map marks' && group.heading === heading,
  )
  if (existing) existing.ids = [...new Set([...existing.ids, ...ids])]
  else buildPickerGroups.push({ family: 'Map marks', heading, ids })
}

export const pickerFamilyNames = [
  ...new Set(buildPickerGroups.map(({ family }) => family)),
]
export const pickerFamilyFor = new Map(
  buildPickerGroups.flatMap(({ family, ids }) =>
    ids.flatMap((id) => {
      const prefix = piecesSoFar[id]?.landPrefix
      return prefix
        ? ([
            [id, family],
            [prefix, family],
          ] as const)
        : ([[id, family]] as const)
    }),
  ),
)
export function penModeLabel(mode: string) {
  const glyph = pickerGlyphs.get(mode)
  if (glyph) return `Glyph of ${glyph.name}`
  if (mode === OBJECTIVE_MARKER_PEN_MODE) return 'Objective Marker'
  return landNames[mode] ?? piecesSoFar[mode]?.title ?? mode
}
