import { describe, expect, it, vi } from 'vitest'
import {
  BoxGeometry,
  type Color,
  Group,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  type Vector4,
  type WebGLRenderer,
} from 'three'
import {
  createBoxSelectionRenderResources,
  disposeBoxSelectionRenderResources,
  renderVisiblePieceUIDsInRectangle,
} from '../../world/boxSelectionRendering'

describe('box-selection ID rendering', () => {
  it('hides presentation objects and restores their visibility after errors', () => {
    const scene = new Scene()
    const group = new Group()
    group.userData.boxSelectionIgnore = true
    const visual = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    group.add(visual)
    const marks = new LineSegments()
    marks.userData.boxSelectionIgnore = true
    const hidden = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    hidden.userData.boxSelectionIgnore = true
    hidden.visible = false
    const piece = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    piece.userData.boardPieceUID = 'piece'
    const originalMaterial = piece.material
    scene.add(group, marks, hidden, piece)

    const render = vi.fn(() => {
      expect(group.visible).toBe(false)
      expect(visual.visible).toBe(false)
      expect(marks.visible).toBe(false)
      expect(hidden.visible).toBe(false)
      expect(piece.visible).toBe(true)
      throw new Error('render failed')
    })
    const renderer = {
      domElement: { width: 100, height: 100 },
      getRenderTarget: () => null,
      getViewport: (value: Vector4) => value.set(0, 0, 100, 100),
      getScissor: (value: Vector4) => value.set(0, 0, 100, 100),
      getScissorTest: () => false,
      getClearColor: (value: Color) => value.set(0),
      getClearAlpha: () => 1,
      autoClear: true,
      shadowMap: { autoUpdate: true },
      setRenderTarget: vi.fn(),
      setViewport: vi.fn(),
      setScissor: vi.fn(),
      setScissorTest: vi.fn(),
      setClearColor: vi.fn(),
      clear: vi.fn(),
      render,
    } as unknown as WebGLRenderer
    const resources = createBoxSelectionRenderResources()
    expect(() =>
      renderVisiblePieceUIDsInRectangle(
        renderer,
        scene,
        new PerspectiveCamera(),
        { width: 100, height: 100 } as DOMRect,
        { left: 0, top: 0, right: 100, bottom: 100 },
        new Set(['piece']),
        resources,
      ),
    ).toThrow('render failed')
    expect(render).toHaveBeenCalledOnce()
    expect(group.visible).toBe(true)
    expect(visual.visible).toBe(true)
    expect(marks.visible).toBe(true)
    expect(hidden.visible).toBe(false)
    expect(piece.material).toBe(originalMaterial)
    disposeBoxSelectionRenderResources(resources)
  })
})
