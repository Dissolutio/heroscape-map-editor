import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Pieces } from '../types'
import {
  getSuperfrogJunglePartColor,
  SUPERFROG_JUNGLE,
} from '../world/models/SuperfrogJungle'

type GlbJson = {
  extensionsUsed?: string[]
  scene?: number
  scenes: Array<{ nodes: number[] }>
  nodes: Array<{ name?: string; children?: number[]; mesh?: number }>
}

const readGlb = (file: string) => {
  const path = resolve(process.cwd(), 'public', file)
  const buffer = readFileSync(path)
  const json = JSON.parse(
    buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString('utf8'),
  ) as GlbJson
  return { json, bytes: statSync(path).size }
}

const pieceNodeNames = (json: GlbJson) =>
  json.scenes[json.scene ?? 0].nodes.map((index) => json.nodes[index].name)

describe("superfrog's jungle models", () => {
  const entries = Object.entries(SUPERFROG_JUNGLE)

  it('preserves the GLB base-color factor bytes as sRGB', () => {
    const color = new THREE.Color(0.5, 0.25, 0.75)

    expect(getSuperfrogJunglePartColor(color)).toBe('#8040bf')
  })

  it('covers the nine jungle palms and underbrush pieces', () => {
    expect(entries.map(([pieceID]) => pieceID).sort()).toEqual(
      [
        Pieces.laurPalm13,
        Pieces.laurPalm14,
        Pieces.laurPalm15,
        Pieces.laurBrush10,
        Pieces.swampBrush10,
        Pieces.palm14,
        Pieces.palm15,
        Pieces.palm16,
        Pieces.brush9,
      ].sort(),
    )
  })

  it('has one named piece node per piece in the set file it points at', () => {
    for (const [pieceID, { set, node }] of entries) {
      const { json } = readGlb(set.replace(/^\//, ''))
      expect(pieceNodeNames(json), pieceID).toContain(node)
      const pieceNode = json.nodes.find((n) => n.name === node)
      expect(pieceNode?.children?.length, pieceID).toBeGreaterThan(0)
    }
  })

  it('uses meshopt, never Draco (the desktop app must work offline)', () => {
    for (const set of new Set(entries.map(([, entry]) => entry.set))) {
      const { json } = readGlb(set.replace(/^\//, ''))
      expect(json.extensionsUsed).toContain('EXT_meshopt_compression')
      expect(json.extensionsUsed).not.toContain('KHR_draco_mesh_compression')
    }
  })

  it('keeps each jungle set file at about 1 MB or less', () => {
    for (const set of new Set(entries.map(([, entry]) => entry.set))) {
      expect(readGlb(set.replace(/^\//, '')).bytes).toBeLessThan(1_000_000)
    }
  })
})
