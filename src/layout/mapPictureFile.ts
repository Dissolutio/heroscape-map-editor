export type MapPictureFormat = 'jpg' | 'png'

export function resolveMapPictureFormat(
  transparent: boolean,
  selected: MapPictureFormat,
): MapPictureFormat {
  return transparent ? 'png' : selected
}

export function getMapPictureFilename(
  mapName: string,
  format: MapPictureFormat,
) {
  const name = [...mapName.trim()]
    .map((character) => {
      const code = character.charCodeAt(0)
      return /[\\/:*?"<>|]/.test(character) || code < 32 ? '-' : character
    })
    .join('')
  const safeName = name && name !== '.' && name !== '..' ? name : 'Map'
  return `${safeName}.${format}`
}
