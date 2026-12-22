import { describe, expect, it, vi } from 'vitest'
import {
  BoxGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three'
import { createBirdsEyeAppearance } from '../../world/birdsEyeAppearance'
import { filterBirdsEyeIntersections } from '../../world/birdsEyePicking'
import { ghostMapDuringVoidMatDrag } from '../../world/voidMatDragGhosting'

describe("Bird's eye appearance", () => {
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

  it('ignores higher ghosts and prioritizes the current level over lower hits', () => {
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
    ).toEqual([current, lower, ground])
  })
})
