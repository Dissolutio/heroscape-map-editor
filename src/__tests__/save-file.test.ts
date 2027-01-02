import { beforeEach, describe, expect, it, vi } from 'vitest'

const { enqueueSnackbar, save, writeFile } = vi.hoisted(() => ({
  enqueueSnackbar: vi.fn(),
  save: vi.fn(),
  writeFile: vi.fn(),
}))
vi.mock('notistack', () => ({ enqueueSnackbar }))
vi.mock('../platform', () => ({ isDesktop: true }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ save }))
vi.mock('@tauri-apps/plugin-fs', () => ({ writeFile }))
vi.mock('@tauri-apps/api/path', () => ({
  downloadDir: async () => {
    throw new Error('No downloads folder')
  },
  homeDir: async () => '/home/me',
  join: async (...parts: string[]) => parts.join('/'),
}))

import { saveFile } from '../utils/saveFile'

describe('saving a file in the desktop app', () => {
  beforeEach(() => vi.resetAllMocks())

  it('asks where, and writes the whole file there', async () => {
    save.mockResolvedValue('/home/me/Maps/mine.json')
    expect(await saveFile('A/B: map.json', new Blob(['{}']))).toBe(true)
    expect(save).toHaveBeenCalledWith({
      defaultPath: '/home/me/A-B- map.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    expect(writeFile).toHaveBeenCalledWith(
      '/home/me/Maps/mine.json',
      new TextEncoder().encode('{}'),
    )
    expect(enqueueSnackbar.mock.calls[0][0]).toBe('Saved mine.json')
  })

  it('writes and says nothing when the user closes the window', async () => {
    save.mockResolvedValue(null)
    expect(await saveFile('map.json', new Blob(['{}']))).toBe(false)
    expect(writeFile).not.toHaveBeenCalled()
    expect(enqueueSnackbar).not.toHaveBeenCalled()
  })

  it('says so when the file could not be written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    save.mockResolvedValue('/media/full/map.json')
    writeFile.mockRejectedValue('no space left')
    expect(await saveFile('map.json', new Blob(['{}']))).toBe(false)
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      'Could not save the file: no space left',
      { variant: 'error' },
    )
  })
})
