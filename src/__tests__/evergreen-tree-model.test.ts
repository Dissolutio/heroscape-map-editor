import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { getOptionsForTreeHeight } from '../world/models/piece-adjustments'

type GlbJson = {
  accessors: Array<{
    min?: number[]
    max?: number[]
  }>
  bufferViews?: Array<unknown>
  images?: Array<{
    bufferView?: number
    mimeType?: string
  }>
  materials?: Array<{
    pbrMetallicRoughness?: {
      baseColorTexture?: { index: number }
    }
  }>
  meshes: Array<{
    name: string
    primitives: Array<{
      attributes: Record<string, number>
      material?: number
    }>
  }>
  textures?: Array<{ source?: number }>
}

function readGlbJson(path: string): GlbJson {
  const buffer = readFileSync(resolve(process.cwd(), path))
  const jsonChunkLength = buffer.readUInt32LE(12)
  return JSON.parse(
    buffer.toString('utf8', 20, 20 + jsonChunkLength),
  ) as GlbJson
}

function getMeshBounds(glb: GlbJson, name: string) {
  const mesh = glb.meshes.find((item) => item.name === name)
  if (!mesh) throw new Error(`Missing mesh ${name}`)
  const positionIndex = mesh.primitives[0].attributes.POSITION
  const accessor = glb.accessors[positionIndex]
  if (!accessor.min || !accessor.max) {
    throw new Error(`Mesh ${name} is missing position bounds`)
  }
  return { mesh, min: accessor.min, max: accessor.max }
}

function expectBoundsClose(
  oldBounds: { min: number[]; max: number[] },
  newBounds: { min: number[]; max: number[] },
  tolerance: number,
  oldScale: [number, number, number] = [1, 1, 1],
  newScale: [number, number, number] = [1, 1, 1],
) {
  for (let axis = 0; axis < 3; axis += 1) {
    expect(
      Math.abs(
        oldBounds.min[axis] * oldScale[axis] -
          newBounds.min[axis] * newScale[axis],
      ),
    ).toBeLessThanOrEqual(tolerance)
    expect(
      Math.abs(
        oldBounds.max[axis] * oldScale[axis] -
          newBounds.max[axis] * newScale[axis],
      ),
    ).toBeLessThanOrEqual(tolerance)
  }
}

function expectTexturedMesh(glb: GlbJson, meshName: string) {
  const { mesh } = getMeshBounds(glb, meshName)
  const primitive = mesh.primitives[0]
  expect(primitive.attributes.TEXCOORD_0).toBeDefined()
  const textureIndex =
    glb.materials?.[primitive.material ?? -1]?.pbrMetallicRoughness
      ?.baseColorTexture?.index
  expect(textureIndex).toBeDefined()
  const imageIndex = glb.textures?.[textureIndex ?? -1]?.source
  const image = glb.images?.[imageIndex ?? -1]
  expect(image?.mimeType).toBe('image/jpeg')
  expect(image?.bufferView).toBeDefined()
  expect(glb.bufferViews?.[image?.bufferView ?? -1]).toBeDefined()
}

// Bounds recorded from the original big-tree model before its removal.
const originalBigTreeBounds = {
  BigTreeBoulders: {
    min: [-0.6684009432792664, 0.16877996921539307, -0.6439971923828125],
    max: [3.268918752670288, 0.5566638708114624, 2.0281856060028076],
  },
  BigTreeTree: {
    min: [0.0063295066356658936, 0.17494817078113556, -0.6092427968978882],
    max: [2.5571346282958984, 5.258922100067139, 2.0746209621429443],
  },
  BigTreeBase: {
    min: [-0.8660253286361694, 1.1787648190875188e-8, -0.9999999403953552],
    max: [3.4641013145446777, 0.17499999701976776, 2.500000238418579],
  },
}

describe('textured evergreen tree models', () => {
  it('keeps the forest evergreen geometry, UVs, and embedded texture', () => {
    const oldTree = readGlbJson(
      'public/forgotten-forest-tree-low-poly-colored.glb',
    )
    const newTree = readGlbJson('public/forgotten-forest-tree-textured.glb')
    const oldBounds = getMeshBounds(oldTree, 'Tree10_scanned')
    const newBounds = getMeshBounds(newTree, 'Tree10_scanned')

    expectTexturedMesh(newTree, 'Tree10_scanned')
    expectBoundsClose(
      oldBounds,
      newBounds,
      0.25,
      [0.04, 0.04, 0.04],
      [0.04, 0.04, 0.04],
    )
  })

  it('fits both snow meshes to the existing tree scales and shares one texture', () => {
    const path = 'public/snow-evergreens.glb'
    const snow = readGlbJson(path)
    const classic = getMeshBounds(
      readGlbJson('public/forgotten-forest-tree-low-poly-colored.glb'),
      'Tree10_scanned',
    )
    expect(statSync(path).size).toBeLessThan(300 * 1024)
    expect(snow.images).toHaveLength(1)
    for (const [name, id] of [
      ['SnowTree10', 'str10'],
      ['SnowTree12', 'str12'],
    ]) {
      const { scaleX, scaleY } = getOptionsForTreeHeight(id)
      const scale: [number, number, number] = [scaleX, scaleY, scaleX]
      const bounds = getMeshBounds(snow, name)
      expectTexturedMesh(snow, name)
      expect(bounds.mesh.primitives[0].attributes.NORMAL).toBeDefined()
      expect(Math.abs(bounds.min[1] * scaleY)).toBeLessThan(0.001)
      expectBoundsClose(classic, bounds, 0.05, scale, scale)
    }
  })

  it('keeps the large evergreen parts aligned and embeds tree and rock textures', () => {
    const newTree = readGlbJson('public/big-tree-415-textured.glb')

    expect(newTree.meshes.map((mesh) => mesh.name)).toEqual([
      'BigTreeBoulders',
      'BigTreeTree',
      'BigTreeBase',
    ])
    expectTexturedMesh(newTree, 'BigTreeBoulders')
    expectTexturedMesh(newTree, 'BigTreeTree')

    expectBoundsClose(
      originalBigTreeBounds.BigTreeBoulders,
      getMeshBounds(newTree, 'BigTreeBoulders'),
      0.3,
    )
    expectBoundsClose(
      originalBigTreeBounds.BigTreeTree,
      getMeshBounds(newTree, 'BigTreeTree'),
      0.25,
      [1, 1, 1],
      [1, 0.875, 1],
    )
    expectBoundsClose(
      originalBigTreeBounds.BigTreeBase,
      getMeshBounds(newTree, 'BigTreeBase'),
      0.25,
    )
  })
})
