import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  clearModel: vi.fn(),
  clearTexture: vi.fn(),
  capture: vi.fn(),
  notify: vi.fn(),
}))
vi.mock('@react-three/drei', () => ({
  useGLTF: { clear: mocks.clearModel },
  useTexture: { clear: mocks.clearTexture },
}))
vi.mock('@sentry/react', () => ({ captureException: mocks.capture }))
vi.mock('../utils/notifyMustRead', () => ({ notifyMustRead: mocks.notify }))

import {
  getFailedModelUrl,
  modelLoadMessage,
  reportModelLoadFailure,
  useModelLoadAttempt,
} from '../world/modelLoadFailures'

const failure = (url: string) =>
  new Error(`Could not load ${url}: Failed to fetch`)

describe('a 3D model that fails to download', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
  })

  it('is told apart from other errors', () => {
    expect(getFailedModelUrl(failure('/road-wall-textured.glb'))).toBe(
      '/road-wall-textured.glb',
    )
    expect(
      getFailedModelUrl(new Error('Could not load /a.webp: undefined')),
    ).toBe('/a.webp')
    expect(getFailedModelUrl(new TypeError('x is not a function'))).toBe(
      undefined,
    )
    expect(getFailedModelUrl(null)).toBe(undefined)
  })

  it('is named in the notice', () => {
    expect(modelLoadMessage(['A'])).toBe('Could not load the 3D model for A.')
    expect(modelLoadMessage(['A', 'B'])).toBe(
      'Could not load the 3D models for A and B.',
    )
    expect(modelLoadMessage(['A', 'B', 'C', 'D', 'E'])).toBe(
      'Could not load the 3D models for A, B, C and 2 more.',
    )
  })

  it('gives one notice and one error report, and can be tried again', () => {
    reportModelLoadFailure(failure('/subterrain_1.glb'), 'One')
    reportModelLoadFailure(failure('/subterrain_1.glb'), 'One')
    reportModelLoadFailure(failure('/subterrain_2.glb'), 'Two')
    vi.runAllTimers()
    expect(mocks.capture).toHaveBeenCalledTimes(2)
    expect(mocks.notify).toHaveBeenCalledOnce()
    const [, message, , , options] = mocks.notify.mock.calls[0]
    expect(message).toBe('Could not load the 3D models for One and Two.')

    const { attempt } = useModelLoadAttempt.getState()
    options.action.onClick()
    expect(mocks.clearModel.mock.calls).toEqual([
      ['/subterrain_1.glb'],
      ['/subterrain_2.glb'],
    ])
    expect(useModelLoadAttempt.getState().attempt).toBe(attempt + 1)

    // Still offline: a new notice, but not a second report of the same file.
    reportModelLoadFailure(failure('/subterrain_1.glb'), 'One')
    vi.runAllTimers()
    expect(mocks.notify.mock.calls[1][1]).toBe(
      'Could not load the 3D model for One.',
    )
    expect(mocks.capture).toHaveBeenCalledTimes(2)
  })
})
