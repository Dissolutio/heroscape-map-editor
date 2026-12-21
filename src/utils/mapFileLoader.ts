export type MapFileLoader = 'json' | 'gzip' | 'virtualscape' | 'pdf'

export function getMapFileLoader(
  files: readonly Pick<File, 'name'>[],
): MapFileLoader | null {
  if (files.length !== 1) return null

  const extension = files[0].name.match(/\.([^.]+)$/)?.[1].toLowerCase()
  switch (extension) {
    case 'json':
      return 'json'
    case 'gz':
      return 'gzip'
    case 'hsc':
      return 'virtualscape'
    case 'pdf':
      return 'pdf'
    default:
      return null
  }
}
