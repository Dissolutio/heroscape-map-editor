import { genRandomMapName } from './genRandomMapName'
import { encodeFilename } from './map-utils'

export function getMapFilename(name: string | undefined, author?: string) {
  const encodedName = encodeFilename(name ?? '') || genRandomMapName()
  return `${encodedName}${author ? `_by_${encodeFilename(author)}` : ''}`
}
