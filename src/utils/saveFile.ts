import { enqueueSnackbar } from 'notistack'
import { isDesktop } from '../platform'

/**
 * Gives the user a file. Every download in the app goes through here: the
 * desktop app's web view ignores a click on a download link, without an error,
 * so there the user gets the system's own "Save as" window.
 *
 * Returns whether there is a file now: closing that window is no failure. What
 * goes wrong while saving is reported here.
 */
export async function saveFile(filename: string, blob: Blob) {
  if (isDesktop) return saveWithDialog(filename, blob)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  // Later, because Safari may not have started reading it
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}

async function saveWithDialog(filename: string, blob: Blob) {
  try {
    const [{ downloadDir, homeDir, join }, { save }, { writeFile }] =
      await Promise.all([
        import('@tauri-apps/api/path'),
        import('@tauri-apps/plugin-dialog'),
        import('@tauri-apps/plugin-fs'),
      ])
    const name = toSafeFilename(filename)
    const extension = name.slice(name.lastIndexOf('.') + 1)
    const path = await save({
      // Not every Linux system has a downloads folder
      defaultPath: await join(await downloadDir().catch(homeDir), name),
      filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
    })
    if (!path) return false
    await writeFile(path, new Uint8Array(await blob.arrayBuffer()))
    enqueueSnackbar(`Saved ${path.split(/[\\/]/).pop()}`, {
      variant: 'success',
    })
    return true
  } catch (error) {
    console.error('Could not save the file', error)
    enqueueSnackbar(
      `Could not save the file: ${error instanceof Error ? error.message : String(error)}`,
      { variant: 'error' },
    )
    return false
  }
}

/** Without what Windows, Mac or Linux don't allow in a file's name. */
export function toSafeFilename(filename: string) {
  return [...filename]
    .map((character) =>
      '\\/:*?"<>|'.includes(character) || character.charCodeAt(0) < 32
        ? '-'
        : character,
    )
    .join('')
}
