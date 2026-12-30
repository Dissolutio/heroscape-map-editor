import { describe, expect, it, vi } from 'vitest'
import {
  BoxGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  Color,
  Raycaster,
  Vector3,
} from 'three'
import {
  createBirdsEyeAppearance,
  mixBirdsEyeColor,
} from '../../world/birdsEyeAppearance'
import { filterBirdsEyeIntersections } from '../../world/birdsEyePicking'
import { ghostMapDuringVoidMatDrag } from '../../world/voidMatDragGhosting'

describe("Bird's eye appearance", () => {
  it('mixes lower colors toward the table by one fixed amount', () => {
    const tableColor = new Color('#ffffff')
    const oneLevel = mixBirdsEyeColor(new Color('#00ff00'), tableColor, 0.45)
    const fiveLevels = mixBirdsEyeColor(new Color('#00ff00'), tableColor, 0.45)

    expect(oneLevel.equals(fiveLevels)).toBe(true)
    expect(oneLevel.g).toBeGreaterThan(oneLevel.r)
    expect(oneLevel.g).toBeGreaterThan(oneLevel.b)
    expect(oneLevel.r).toBeCloseTo(0.55)
    expect(oneLevel.g).toBeCloseTo(1)
  })

  it('keeps lower materials opaque and depth-writing while mixing final color', () => {
    const root = new Group()
    const original = new MeshBasicMaterial({ color: 'red' })
    const mesh = new Mesh(new BoxGeometry(), original)
    root.add(mesh)
    const manager = createBirdsEyeAppearance(
      root,
      0.45,
      false,
      true,
      new Color('#ffffff'),
    )
    const faded = mesh.material as MeshBasicMaterial
    const shader = {
      fragmentShader:
        '#include <opaque_fragment>\n#include <tonemapping_fragment>',
      uniforms: {},
    }

    expect(faded).not.toBe(original)
    expect(faded.opacity).toBe(1)
    expect(faded.transparent).toBe(false)
    expect(faded.depthWrite).toBe(true)
    faded.onBeforeCompile(shader as never, {} as never)
    expect(shader.fragmentShader).toContain(
      'gl_FragColor.a = 1.0;\ngl_FragColor.rgb = mix(vec3(1.00000, 1.00000, 1.00000), gl_FragColor.rgb, 0.45000)',
    )

    manager.dispose()
    expect(mesh.material).toBe(original)
  })

  it('keeps invisible touch padding from occluding lower tile artwork', () => {
    const root = new Group()
    const touchTarget = new Mesh(
      new BoxGeometry(),
      new MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    )
    root.add(touchTarget)
    const appearance = createBirdsEyeAppearance(
      root,
      0.45,
      false,
      true,
      new Color('#354139'),
    )

    expect(touchTarget.material.colorWrite).toBe(false)
    expect(touchTarget.material.depthWrite).toBe(false)
    appearance.dispose()
  })

  it('mixes after source shader color adjustments', () => {
    const root = new Group()
    const original = new MeshBasicMaterial()
    original.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\ngl_FragColor.rgb = vec3(0.0, 0.0, 1.0);',
      )
    }
    const mesh = new Mesh(new BoxGeometry(), original)
    root.add(mesh)
    const manager = createBirdsEyeAppearance(
      root,
      0.45,
      false,
      true,
      new Color('#ffffff'),
    )
    const shader = {
      fragmentShader:
        '#include <opaque_fragment>\n#include <tonemapping_fragment>',
      uniforms: {},
    }

    mesh.material.onBeforeCompile(shader as never, {} as never)
    expect(
      shader.fragmentShader.indexOf('gl_FragColor.rgb = vec3'),
    ).toBeLessThan(shader.fragmentShader.indexOf('gl_FragColor.rgb = mix'))

    manager.dispose()
  })

  it('uses private faded materials and restores shared originals', () => {
    const root = new Group()
    const original = new MeshBasicMaterial({ color: 'red', opacity: 0.8 })
    const onBeforeCompile = vi.fn()
    original.onBeforeCompile = onBeforeCompile
    const mesh = new Mesh(new BoxGeometry(), original)
    root.add(mesh)
    const manager = createBirdsEyeAppearance(root, 0.25)

    expect(mesh.material).not.toBe(original)
    expect(mesh.material.opacity).toBe(0.2)
    expect(mesh.material.transparent).toBe(true)
    expect(mesh.material.depthWrite).toBe(false)
    expect(mesh.material.onBeforeCompile).toBe(onBeforeCompile)
    expect(original.opacity).toBe(0.8)
    expect(original.transparent).toBe(false)
    original.color.set('blue')
    original.opacity = 0.4
    manager.refresh()
    expect(mesh.material.color.equals(original.color)).toBe(true)
    expect(mesh.material.opacity).toBe(0.1)
    const dispose = vi.spyOn(mesh.material, 'dispose')
    manager.dispose()
    expect(mesh.material).toBe(original)
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('keeps hit-test geometry raycastable without rendering or writing color or depth', () => {
    const root = new Group()
    const original = new MeshBasicMaterial()
    const mesh = new Mesh(new BoxGeometry(), original)
    const lineMaterial = new LineBasicMaterial()
    const line = new Line(new BoxGeometry(), lineMaterial)
    root.add(mesh)
    root.add(line)
    const manager = createBirdsEyeAppearance(root, 1, true)

    expect(mesh.material).not.toBe(original)
    expect(mesh.material.visible).toBe(false)
    expect(mesh.material.colorWrite).toBe(false)
    expect(mesh.material.depthWrite).toBe(false)
    expect(mesh.raycast).toBe(Mesh.prototype.raycast)
    expect(
      new Raycaster(
        new Vector3(0, 0, 2),
        new Vector3(0, 0, -1),
      ).intersectObject(mesh),
    ).toHaveLength(2)
    expect(line.material).not.toBe(lineMaterial)
    expect(line.material.visible).toBe(false)
    expect(line.raycast).toBe(Line.prototype.raycast)

    manager.dispose()
    expect(mesh.material).toBe(original)
    expect(line.material).toBe(lineMaterial)
  })

  it('handles later model mounts, replacements and removals', () => {
    const root = new Group()
    const manager = createBirdsEyeAppearance(root, 0.45)
    const original = new MeshBasicMaterial()
    const mesh = new Mesh(new BoxGeometry(), original)
    root.add(mesh)
    expect(mesh.material.opacity).toBe(0.45)
    const replacement = new MeshBasicMaterial({ opacity: 0.5 })
    mesh.material = replacement
    manager.refresh()
    expect(mesh.material.opacity).toBe(0.225)
    root.remove(mesh)
    expect(mesh.material).toBe(replacement)
    manager.dispose()
  })

  it('restores level opacity after the Void Mat drag ghost is removed', () => {
    const root = new Group()
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    root.add(mesh)
    const level = createBirdsEyeAppearance(root, 0.45)
    level.dispose()
    const restoreDrag = ghostMapDuringVoidMatDrag(root)
    expect(mesh.material.opacity).toBe(0.12)
    restoreDrag()
    const restoredLevel = createBirdsEyeAppearance(root, 0.45)
    expect(mesh.material.opacity).toBe(0.45)
    restoredLevel.dispose()
    expect(mesh.material.opacity).toBe(1)
  })

  it('only returns current-level hits and unclassified surfaces', () => {
    const makeHit = (visibility: string, distance: number) => {
      const group = new Group()
      group.userData.birdsEyeVisibility = visibility
      const object = new Group()
      group.add(object)
      return { object, distance, point: new Vector3() }
    }
    const ghost = makeHit('ghost', 1)
    const lower = makeHit('lower', 2)
    const current = makeHit('current', 3)
    const ground = { object: new Group(), distance: 4, point: new Vector3() }
    expect(
      filterBirdsEyeIntersections([ghost, lower, current, ground]),
    ).toEqual([current, ground])
  })

  it('keeps requested lower-level piece hits behind current-level hits', () => {
    const voidMarker = new Group()
    voidMarker.userData.birdsEyeVisibility = 'lower'
    voidMarker.userData.boardPieceUID = 'void-marker'
    const current = new Group()
    current.userData.birdsEyeVisibility = 'current'
    const hit = (object: Group, distance: number) => ({
      object,
      distance,
      point: new Vector3(),
    })
    const voidHit = hit(voidMarker, 1)
    const currentHit = hit(current, 2)

    expect(
      filterBirdsEyeIntersections(
        [voidHit, currentHit],
        true,
        new Set(['void-marker']),
      ),
    ).toEqual([currentHit, voidHit])
  })
})
