import { describe, expect, it } from 'vitest'
import savedSettings from '../data/pieceIconSettings.json'
import { categoryScenes, studioPictureFamilies } from '../data/pieceIcons'
import { categoryLabel } from '../data/categoryIcons'
import {
  copyToFamily,
  defaultIconSettings,
  differsFromGlobal,
  familyLook,
  ICON_CONTROLS,
  type IconTarget,
  isSetAt,
  parseIconSettings,
  pieceLook,
  resetToFamily,
  resetToGlobal,
  serializeIconSettings,
  setIconValue,
} from '../icon-studio/iconSettings'

const control = (key: string) => {
  const found = ICON_CONTROLS.find((candidate) => candidate.key === key)
  if (!found) throw new Error(`No control ${key}`)
  return found
}
const turn = control('turn')
const zoom = control('zoom')
const known = [
  { family: 'Rocks', ids: ['a', 'b'] },
  { family: 'Ruins', ids: ['c'] },
]
const everything: IconTarget = { level: 'global' }
const rocks: IconTarget = { level: 'family', family: 'Rocks' }
const pieceA: IconTarget = { level: 'piece', family: 'Rocks', id: 'a' }

/** Global turn 10, Rocks turn 20, piece a turn 30. */
const layered = () =>
  [
    [everything, 10],
    [rocks, 20],
    [pieceA, 30],
  ].reduce(
    (settings, [target, value]) =>
      setIconValue(settings, target as IconTarget, turn, value as number),
    defaultIconSettings(),
  )

describe('piece icon settings', () => {
  it('lets a piece override its family, and a family override global', () => {
    const settings = layered()
    expect(pieceLook(settings, 'Rocks', 'a').camera.turn).toBe(30)
    expect(pieceLook(settings, 'Rocks', 'b').camera.turn).toBe(20)
    expect(pieceLook(settings, 'Ruins', 'c').camera.turn).toBe(10)
    expect(differsFromGlobal(settings, 'Rocks', 'b')).toBe(true)
    expect(differsFromGlobal(settings, 'Ruins', 'c')).toBe(false)
  })

  it('follows global for values the levels below leave alone', () => {
    const settings = setIconValue(layered(), everything, zoom, 1.5)
    expect(pieceLook(settings, 'Rocks', 'a').camera.zoom).toBe(1.5)
  })

  it('resets one value to the level above, and global to the default', () => {
    let settings = setIconValue(layered(), pieceA, turn, undefined)
    expect(pieceLook(settings, 'Rocks', 'a').camera.turn).toBe(20)
    expect(settings.pieces).toEqual({})
    settings = setIconValue(settings, everything, turn, undefined)
    expect(settings.global.camera.turn).toBe(turn.fallback)
    expect(isSetAt(settings, everything, turn)).toBe(false)
  })

  it('copies a piece to its family without touching other pieces', () => {
    let settings = setIconValue(
      layered(),
      { ...pieceA, id: 'b' } as IconTarget,
      zoom,
      2,
    )
    settings = copyToFamily(settings, 'Rocks', 'a')
    expect(familyLook(settings, 'Rocks').camera.turn).toBe(30)
    expect(settings.pieces).toEqual({ b: { camera: { zoom: 2 } } })
    expect(pieceLook(settings, 'Ruins', 'c').camera.turn).toBe(10)
  })

  it('gives a piece the global look even when its family has its own', () => {
    const settings = resetToGlobal(layered(), pieceA)
    expect(pieceLook(settings, 'Rocks', 'a')).toEqual(settings.global)
    expect(differsFromGlobal(settings, 'Rocks', 'a')).toBe(false)
    expect(pieceLook(settings, 'Rocks', 'b').camera.turn).toBe(20)
  })

  it('resets a piece to its family, and a family to global', () => {
    const settings = resetToFamily(layered(), 'a')
    expect(pieceLook(settings, 'Rocks', 'a').camera.turn).toBe(20)
    expect(familyLook(resetToGlobal(settings, rocks), 'Rocks')).toEqual(
      settings.global,
    )
  })

  it('does not change the settings it is given', () => {
    const settings = layered()
    const before = structuredClone(settings)
    copyToFamily(settings, 'Rocks', 'a')
    resetToGlobal(settings, pieceA)
    setIconValue(settings, pieceA, zoom, 2)
    expect(settings).toEqual(before)
  })

  it('reads back what it writes', () => {
    const settings = layered()
    expect(
      parseIconSettings(JSON.parse(serializeIconSettings(settings)), known),
    ).toEqual({ settings, problems: [] })
  })

  it('puts the same settings in the same order, however they were set', () => {
    const inOrder = (targets: IconTarget[]) =>
      serializeIconSettings(
        parseIconSettings(
          targets.reduce(
            (settings, target) =>
              setIconValue(
                setIconValue(settings, target, zoom, 2),
                target,
                turn,
                5,
              ),
            defaultIconSettings(),
          ),
          known,
        ).settings,
      )
    const pieceB = { ...pieceA, id: 'b' } as IconTarget
    expect(inOrder([pieceB, pieceA])).toBe(inOrder([pieceA, pieceB]))
  })

  it.each([
    ['too high', { global: { camera: { tilt: 91 } } }],
    ['too low', { global: { pop: { brightness: -1 } } }],
    ['not a number', { global: { light: { key: '3' } } }],
    ['null, as JSON writes NaN', { global: { light: { key: null } } }],
    ['not a color', { global: { pop: { outlineColor: 'url(x)' } } }],
    ['not a boolean', { global: { camera: { perspective: 1 } } }],
    ['an unknown setting', { global: { camera: { roll: 1 } } }],
    ['an unknown group', { global: { sound: { volume: 1 } } }],
    ['an inherited name', { global: { camera: { constructor: 1 } } }],
    ['an unknown family', { families: { Land: {} } }],
    ['an unknown piece', { pieces: { nope: {} } }],
    ['an unknown section', { extra: {} }],
    ['the wrong shape', { global: [], pieces: 'a' }],
    ['no object', 'text'],
  ])('reports and leaves out a value that is %s', (_name, value) => {
    const { settings, problems } = parseIconSettings(value, known)
    expect(problems).not.toEqual([])
    expect(settings).toEqual(defaultIconSettings())
  })

  it('keeps the valid values beside an invalid one', () => {
    const { settings, problems } = parseIconSettings(
      { pieces: { a: { camera: { turn: 5, zoom: 99 } } } },
      known,
    )
    expect(settings.pieces).toEqual({ a: { camera: { turn: 5 } } })
    expect(problems).toEqual(['pieces.a.camera.zoom has an invalid value'])
  })

  it('has a saved file that is valid and in the saved format', () => {
    const { settings, problems } = parseIconSettings(
      savedSettings,
      studioPictureFamilies,
    )
    expect(problems).toEqual([])
    expect(serializeIconSettings(settings)).toBe(
      serializeIconSettings(savedSettings),
    )
  })
})

describe('category icon scenes', () => {
  it('keeps independent settings for all seven category scenes', () => {
    const settings = defaultIconSettings()
    for (const scene of categoryScenes)
      settings.pieces[scene.id] = { camera: { turn: 42 } }
    const parsed = parseIconSettings(settings, studioPictureFamilies)
    expect(parsed.problems).toEqual([])
    expect(Object.keys(parsed.settings.pieces)).toHaveLength(7)
  })

  it('uses the Ship label when community content is off', () => {
    expect(categoryLabel('Ship & Void', false)).toBe('Ship')
    expect(categoryLabel('Ship & Void', true)).toBe('Ship & Void')
    expect(categoryLabel('Outcrops', false)).toBe('Outcrops')
  })
})
