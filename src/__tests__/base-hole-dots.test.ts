import { describe, expect, it } from 'vitest'
import { piecesSoFar } from '../data/pieces'
import { terrainSetsByShortID } from '../data/terrainSets'
import { getFlatTileRecipe } from '../flat-tiles/converter'
import { getBaseHoleDots } from '../pdf-svg-shared/baseHoleDots'
import { Pieces } from '../types'

const setOfEra = (era: string) =>
  Object.values(terrainSetsByShortID).find((set) => set.era === era)?.id ?? ''
const classicSets = [setOfEra('classic')]
const mixedSets = [...classicSets, setOfEra('contemporary')]

const countDots = (id: string, setsUsed?: string[]) =>
  getBaseHoleDots(id, piecesSoFar[id].size, setsUsed).length

describe('hole dots on outcrop bases', () => {
  it('draws three dots per hex on contemporary outcrops', () => {
    for (const id of [
      Pieces.outcrop1,
      Pieces.lavaRockOutcrop1,
      Pieces.toxicOutcrop1,
    ]) {
      expect(countDots(id), id).toBe(3)
    }
    for (const id of [
      Pieces.outcrop3,
      Pieces.lavaRockOutcrop3,
      Pieces.toxicOutcrop3,
    ]) {
      expect(countDots(id), id).toBe(9)
    }
  })

  it('draws none on classic bases', () => {
    for (const id of [
      Pieces.glacier1,
      Pieces.glacier3,
      Pieces.glacier4,
      Pieces.glacier6,
      Pieces.hive,
      Pieces.marvel,
      Pieces.grass3,
    ]) {
      expect(countDots(id), id).toBe(0)
    }
    expect(countDots(Pieces.outcrop1, classicSets)).toBe(0)
    expect(countDots(Pieces.outcrop3, classicSets)).toBe(0)
    expect(countDots(Pieces.outcrop3, mixedSets)).toBe(9)
    expect(countDots(Pieces.lavaRockOutcrop3, classicSets)).toBe(9)
  })

  it('includes the outermost corner of each hex: NW, NE, then S', () => {
    const dots = getBaseHoleDots(Pieces.outcrop3, 3)
    const left = Math.min(...dots.map(({ x }) => x))
    const right = Math.max(...dots.map(({ x }) => x))
    const bottom = Math.max(...dots.map(({ y }) => y))
    expect(dots[0].x).toBeCloseTo(left)
    expect(dots[0].y).toBeLessThan(0)
    expect(dots[4].x).toBeCloseTo(right)
    expect(dots[4].y).toBeLessThan(0)
    expect(dots[8].y).toBeCloseTo(bottom)
  })

  it('gives flat tiles the same dots', () => {
    expect(getFlatTileRecipe(Pieces.outcrop3)?.holeDots).toHaveLength(9)
    expect(getFlatTileRecipe(Pieces.glacier3)?.holeDots).toHaveLength(0)
  })
})
