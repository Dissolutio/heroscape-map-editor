import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pickerFamilyNames } from '../data/buildPickerFamilies'
import manifest from '../data/pieceIconManifest.json'
import {
  categoryScenes,
  landIconUrl,
  landPictures,
  pictureFamilies,
  pictureFamilyPiece,
  pieceIconUrl,
} from '../data/pieceIcons'
import { Pieces } from '../types'

const directory = resolve(process.cwd(), 'public/piece-icons')
const files = readdirSync(directory)
const pieces = [...pictureFamilies.flatMap(({ ids }) => ids), ...landPictures]

// A failure here usually means: run `npm run icons:build`.
describe('piece pictures', () => {
  it('has a tuned look for every family except land and map marks', () => {
    expect(pictureFamilies.map(({ family }) => family)).toEqual(
      pickerFamilyNames.filter(
        (family) =>
          family !== 'Full-height terrain' &&
          family !== 'Half-height terrain' &&
          family !== 'Map marks',
      ),
    )
  })

  it('has a picture for every piece in those families and every land tile', () => {
    expect(
      Object.keys(manifest).filter(
        (id) => !categoryScenes.some((scene) => scene.id === id),
      ),
    ).toEqual(pieces)
    for (const { id } of categoryScenes) {
      if (id in manifest)
        expect(manifest[id as keyof typeof manifest]).toBe(`${id}.webp`)
    }
  })

  it('has every file in the manifest, and no file left over', () => {
    expect([...files].sort()).toEqual(Object.values(manifest).sort())
  })

  it('has names that differ on disks that ignore upper and lower case', () => {
    expect(new Set(files.map((file) => file.toLowerCase())).size).toBe(
      files.length,
    )
  })

  it('keeps the files small', () => {
    const sizes = files.map((file) => {
      const content = readFileSync(resolve(directory, file))
      expect(content.toString('latin1', 8, 12), file).toBe('WEBP')
      return content.length
    })
    expect(Math.max(...sizes)).toBeLessThanOrEqual(8 * 1024)
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(
      1.5 * 1024 * 1024,
    )
  })

  it('gives a picture to pieces and family buttons that have one', () => {
    expect(pieceIconUrl(Pieces.tree10)).toBe('/piece-icons/tr10.webp')
    for (const { family, ids } of pictureFamilies) {
      expect(ids).toContain(pictureFamilyPiece[family])
      expect(pieceIconUrl('', family)).toBeDefined()
    }
    expect(pieceIconUrl('', 'Full-height terrain')).toBeUndefined()
    expect(pieceIconUrl('', 'Half-height terrain')).toBeUndefined()
    expect(pieceIconUrl('', 'Map marks')).toBeUndefined()
  })

  it('gives land its picture above Low, and generic land never', () => {
    expect(landIconUrl(Pieces.grass1, 'low')).toBeUndefined()
    expect(landIconUrl(Pieces.grass1, 'medium')).toBe('/piece-icons/g1.webp')
    expect(landIconUrl(Pieces.water3, 'high')).toBe('/piece-icons/w3.webp')
    for (const id of [Pieces.generic1, Pieces.genericFluid24]) {
      expect(landIconUrl(id, 'high'), id).toBeUndefined()
    }
  })
})
