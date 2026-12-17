// Turns superfrog's one-file-per-piece jungle models into two Hexoscape
// jungle sets (public/superfrog-laur-jungle_v3.glb and
// public/superfrog-ticalla-jungle.glb), one named node per piece.
//
// The originals are NOT in the repo (large, differently scaled; never commit
// them). Usage:
//
//   node scripts/optimize-superfrog-jungle.mjs <originals-dir> [--out public]
//        [--report report.md] [--simplify 0.5]
//
// What it does, in order:
//   1. Per original: wraps its parts in one piece node and bakes the Hexoscape
//      placement into that node's transform (never into the vertices, so
//      identical parts stay byte-identical and dedup can share them):
//        - uniform scale so the superfrog hex mound spans exactly one hex
//          (corner to corner = 2 * HEXGRID_HEX_RADIUS = 2, the same footprint
//          as JungleBase in laur-jungle.glb);
//        - mound bottom moved to y = 0 (base sits on the hex surface);
//        - pivot at the mound centre (the mound is centred on the origin);
//        - rotation about Y in 60 degree steps (ROTATE_STEPS) so that, at piece
//          rotation 0, the model faces like the current Hexoscape model.
//   2. merges the originals of one set into one document;
//   3. weld, dedup (byte-identical accessors, meshes, materials), prune;
//   4. optional simplify (--simplify RATIO), only when a set is still heavy;
//   5. textures (none in the current originals): WebP, <= 1024 px;
//   6. meshopt compression (not Draco: drei's Draco decoder loads from a
//      Google CDN, which breaks the offline desktop app).
//
// Dependencies are not in package.json. They are installed once into
// ~/.cache/hexoscape-gltf-tools (outside the repo) with npm.
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

// --- configuration ---------------------------------------------------------

const HEX_RADIUS = 1 // src/utils/constants.ts HEXGRID_HEX_RADIUS
const ROTATE_STEPS = 0 // default; per-piece overrides below
const LEVEL_HEIGHT = 0.35 // src/utils/constants.ts HEXGRID_HEX_HEIGHT
// Physical heights come from the owner's templates: `levels` is the number of
// levels the piece is tall (top at the top of level B + levels - 1). Pieces
// without `levels` (Ticalla, no templates yet) are scaled so the mound spans
// one hex.

// Piece IDs are the Pieces enum values in src/types.ts; node names are the
// same IDs so the app can find a piece's node by its ID.
const SETS = {
  'superfrog-laur-jungle_v3.glb': [
    // Owner checked the sheets: new rotation 2 matches old rotation 0 for the
    // Laur palms, so the model is turned by -2 steps. The Laur and swamp
    // underbrush stay at 0 (the swamp facing is not yet confirmed). The brushes
    // are scaled by footprint, not to their 7-level template: their plants are
    // flimsy and bend out of the way, so they may draw taller than 7 levels.
    {
      node: 'laurPalm13',
      file: 'aoa_palm_13.glb',
      rotateSteps: -2,
      levels: 15,
    },
    {
      node: 'laurPalm14',
      file: 'aoa_palm_14.glb',
      rotateSteps: -2,
      levels: 16,
    },
    {
      node: 'laurPalm15',
      file: 'aoa_palm_15.glb',
      rotateSteps: -2,
      levels: 16,
    },
    { node: 'laurBrush10', file: 'aoa_bush_assembly.glb' },
    { node: 'swampBrush10', file: 'Aoa_swamp_bush.glb' },
  ],
  'superfrog-ticalla-jungle.glb': [
    { node: 'palm14', file: 'jungle_palm_14.glb' },
    { node: 'palm15', file: 'jungle_palm_15.glb' },
    { node: 'palm16', file: 'jungle_palm_16.glb' },
    { node: 'brush9', file: 'jungle_bush.glb' },
  ],
}

const TOOLS_DIR = join(homedir(), '.cache', 'hexoscape-gltf-tools')
const TOOLS = [
  '@gltf-transform/core@4.5.1',
  '@gltf-transform/extensions@4.5.1',
  '@gltf-transform/functions@4.5.1',
  'meshoptimizer@1.0.1',
  'sharp@0.34.5',
]

// --- helpers ---------------------------------------------------------------

const kb = (n) => `${(n / 1024).toFixed(0)} KB`

function loadTools() {
  if (!existsSync(join(TOOLS_DIR, 'node_modules', '@gltf-transform'))) {
    mkdirSync(TOOLS_DIR, { recursive: true })
    console.log(`Installing glTF tools into ${TOOLS_DIR} (one time)...`)
    execFileSync(
      'npm',
      ['install', '--prefix', TOOLS_DIR, '--no-audit', '--no-fund', ...TOOLS],
      { stdio: 'inherit' },
    )
  }
  const require = createRequire(join(TOOLS_DIR, 'noop.js'))
  return {
    core: require('@gltf-transform/core'),
    ext: require('@gltf-transform/extensions'),
    fn: require('@gltf-transform/functions'),
    meshopt: require('meshoptimizer'),
    sharp: require('sharp'),
  }
}

function parseArgs(argv) {
  const args = { out: 'public', simplify: 0, report: null, input: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--out') args.out = argv[++i]
    else if (a === '--report') args.report = argv[++i]
    else if (a === '--simplify') args.simplify = Number(argv[++i])
    else if (!args.input) args.input = a
    else throw new Error(`Unexpected argument ${a}`)
  }
  if (!args.input) {
    throw new Error(
      'Usage: node scripts/optimize-superfrog-jungle.mjs <originals-dir> [--out public] [--report file] [--simplify ratio]',
    )
  }
  return args
}

// The footprint to match: JungleBase in the current laur-jungle.glb.
function currentBaseDepth(io, root) {
  return io.read(join(root, 'public', 'laur-jungle.glb')).then((doc) => {
    const mesh = doc
      .getRoot()
      .listMeshes()
      .find((m) => m.getName() === 'Interlock6.001')
    const pos = mesh.listPrimitives()[0].getAttribute('POSITION')
    const [, , zmin] = pos.getMin([0, 0, 0])
    const [, , zmax] = pos.getMax([0, 0, 0])
    return zmax - zmin
  })
}

// Sharing report. Geometry is shared when two parts use the same POSITION
// accessor; same-named parts with the same triangle count but different
// accessors are near-duplicates (same shape, different baked vertices).
function sharingReport(doc, log) {
  const byPart = new Map() // part name -> Map(accessor -> {tris, users})
  for (const pieceNode of doc.getRoot().listScenes()[0].listChildren()) {
    for (const part of pieceNode.listChildren()) {
      const mesh = part.getMesh()
      if (!mesh) continue
      const prim = mesh.listPrimitives()[0]
      const accessor = prim.getAttribute('POSITION')
      const name = part.getName()
      if (!byPart.has(name)) byPart.set(name, new Map())
      const group = byPart.get(name)
      if (!group.has(accessor)) {
        group.set(accessor, {
          tris: (prim.getIndices()?.getCount() ?? 0) / 3,
          users: [],
        })
      }
      group.get(accessor).users.push(pieceNode.getName())
    }
  }
  for (const [part, group] of byPart) {
    const rows = [...group.values()]
    const trisSet = new Set(rows.map((r) => r.tris))
    const verdict =
      rows.length === 1
        ? rows[0].users.length > 1
          ? `shared by ${rows[0].users.length} pieces`
          : 'used by 1 piece'
        : trisSet.size === 1
          ? `NEAR-DUPLICATE: ${rows.length} copies, all ${rows[0].tris} tris`
          : `${rows.length} different meshes (${[...trisSet].join('/')} tris)`
    const detail = rows.map((r) => `[${r.users.join(', ')}]`).join(' ')
    log(`- ${part}: ${verdict}: ${detail}`)
  }
}

// --- main ------------------------------------------------------------------

const args = parseArgs(process.argv.slice(2))
const repoRoot = process.cwd()
const { core, ext, fn, meshopt, sharp } = loadTools()
const { NodeIO } = core

await meshopt.MeshoptEncoder.ready
await meshopt.MeshoptDecoder.ready
await meshopt.MeshoptSimplifier.ready
const io = new NodeIO()
  .registerExtensions(ext.ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.encoder': meshopt.MeshoptEncoder,
    'meshopt.decoder': meshopt.MeshoptDecoder,
  })

const hexDepth = 2 * HEX_RADIUS
const currentDepth = await currentBaseDepth(io, repoRoot)
const lines = []
const log = (s = '') => {
  console.log(s)
  lines.push(s)
}
log(
  `Target footprint: hex corner to corner ${hexDepth} (current JungleBase depth ${currentDepth.toFixed(4)})`,
)

for (const [outName, pieces] of Object.entries(SETS)) {
  log(`\n## ${outName}`)
  const target = new core.Document()
  target.createBuffer()
  const targetScene = target.createScene('Scene')
  let originalsTotal = 0

  for (const piece of pieces) {
    const path = join(args.input, piece.file)
    const size = statSync(path).size
    originalsTotal += size
    // Size of this original on its own after the same optimization, for the
    // per-file before/after numbers.
    const solo = await io.read(path)
    await solo.transform(
      fn.weld(),
      fn.dedup({ keepUniqueNames: false }),
      fn.prune(),
      fn.meshopt({ encoder: meshopt.MeshoptEncoder, level: 'high' }),
    )
    const soloSize = (await io.writeBinary(solo)).byteLength
    const doc = await io.read(path)
    const scene = doc.getRoot().listScenes()[0]
    const mound = doc
      .getRoot()
      .listMeshes()
      .find((m) => m.getName() === 'mound')
    if (!mound) throw new Error(`${piece.file}: no "mound" mesh to anchor on`)
    const pos = mound.listPrimitives()[0].getAttribute('POSITION')
    const mn = pos.getMin([0, 0, 0])
    const mx = pos.getMax([0, 0, 0])
    const centre = [(mn[0] + mx[0]) / 2, (mn[2] + mx[2]) / 2]
    if (Math.hypot(...centre) > 1e-5) {
      throw new Error(`${piece.file}: mound is not centred on the origin`)
    }
    const bounds = fn.getBounds(scene)
    const modelHeight = bounds.max[1] - mn[1]
    const scale = piece.levels
      ? (piece.levels * LEVEL_HEIGHT) / modelHeight
      : hexDepth / (mx[2] - mn[2])
    const moundDepth = (mx[2] - mn[2]) * scale
    const moundWidth = (mx[0] - mn[0]) * scale
    const steps = piece.rotateSteps ?? ROTATE_STEPS
    const angle = (steps * Math.PI) / 3
    const wrapper = doc.createNode(piece.node)
    for (const child of scene.listChildren()) {
      scene.removeChild(child)
      wrapper.addChild(child)
    }
    wrapper.setScale([scale, scale, scale])
    wrapper.setTranslation([0, -mn[1] * scale, 0])
    wrapper.setRotation([0, Math.sin(angle / 2), 0, Math.cos(angle / 2)])
    scene.removeChild(wrapper) // keep it out of the copied scene
    const copies = fn.mergeDocuments(target, doc)
    targetScene.addChild(copies.get(wrapper))
    log(
      `- ${piece.node}: ${piece.file} ${kb(size)} -> ${kb(soloSize)} on its own, scale ${scale.toFixed(3)}, rotate ${steps * 60} deg, height ${(modelHeight * scale).toFixed(3)}${piece.levels ? ` (${piece.levels} levels)` : ' (hex footprint)'}, mound ${moundWidth.toFixed(2)} x ${moundDepth.toFixed(2)} (hex 1.73 x 2)`,
    )
  }

  // mergeDocuments copied one (empty) scene per original; drop them.
  for (const scene of target.getRoot().listScenes()) {
    if (scene !== targetScene) scene.dispose()
  }
  for (const buffer of target.getRoot().listBuffers().slice(1)) buffer.dispose()
  const [buffer] = target.getRoot().listBuffers()
  for (const accessor of target.getRoot().listAccessors()) {
    accessor.setBuffer(buffer)
  }

  const count = () => {
    const r = target.getRoot()
    return {
      accessors: r.listAccessors().length,
      meshes: r.listMeshes().length,
      materials: r.listMaterials().length,
      textures: r.listTextures().length,
    }
  }
  const before = count()

  await target.transform(
    fn.weld(),
    fn.dedup({ keepUniqueNames: false }),
    fn.prune(),
  )
  log('Plain dedup (byte-identical geometry), before meshopt quantization:')
  sharingReport(target, log)

  const transforms = []
  if (args.simplify > 0) {
    transforms.push(
      fn.simplify({
        simplifier: meshopt.MeshoptSimplifier,
        ratio: args.simplify,
        error: 0.001,
      }),
    )
  }
  if (target.getRoot().listTextures().length > 0) {
    transforms.push(
      fn.textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: [1024, 1024],
      }),
    )
  }
  transforms.push(
    fn.meshopt({ encoder: meshopt.MeshoptEncoder, level: 'high' }),
  )
  await target.transform(...transforms)
  target.getRoot().getAsset().generator = 'optimize-superfrog-jungle.mjs'

  const after = count()
  const outPath = resolve(repoRoot, args.out, outName)
  await io.write(outPath, target)
  const outSize = statSync(outPath).size
  log(
    `Merged and optimized: ${kb(outSize)} (originals total ${kb(originalsTotal)})`,
  )
  log(
    `Resources, merged before -> final: accessors ${before.accessors} -> ${after.accessors}, meshes ${before.meshes} -> ${after.meshes}, materials ${before.materials} -> ${after.materials}, textures ${before.textures} -> ${after.textures}`,
  )

  const reread = await io.read(outPath)
  log('Final file (after meshopt quantization), geometry sharing per part:')
  sharingReport(reread, log)
}

if (args.report) {
  writeFileSync(resolve(repoRoot, args.report), `${lines.join('\n')}\n`)
}
