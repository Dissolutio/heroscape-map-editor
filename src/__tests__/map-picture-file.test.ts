import { describe, expect, it } from 'vitest'
import {
  getMapPictureFilename,
  resolveMapPictureFormat,
} from '../layout/mapPictureFile'

describe('map picture files', () => {
  it('always downloads transparent pictures as PNG', () => {
    expect(resolveMapPictureFormat(true, 'jpg')).toBe('png')
    expect(resolveMapPictureFormat(false, 'jpg')).toBe('jpg')
  })

  it('uses a safe map name for the download', () => {
    expect(getMapPictureFilename('  My/Map?  ', 'png')).toBe('My-Map-.png')
    expect(getMapPictureFilename('..', 'jpg')).toBe('Map.jpg')
  })
})
