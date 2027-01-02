import { describe, expect, it } from 'vitest'
import { getViewMode } from '../controls/viewMode'

describe('view mode', () => {
  it.each([
    { cameraMode: 'free', isPdfOpen: false, expected: '3d' },
    { cameraMode: 'birdsEye', isPdfOpen: false, expected: '2d' },
    { cameraMode: 'free', isPdfOpen: true, expected: 'pdf' },
    { cameraMode: 'birdsEye', isPdfOpen: true, expected: 'pdf' },
  ] as const)(
    'selects $expected when cameraMode=$cameraMode and isPdfOpen=$isPdfOpen',
    ({ cameraMode, isPdfOpen, expected }) => {
      expect(getViewMode(cameraMode, isPdfOpen)).toBe(expected)
    },
  )
})
