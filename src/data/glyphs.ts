// const vsGlyphLetterToName = {
//   '?': 'unknown',  // 14063
//   A: 'astrid', // 14065
//   G: 'gerda',  // 14071
//   I: 'ivor', // 14073
//   V: 'valda', // 14086
//   D: 'dragmar', // 14068
//   B: 'brandar', // 14066
//   K: 'kelda', // 14075
//   E: 'erland', // 14069
//   M: 'mitonsoul', // 14077
//   L: 'lodin', // 14076
//   S: 'sturla', // 14083
//   R: 'rannveig', // 14082
//   J: 'jalgard', // 14074
//   W: 'wannok', // 14087
//   P: 'proftaka', // 14080
//   O: 'oreld', // 14079
//   N: 'nilrend', // 14078
//   C: 'crevcor', // 14067
//   T: 'thorian', // 14084
//   U: 'ulaniva', // 14085
// }

import { HexTerrain, type HexoscapeGlyph, PiecePrefixes } from '../types'

export const powerGlyphs: HexoscapeGlyph[] = [
  // TEMPORARY GLYPHS
  {
    // Haukeland
    id: '2',
    name: 'Haukeland',
    shortName: 'Healing',
    glyphLetter: 'H',
    image: 'haukeland.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'temporary',
    shortDescription: 'Heal 3 wounds',
    description:
      'When one of your figures stops here, you may remove up to 3 Wound Markers from across any of your Army Cards.',
  },
  {
    id: '3',
    name: 'Quillivon',
    shortName: 'Sudden Movement',
    glyphLetter: 'Q',
    image: 'quillivon.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'temporary',
    shortDescription: 'Move 3 figures',
    description:
      'Choose up to 3 of your figures other than the one on this Glyph. You may move each of the chosen figures up to 5 spaces.',
  },
  {
    id: '4',
    name: 'Felaron',
    shortName: 'Removal',
    glyphLetter: 'F',
    image: 'felaron.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'temporary',
    shortDescription: 'Remove a glyph',
    description: 'Remove any other Glyph from the battlefield.',
  },
  // CLASSIC TEMPORARY
  {
    id: '5',
    name: 'Brandar',
    shortName: 'Objective',
    glyphLetter: 'B',
    image: 'brandar.webp',
    type: 'objective',
    terrain: HexTerrain.glyphPower,
    duration: 'objective',
    shortDescription: 'Objective',
    description: 'The rules of this Glyph vary, depending on the Scenario.',
  },
  {
    id: '6',
    name: 'Erland',
    shortName: 'Summoner',
    glyphLetter: 'E',
    image: 'erland.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'temporary',
    shortDescription: 'Summon a figure',
    description:
      "When one of your figures stops here, you may 'summon' any other figure (yours or your opponent's) by moving it to a space adjacent to the figure on the Glyph. The summoned figure does not receive a leaving engagement roll if it was engaged. Note: If there is no empty adjacent space, you can't use the Summon power.",
  },
  {
    id: '7',
    name: 'Kelda',
    shortName: 'Healer',
    glyphLetter: 'K',
    image: 'kelda.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'temporary',
    shortDescription: 'Heal all wounds',
    description:
      'Only figures with one or more Wound Markers may stop on this Glyph. When one of your figures stops here, remove all Wound Markers from its Army Card. This glyph cannot be placed symbol-side up in any scenario you may create.',
  },
  {
    id: '8',
    name: 'Mitonsoul',
    shortName: 'Curse',
    glyphLetter: 'M',
    image: 'mitonsoul.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'temporary',
    shortDescription: 'Every figure d20, 1=destroy',
    description: `For each figure on the battlefield (yours and your
opponents’), roll the 20-sided die. If you roll a 1,
the figure is destroyed. If you roll 2 through 20,
the figure is safe.`,
  },
  {
    id: '9',
    name: 'Sturla',
    shortName: 'Revive',
    glyphLetter: 'S',
    image: 'sturla.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'temporary',
    shortDescription:
      'Every destroyed figure d20, 19-20 = revive in a start zone',
    description:
      "One at a time, roll the 20-sided die for each figure destroyed in this battle (yours, your teammates' and your opponents'). If you roll a 19 or 20, place the figure in any starting zone of your choice. If you roll 1 through 18, the figure remains destroyed.",
  },
  {
    id: '10',
    name: 'Nilrend',
    shortName: 'Negation',
    glyphLetter: 'N',
    image: 'nilrend.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'temporary',
    shortDescription: 'Negation',
    description: `When one of your figures stops here, you may choose any opponent's Unique Army Card. Roll the 20-sided die. If you roll a 1 - 4, nothing happens. If you roll a 5 - 20, place the Gold Negation Marker on the chosen figure's Army Card. All of that figure's special powers are negated for the rest of the game.`,
  },
  {
    id: '11',
    name: 'Xenithrax Vines',
    shortName: 'Vines',
    glyphLetter: 'XV',
    image: 'xenithrax-vines.webp',
    shortDescription: 'Xenithrax Vines',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    description:
      'If a Huge figure moves onto this Glyph, this Glyph is immediately removed from the battlefield and that figure may continue its movement. Figures standing on this Glyph roll 1 fewer attack die and 2 fewer defense dice. When a figure on this Glyph moves off of the Glyph, roll one attack die. If you roll a skull, that figure takes one wound. Remove this Glyph from the battlefield after a figure moves off of it, or at the end of the round if a figure is standing on it.',
  },
  {
    id: '12',
    name: 'Oreld',
    shortName: 'Intercept Order',
    glyphLetter: 'O',
    image: 'oreld.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'temporary',
    shortDescription: 'Intercept Order',
    description:
      "When one of your figures stops here, roll the 20-sided die. If you roll a 1 - 9, nothing happens. If you roll a 10 - 20, you may remove one random unrevealed Order Marker from an opponent's Army Card.",
  },
  // PERMANENT GLYPHS
  {
    id: '13',
    name: 'Astrid',
    shortName: 'Attack +1',
    glyphLetter: 'A',
    image: 'astrid.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Attack +1',
    description:
      'Add one die to your attack roll when any figure in your army uses a Normal Attack.',
  },
  {
    id: '14',
    name: 'Gerda',
    shortName: 'Defense +1',
    glyphLetter: 'G',
    image: 'gerda.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Defense +1',
    description:
      'Add one die to your Defense Roll when any figure in your army is attacked.',
  },
  {
    id: '15',
    name: 'Valda',
    shortName: 'Move +2',
    glyphLetter: 'V',
    image: 'valda.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Move +2',
    description:
      'Add 2 to the Move Number for figures in your Army. (Do not use this power when moving off the Glyph).',
  },
  {
    id: '16',
    name: 'Ivor',
    shortName: 'Range +4',
    glyphLetter: 'I',
    image: 'ivor.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Range +4',
    description:
      'Add 4 to the Range limit of every Army Card in your army which already had a Range of 4 or more.',
  },
  {
    id: '17',
    name: 'Dagmar',
    shortName: 'Initiative +8',
    glyphLetter: 'D',
    image: 'dagmar.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Initiative +8',
    description: 'When you roll for initiative, add 8 to your die roll.',
  },
  {
    id: '18',
    name: 'Jalgard',
    shortName: 'Defense +2',
    glyphLetter: 'J',
    image: 'jalgard.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Defense +2',
    description:
      'Add two dice to your Defense Roll when any figure in your army is attacked.',
  },
  {
    id: '19',
    name: 'Lodin',
    shortName: 'Lucky 20-Sider',
    glyphLetter: 'L',
    image: 'lodin.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Lucky 20-Sider',
    description:
      'Whenever you roll the 20 sided die, you may add one to your die roll.',
  },
  {
    id: '20',
    name: 'Rannveig',
    shortName: 'Wind',
    glyphLetter: 'R',
    image: 'rannveig.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Wind',
    description:
      "When a figure is on this Glyph, no figure may use the 'Flying' power. This includes figures in your own army as well as figures on the other player's team.",
  },
  {
    id: '21',
    name: 'Crevcor',
    shortName: 'Common Attack +1',
    glyphLetter: 'C',
    image: 'crevcor.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Common Attack +1',
    description:
      'All Common Figures in your army may add one additional attack die when attacking normally.',
  },
  {
    id: '22',
    name: 'Thorian',
    shortName: 'Thorian',
    glyphLetter: 'T',
    image: 'thorian.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Range Immunity',
    description:
      "All opponents' figures must be adjacent to your figures to attack your figures with a normal attack.",
  },
  {
    id: '23',
    name: 'Proftaka',
    shortName: 'Pit Trap',
    glyphLetter: 'P',
    image: 'proftaka.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Trapped Figure',
    description:
      'Your figure is trapped. The trapped figure cannot move from this space. The figure can move off the Glyph of Proftaka only if a friendly figure occupies an adjacent space.',
  },
  {
    id: '24',
    name: 'Ulaniva',
    shortName: 'Unique Attack +1',
    glyphLetter: 'U',
    image: 'ulaniva.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Unique Attack +1',
    description:
      'All Unique Figures in your army may add one extra attack die when attacking normally.',
  },
  {
    id: '25',
    name: 'Wannok',
    shortName: 'Wound',
    glyphLetter: 'W',
    image: 'wannok.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Wound',
    description:
      'At the end of every round, roll the 20-sided die. If you roll a 1, the figure on the Glyph receives one wound. If you roll a 2 or higher, you may choose an opponent who must give one wound to any figure he or she controls on the battlefield.',
  },
  {
    id: '26',
    name: 'Yadulkia',
    shortName: 'Yadulkia',
    glyphLetter: 'Y',
    image: 'yadulkia.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Disengage',
    description: 'Your figures are never attacked when leaving an engagement.',
  },
  {
    id: '27',
    name: 'Zipline',
    shortName: 'Zipline',
    glyphLetter: 'ZIP',
    image: 'zipline.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Tactical Move',
    description:
      'Once per turn, when a Small or Medium figure ends its movement on a Zipline Glyph while moving normally, you may choose another Zipline Glyph within 6 spaces of that Zipline Glyph. Place that figure on a space within 1 of and on the same level as that Glyph. A figure that is engaged when it starts to zipline will take any leaving engagement attacks. Figures may move over a Zipline Glyph without stopping.',
  },
  // SECRETS OF THE CITADEL (2026)
  {
    id: '66',
    name: 'Andvari',
    shortName: 'D20 +2',
    glyphLetter: 'AN',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'D20 +2',
    description:
      'Whenever you roll the 20-sided die, you may add 2 to your roll.',
  },
  {
    id: '67',
    name: "Krampus' Basket",
    shortName: 'Basket',
    glyphLetter: 'KB',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Captured Figures',
    description:
      "After Krampus is destroyed, place the Krampus' Basket Glyph on the space he occupied if possible, or the closest empty space. When this Glyph is on the battlefield, at the start of each Player Turn, that player may place a figure from their Army that is on this card onto the battlefield, as close to this Glyph as possible. If there are no figures remaining on this card, immediately destroy this Glyph. This is the only way this Glyph can be destroyed.",
  },
  {
    id: '68',
    name: 'Nastra',
    shortName: 'Extra Attack Die',
    glyphLetter: 'NA',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Extra Attack Die',
    description:
      'Once per Player Turn, when a figure you control makes a normal attack, before rolling dice, you may choose to roll 1 additional die.',
  },
  {
    id: '69',
    name: 'Oberon',
    shortName: 'Life Bargain',
    glyphLetter: 'OB',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Life Bargain',
    description:
      'When another figure would receive 1 or more wounds from a normal attack, you may ignore 1 of those wounds. If you do, the figure on this Glyph takes 1 wound.',
  },
  {
    id: '70',
    name: 'Zigvald',
    shortName: 'Move +1',
    glyphLetter: 'ZIG',
    image: 'zigvald.webp',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Move +1',
    description:
      'All figures in your Army add 1 to their Move Value. (Do not use this power when moving off this Glyph.)',
  },
]

export const marvelGlyphs: HexoscapeGlyph[] = [
  {
    id: '28',
    name: 'Object of Power',
    shortName: 'Object of Power',
    glyphLetter: 'OP',
    image: 'object-of-power.webp',
    type: 'objective',
    terrain: HexTerrain.glyphTreasure,
    duration: 'objective',
    shortDescription: 'Objective',
    description: 'The rules for this Glyph vary, depending on the Scenario.',
  },
  {
    id: '29',
    name: 'Mysterious Item',
    shortName: 'Mysterious Item',
    glyphLetter: 'MI',
    image: 'mysterious-item.webp',
    type: 'objective',
    terrain: HexTerrain.glyphTreasure,
    duration: 'objective',
    shortDescription: 'Objective',
    description: 'The rules for this Glyph vary, depending on the Scenario.',
  },
]

export const treasureGlyphs: HexoscapeGlyph[] = [
  // Permanent Treasure Glyphs
  {
    id: '30',
    name: 'Heroic Rune',
    shortName: 'Attack +1',
    glyphLetter: 'HR',
    image: 'heroic-rune.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Attack +1',
    description:
      'This figure adds 1 additional attack die when making a normal attack.',
  },
  {
    id: '31',
    name: 'Talisman of Defense',
    shortName: 'Defense +1',
    glyphLetter: 'TD',
    image: 'talisman-of-defense.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Defense +1',
    description: 'This figure adds 1 additional defense die when defending.',
  },
  {
    id: '32',
    name: "Brandar's Chest",
    shortName: 'Artifact',
    glyphLetter: 'BC',
    image: 'brandars-chest.webp',
    type: 'objective',
    terrain: HexTerrain.glyphTreasure,
    duration: 'objective',
    shortDescription: 'Artifact',
    description:
      'The rules for this Treasure Glyph vary, depending on the Game Scenario.',
  },
  {
    id: '33',
    name: 'Holy Symbol of Pelor',
    shortName: 'Attack +2 vs. Undead',
    glyphLetter: 'HP',
    image: 'holy-symbol-of-pelor.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Attack +2 vs. Undead',
    description:
      'This figure adds 2 additional attack dice when attacking an Undead figure with a normal attack.',
  },
  {
    id: '34',
    name: 'Brooch of Shielding',
    shortName: 'Disengage',
    glyphLetter: 'BS',
    image: 'brooch-of-shielding.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Disengage',
    description: 'This figure is never attacked when leaving an engagement.',
  },
  {
    id: '35',
    name: 'Oceanstrider Amulet',
    shortName: 'Waterwalking',
    glyphLetter: 'OA',
    image: 'oceanstrider-amulet.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Waterwalking',
    description:
      'This figure does not have to stop its movement when entering water spaces.',
  },
  {
    id: '36',
    name: 'Giant Hunter Stone',
    shortName: '+1 vs Large/Huge',
    glyphLetter: 'GS',
    image: 'giant-hunter-stone.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: '+1 vs Large or Huge Figures',
    description:
      'This figure rolls an additional die when attacking or defending against large or huge figures.',
  },
  {
    id: '37',
    name: 'Nanotoxin Coating',
    shortName: 'Nanotoxin Coating',
    glyphLetter: 'NC',
    image: 'nanotoxin-coating.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Extra wound',
    description:
      'After you inflict 1 or more wounds with a normal attack against an adjacent figure, you may flip this Glyph symbol-side up to add 1 additional wound. At the end of the round, flip this Glyph power-side up. When this Glyph is picked up, flip it symbol-side up.',
  },
  {
    id: '38',
    name: 'Nanite Shielding',
    shortName: 'Nanite Shielding',
    glyphLetter: 'NS',
    image: 'nanite-shielding.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Shield 1',
    description:
      'Before rolling defense dice, you may flip this Glyph symbol-side up to add 1 automatic shield to your roll. At the end of the round, flip this Glyph power-side up. Only Small or Medium figures can use this ability. When this Glyph is picked up, flip it symbol-side up.',
  },
  {
    id: '39',
    name: 'Jump Pack',
    shortName: 'Jump Pack',
    glyphLetter: 'JP',
    image: 'jump-pack.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Temporary flying',
    description:
      'Before you start to move, you may flip this Glyph symbol-side up to gain the Flying Special Power for the rest of the movement. At the end of the round, flip this Glyph power-side up. Only Small or Medium figures can use this ability. When this Glyph is picked up, flip it symbol-side up.',
  },
  // Temporary Treasure Glyphs
  {
    id: '40',
    name: 'Potion of Healing',
    shortName: 'Heal 3 Wounds',
    glyphLetter: 'PH',
    image: 'potion-of-healing.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Heal 3 Wounds',
    description:
      'This figure may drink this potion after revealing an Order Marker on its Army Card. Remove up to 3 Wound Markers from that figure’s Army Card.',
  },
  {
    id: '41',
    name: 'Whetstone of Venom',
    shortName: 'Poison',
    glyphLetter: 'WV',
    image: 'whetstone-of-venom.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Poison',
    description:
      "This figure may use this whetstone before rolling attack dice for a Normal Attack against an adjacent figure. If that attack inflicts at least one wound, you may add two additional Wound Markers to the defending figure's Army Card.",
  },
  {
    id: '42',
    name: 'Ring of Protection',
    shortName: 'Defense +3',
    glyphLetter: 'RP',
    image: 'ring-of-protection.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Defense +3, use after attack dice',
    description:
      'This figure may use this ring after an opponent has rolled attack dice for a normal or special attack against it, and before rolling defense dice. When rolling defense dice against that attack, this figure adds 3 additional dice.',
  },
  {
    id: '43',
    name: 'Elixir of Speed',
    shortName: 'Move +4',
    glyphLetter: 'ES',
    image: 'elixir-of-speed.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Move +4 this turn',
    description:
      'This figure may drink this elixir before moving. This figure adds 4 to its Move value this turn.',
  },
  {
    id: '44',
    name: 'Bracers of Teleportation',
    shortName: 'Teleport',
    glyphLetter: 'BT',
    image: 'bracers-of-teleportation.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Teleport',
    description:
      'This figure may use these bracers before moving. Instead of moving normally, you may place this figure on any same-level space(s) within 10 spaces of its current location. If this figure is engaged when it starts to teleport, it will not take any leaving engagement attacks.',
  },
  {
    id: '45',
    name: 'Cloak of Invisibility',
    shortName: 'Invisibility',
    glyphLetter: 'CI',
    image: 'cloak-of-invisibility.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Invisibility',
    description:
      'This figure may use this cloak at any point during its turn. This figure has no visible Hit Zones until the end of the current round or until it attacks with a normal or special attack, whichever comes first. This figure will never take any leaving engagement attacks while invisible.',
  },
  {
    id: '46',
    name: 'Belt of Giant Strength',
    shortName: 'Attack +2',
    glyphLetter: 'BG',
    image: 'belt-of-giant-strength.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Attack +2',
    description:
      'This figure may use this belt before rolling attack dice for a Normal Attack against an adjacent figure. This figure adds two additional dice when attacking with a normal Attack this turn.',
  },
  {
    id: '47',
    name: 'Scarab of Invulnerability',
    shortName: 'Ignore Wounds',
    glyphLetter: 'SI',
    image: 'scarab-of-invulnerability.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Ignore Wounds',
    description:
      'This figure may use this Scarab whenever it receives one or more wounds. Roll the 20 sided die. If you roll a 1-15, ignore one of the wounds just received. If you roll a 16 or higher, ignore all wounds just received.',
  },

  // Ancient Artifact Treasure Glyphs
  {
    id: '48',
    name: 'Bolt of the Witherwood',
    shortName: 'Enchanted Shot',
    glyphLetter: 'BW',
    image: 'bolt-of-the-witherwood.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Ancient Artifact',
    description:
      "After moving and before attacking with this figure, you may choose any opponent's figure within 5 clear sight spaces. Roll the 20-sided die. If you roll a 1-15, nothing happens. If you roll a 16 or higher, the chosen figure is destroyed. You may attempt to use this power only once per game.",
  },
  {
    id: '49',
    name: "Revenant's Tome",
    shortName: 'Unnatural Revival',
    glyphLetter: 'RT',
    image: 'revenants-tome.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Unnatural Revival',
    description:
      'This figure may use this tome after revealing an Order Marker on its Army Card. Before taking that turn with this figure, place one previously destroyed Unique figure from your army onto any empty space(s) within five clear sight spaces of this figure. Immediately make a Normal Attack with the placed figure, then immediately destroy that placed figure. While the placed figure is on the board, consider all of its special powers to be negated. The placed figure is considered to have a life of 1, and is not affected by any special power on any Army Card while on the board.',
  },
  // 2026 TREASURE GLYPHS (Age of Annihilation, Secrets of the Citadel, G.I. Joe)
  {
    id: '71',
    name: 'B.R.E.A.T.H.',
    shortName: 'Heat Beam',
    glyphLetter: 'BR',
    image: 'breath.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Bombardment Range Extension Applying Targeted Heat',
    description:
      "This Hero gains the Heat Beam Special Attack.\n\nHEAT BEAM SPECIAL ATTACK\nLine 6. Attack 4.\n\nAfter this Hero uses the Heat Beam Special Attack, if that figure is not a Scientist, destroy this glyph.\n\nWhen this glyph is removed from Gimbal's Army Card, remove the head from Gimbal's miniature.",
  },
  {
    id: '72',
    name: 'C.L.A.W.S.',
    shortName: 'Cleave',
    glyphLetter: 'CL',
    image: 'claws.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Cleaving Laceration Array Weapons System',
    description:
      "This Hero gains the C.L.A.W.S. special power.\n\nC.L.A.W.S.\nWhen this Hero attacks an adjacent figure with a normal attack, before rolling attack dice, you may choose 1 figure that is also adjacent to this Hero. If the defending figure takes any wounds from this Hero's attack, the chosen figure takes 1 wound.\n\nAfter a Hero that is not a Scientist uses the C.L.A.W.S. special power, destroy this glyph.\n\nWhen this glyph is removed from Gimbal's Army Card, remove the arms from Gimbal's miniature.",
  },
  {
    id: '73',
    name: 'W.I.N.G.S.',
    shortName: 'Flying',
    glyphLetter: 'WI',
    image: 'wings.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Wind Induction Negative Gravity System',
    description:
      "This Hero gains the Flying special power.\n\nAfter moving normally, if this Hero used the Flying special power and is not a Scientist, destroy this glyph.\n\nWhen this glyph is removed from Gimbal's Army Card, remove the wings from Gimbal's miniature.",
  },
  {
    id: '74',
    name: 'Bloodcursed Blade',
    shortName: 'Guaranteed Wound',
    glyphLetter: 'BB',
    image: 'bloodcursed-blade.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Guaranteed Wound',
    description:
      "When this Hero attacks an adjacent figure with a normal attack, add 1 skull to the roll.\n\nAt the end of this Hero's turn, if no figure took a wound during that turn, this Hero takes 1 wound.\n\nA player cannot choose to drop the Bloodcursed Blade.",
  },
  {
    id: '75',
    name: 'Gulløx Wing-Render',
    shortName: 'Adjacent Re-roll',
    glyphLetter: 'GWR',
    image: 'gullox-wing-render.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Adjacent Attack Re-roll',
    description:
      'While attacking an adjacent figure with a normal attack, you may re-roll one die that did not show a skull.',
  },
  {
    id: '76',
    name: 'Katana of Thorian',
    shortName: 'Range Immunity',
    glyphLetter: 'KT',
    image: 'katana-of-thorian.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Range Immunity',
    description:
      'Enemy figures must be adjacent to this figure to attack it with a Normal Attack.',
  },
  {
    id: '77',
    name: 'Spear of Gerda',
    shortName: 'Defense Aura',
    glyphLetter: 'SPG',
    image: 'spear-of-gerda.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Defense Aura',
    description:
      'Other figures you control within 3 clear sight spaces of this Hero add 1 to their Defense Value.',
  },
  {
    id: '78',
    name: 'Sword of Guether',
    shortName: 'Attack Aura',
    glyphLetter: 'SWG',
    image: 'sword-of-guether.webp',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Attack Aura',
    description:
      'Friendly figures adjacent to this Hero add 1 to their Attack Value.\n\nThis Glyph cannot be destroyed.',
  },
  {
    id: '79',
    name: 'Cursed Amulet of Restoration',
    shortName: 'Healing at a Cost',
    glyphLetter: 'CA',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Healing at a Cost',
    description:
      'After revealing an Order Marker on this Hero, you may roll the 20-sided die. If you roll an 11 or higher, remove 1 Wound Marker from this Hero. If this Glyph is on an Army Card you control, when you reveal an Order Marker on any other Army Card, this Hero takes 1 wound.\n\nA player cannot choose to drop the Cursed Amulet of Restoration.',
  },
  {
    id: '80',
    name: 'Gold-Eater Beetle',
    shortName: 'Treasure Devourer',
    glyphLetter: 'GEB',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Treasure Devourer',
    description:
      'At the end of each round, you may destroy 1 other Treasure Glyph on this Army Card to destroy this Gold-Eater Beetle. If you do not, this Hero takes 1 wound.\n\nA player cannot choose to drop Gold-Eater Beetle.',
  },
  {
    id: '81',
    name: 'Treasure Magnet',
    shortName: 'Treasure Magnet',
    glyphLetter: 'TM',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Tech Glyph',
    description:
      "After moving and before attacking, you may flip this Glyph symbol-side up to choose one of the following:\n- Choose a Treasure Glyph within 4 clear sight spaces and place it power-side up on this Hero's Army Card. Do not roll for traps on that Treasure Glyph.\n- Choose a Hero within 4 clear sight spaces and roll the 20-sided die. If you roll a 14 or higher, that Hero must drop 1 Treasure Glyph, if possible. Then place the dropped Glyph power-side up on this Hero's Army Card.\n\nAt the end of the round, flip this Glyph power-side up.",
  },
  {
    id: '82',
    name: 'Enchanted Mirror',
    shortName: 'Copy Stats',
    glyphLetter: 'EM',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Copy Stats',
    description:
      "A Hero may use this Glyph before moving normally, before attacking, or before rolling defense dice. Choose a figure within 6 clear sight spaces. For the rest of the Player Turn, the Move, Range, Attack, and Defense Values printed on the chosen figure's Army Card replace the values printed on this Hero's Army Card.",
  },
  {
    id: '83',
    name: 'Hastening Coil',
    shortName: 'Initiative +8',
    glyphLetter: 'HC',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Initiative +8',
    description:
      'Before rolling initiative, you may use this coil to add 8 to your initiative roll.',
  },
  {
    id: '84',
    name: 'Volatile Rune',
    shortName: 'Explosion on Death',
    glyphLetter: 'VR',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Explosion on Death',
    description:
      'This Glyph must be used when this Hero takes enough wounds to be destroyed by an attack or leaving engagement attack. Before removing this Hero, all adjacent figures and destructible objects take 1 wound.',
  },
  {
    id: '85',
    name: 'Remote Bomb',
    shortName: 'Remote Bomb',
    glyphLetter: 'RB',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'temporary',
    shortDescription: 'Tech Glyph',
    description:
      'When a figure attempts to pick up this Treasure Glyph, if it is power-side up roll the 20-sided die:\n- If you roll a 1-5, each figure within 1 space of this Glyph takes 2 wounds. Then remove this Glyph from the game.\n- If you roll a 6-15, you fail to pick up this Glyph.\n- If you roll a 16 or higher, you pick it up.',
  },
  {
    id: '86',
    name: 'Sword of the Chosen One',
    shortName: 'Call to Heroism',
    glyphLetter: 'SCO',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Ancient Artifact',
    description:
      "While this Hero has more Order Markers on its Army Card than any other Army Card in your Army, add 1 to this Hero's Move, Attack, and Defense Values and you may add 3 to your initiative rolls. While any other Army Card in your Army has the same number of Order Markers or more than this Hero, you must subtract 1 from this Hero's Move, Attack, and Defense Values and 3 from your initiative roll.\n\nA player cannot choose to drop the Sword of the Chosen One.",
  },
  {
    id: '87',
    name: 'The Button',
    shortName: 'The Button',
    glyphLetter: 'TB',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Ancient Artifact',
    description:
      "At the start of this Hero's turn, it may press The Button and roll the 20-sided die. Figures moved by The Button never take leaving engagement attacks.\n1 - This Hero is destroyed.\n2 - This Hero takes 3 wounds.\n3 - This Hero takes 1 wound.\n4 - Remove all Order Markers from this Hero's Army Card.\n5 - Remove 1 unrevealed Order Marker at random from this Hero's Army Card.\n6 - An opponent places this Hero on an empty space.\n7 - Move this Glyph to the Army Card of an opponent's Unique Hero, if possible.\n8 - This Glyph is destroyed.\n9 - All Glyphs in this game are destroyed.\n10-11 - Nothing happens.\n12 - Remove all Wound Markers from all figures and Army Cards in the game.\n13 - Remove all Wound Markers from this Hero's Army Card.\n14 - Place 1 other Treasure Glyph in the game power-side up on this Hero's Army Card.\n15 - Place this Hero on any empty space.\n16 - Remove all Order Markers from 1 enemy Army Card.\n17 - Choose 1 enemy figure. It takes 1 wound.\n18 - Choose 1 enemy figure. It takes 3 wounds.\n19 - Destroy 1 enemy figure.\n20 - Choose one of the above effects, resolve it, then roll again, if possible.",
  },
]

export const c3vGlyphs: HexoscapeGlyph[] = [
  {
    id: '50',
    name: 'Frosa',
    shortName: 'Freeze',
    glyphLetter: 'F',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Water => ice',
    description:
      'All water spaces are considered normal ice spaces while standing on the Glyph of Frosa. Figures do not have to stop their movement on normal ice spaces.',
  },
  {
    id: '51',
    name: 'Holdir',
    shortName: 'Heroic Attack',
    glyphLetter: 'H',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: '+1 normal attack for a Hero, 1x/turn',
    description:
      'Once during each turn, a Hero you control may add one extra attack die when attacking normally.',
  },
  {
    id: '52',
    name: 'Lorja Ivor',
    shortName: 'Range +1',
    glyphLetter: 'LI',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Range +1',
    description:
      'For each figure you control with a Range number of 4 or more, add 1 to the Range number.',
  },
  {
    id: '53',
    name: 'Xipta',
    shortName: 'Exchange Orders',
    glyphLetter: 'X',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Exchange Orders',
    description:
      'After placing Order Markers and before rolling initiative, roll the 20‑sided die. If you roll an 11 or higher, choose an opponent who must, one at a time, remove two different Order Markers from Army Cards that opponent controls, and then may place them again. Each Order Marker must be placed on a different card (or cards if your opponent has more than one common card for that figure) than it was removed from, or else it cannot be placed again this round.',
  },
  {
    id: '54',
    name: 'Yngvild',
    shortName: 'Disengage',
    glyphLetter: 'Y',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Disengage',
    description:
      'Figures you control are never attacked when leaving an engagement.',
  },
  {
    id: '55',
    name: 'Zawit',
    shortName: 'Teleport',
    glyphLetter: 'Z',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Teleport',
    description:
      'At the end of the round, you may place the figure on this glyph on any empty space(s) on the battlefield not adjacent to any other figures. If the teleported figure is engaged, it will not take any leaving engagement attacks.',
  },
  {
    id: '56',
    name: 'Gem of Lava Resistance',
    shortName: 'Lava Resistant',
    glyphLetter: 'LR',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Lava Resistant',
    description:
      'This figure gains the Lava Resistant special power. This figure never rolls for molten lava damage or lava field damage and does not have to stop in molten lava spaces.',
  },
  {
    id: '57',
    name: 'Searing Amulet',
    shortName: 'Searing Intensity',
    glyphLetter: 'SI',
    type: 'treasure',
    terrain: HexTerrain.glyphTreasure,
    duration: 'permanent',
    shortDescription: 'Searing Intensity',
    description:
      'After moving and before attacking, you must roll the 20-sided die once for each figure adjacent to this figure. If you roll a 14 or higher, that figure receives 1 wound. Figures with the Lava Resistant special power are not affected by the Glyph of Searing Amulet.',
  },
]
export const c3vPlaytestGlyphs: HexoscapeGlyph[] = [
  {
    id: '58',
    name: 'Lorja Valda',
    shortName: 'Move +1',
    glyphLetter: 'LV',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Move +1',
    description:
      'Add 1 to the Move Number for figures in your Army. (Do not use this power when moving off the Glyph).',
  },
  {
    id: '59',
    name: 'Quathiel',
    shortName: 'Move Order Marker',
    glyphLetter: 'QU',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Move Order Marker',
    description: 'You may move an Order Marker after initiative is rolled.',
  },
]
export const customGlyphs: HexoscapeGlyph[] = [
  {
    id: '60',
    name: 'Kasfa',
    shortName: 'Phantom Walk',
    glyphLetter: 'KA',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Phantom Walk',
    description:
      'Figures you control are never attacked when leaving an engagement and can move through all figures.',
  },
  {
    id: '61',
    name: 'Manig Lodin',
    shortName: 'D20 +2',
    glyphLetter: 'ML',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'D20 +2',
    description:
      'Whenever you roll the 20 sided die, you may add two to your die roll.',
  },
  {
    id: '62',
    name: 'Dualig Lodin',
    shortName: 'D20 +/-1',
    glyphLetter: 'DL',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'D20 +/- 1',
    description:
      'When any player rolls a 20-sided die, you may choose to add 1 to the result or subtract 1 from the result.',
  },
  {
    id: '63',
    name: 'Nifl',
    shortName: 'Heavy Fog',
    glyphLetter: 'NIFL',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Limit range 3',
    description:
      'Clear Sight & Line of Sight for all figures is reduced to 3 spaces.',
  },
  {
    id: '64',
    name: 'Sola Astrid',
    shortName: 'Attack +1',
    glyphLetter: 'SA',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Attack +1 1x/turn',
    description:
      'Once per numbered Order Marker, you may add one die to your attack roll when any figure in your army uses a Normal Attack.',
  },
  {
    id: '65',
    name: 'Sola Gerda',
    shortName: 'Defense +1',
    glyphLetter: 'SG',
    type: 'power',
    terrain: HexTerrain.glyphPower,
    duration: 'permanent',
    shortDescription: 'Defense +1 1x/turn',
    description:
      'Once per numbered Order Marker, before rolling defense dice, you may choose to roll 1 additional defense die.',
  },
]

// OHS
/*
Bracers of Teleportation
Brooch of Shielding
Dagmar
Gem of Lava Resistance
Giant Hunter Stone
Heroic Rune
Holdir
Kelda
Lodin
Lorja Ivor
Scarab of Invulnerability
Searing Amulet
Ulaniva
Valda
Wannok
Yngvild
Zawit
 */

// ScapeCon
/*
Dagmar
Manig Lodin [GameBear]
Sola Astrid [GameBear]
Valda
Wannok
Yngvild
*/

// HexiCon
/* 
Dagmar
Gem of Lava Resistance
Heroic Rune
Manig Lodin [GameBear]
Nifl [MegaSilver]
Searing Amulet
Sola Astrid [GameBear]
Talisman of Defense
Valda
Wannok
Yngvild
Zawit
 */

/** Glyph sticker art lives in `public/glyphs/`, served from the site root. */
export const GLYPH_IMAGE_DIR = '/glyphs/'

const allGlyphs = [
  ...powerGlyphs,
  ...marvelGlyphs,
  ...treasureGlyphs,
  ...c3vGlyphs,
  ...c3vPlaytestGlyphs,
  ...customGlyphs,
]

const glyphKeys = new Set(
  allGlyphs.flatMap((g) => [
    `${PiecePrefixes.glyph}${g.id}`,
    g.name.toLowerCase(),
  ]),
)

/** Whether this is the inventory ID (`y<id>`) or the name of a known glyph. */
export function isKnownGlyph(inventoryIDOrName: string) {
  return (
    glyphKeys.has(inventoryIDOrName) ||
    glyphKeys.has(inventoryIDOrName.toLowerCase())
  )
}

const glyphImageByInventoryID = new Map<string, string>(
  allGlyphs
    .filter((g) => g.image)
    .map((g) => [
      `${PiecePrefixes.glyph}${g.id}`,
      `${GLYPH_IMAGE_DIR}${g.image}`,
    ]),
)

/**
 * The sticker image URL for a glyph inventory ID (`y<id>`), or undefined when
 * the glyph has no real sticker art (it then shows its letter).
 */
export function getGlyphImageUrl(inventoryID: string): string | undefined {
  return glyphImageByInventoryID.get(inventoryID)
}
