import CameraControls from 'camera-controls'
import * as THREE from 'three'
import { OrthographicCamera, Vector3 } from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { zoomToMap } from '../../../utils/camera-utils'
import {
  applyCameraPose,
  BIRDS_EYE_UP,
  birdsEyePosition,
} from '../../../world/camera/birdsEyePose'

describe("Bird's eye camera pose", () => {
  beforeAll(() => {
    vi.stubGlobal(
      'DOMRect',
      class {
        constructor(
          public x = 0,
          public y = 0,
          public width = 0,
          public height = 0,
        ) {}
      },
    )
    CameraControls.install({ THREE })
  })

  afterAll(() => vi.unstubAllGlobals())

  it('updates the rendered camera while controls are locked', () => {
    const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 200)
    camera.position.set(12, 20, 15)
    const controls = new CameraControls(camera)
    controls.enabled = false
    const target = new Vector3(-12, 3, -9)
    camera.up.set(...BIRDS_EYE_UP)
    controls.updateCameraUp()

    applyCameraPose(controls, birdsEyePosition(target), target, 2)

    expect(controls.enabled).toBe(false)
    expect(camera.position.x).toBeCloseTo(target.x)
    expect(camera.position.y).toBeCloseTo(target.y + 60)
    expect(camera.position.z).toBeCloseTo(target.z)
    expect(camera.zoom).toBe(2)
    camera.updateMatrixWorld()
    const north = target
      .clone()
      .add(new Vector3(0, 0, -1))
      .project(camera)
    expect(north.y).toBeGreaterThan(0)
  })

  it('looks straight down with north up at signed map coordinates', () => {
    const target = new Vector3(-12, 3, -9)
    const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 100)
    camera.up.set(...BIRDS_EYE_UP)
    camera.position.copy(birdsEyePosition(target))
    camera.lookAt(target)
    camera.updateMatrixWorld()
    const center = target.clone().project(camera)
    const north = target
      .clone()
      .add(new Vector3(0, 0, -1))
      .project(camera)
    const east = target
      .clone()
      .add(new Vector3(1, 0, 0))
      .project(camera)
    expect(center.x).toBeCloseTo(0)
    expect(center.y).toBeCloseTo(0)
    expect(north.y).toBeGreaterThan(center.y)
    expect(east.x).toBeGreaterThan(center.x)
    expect(camera.position.x).toBe(target.x)
    expect(camera.position.z).toBe(target.z)
  })

  it('frames the map immediately when Bird’s eye controls are locked', () => {
    const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 200)
    camera.position.set(0, 20, 10)
    const controls = new CameraControls(camera)
    camera.up.set(...BIRDS_EYE_UP)
    controls.updateCameraUp()
    applyCameraPose(controls, birdsEyePosition(new Vector3()), new Vector3())
    controls.enabled = false
    const group = new THREE.Group()
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4))
    mesh.position.set(30, 0, -20)
    group.add(mesh)

    zoomToMap({ current: group }, { current: controls }, 4, 4, true)

    expect(controls.enabled).toBe(false)
    expect(camera.position.x).toBeCloseTo(30)
    expect(camera.position.z).toBeCloseTo(-20)
    expect(camera.zoom).toBeGreaterThan(1)
  })
})
