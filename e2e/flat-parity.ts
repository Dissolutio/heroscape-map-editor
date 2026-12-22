import { PNG } from 'pngjs'

export const FLAT_PARITY_BACKGROUND = [17, 31, 47]
export const FLAT_PARITY_TOLERANCE = 0.06

const nearbyMatch = (source: PNG, other: PNG, x: number, y: number) => {
  const offset = (y * source.width + x) * 4
  for (let channel = 0; channel < 3; channel += 1) {
    let min = 255
    let max = 0
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = Math.min(Math.max(x + dx, 0), other.width - 1)
        const ny = Math.min(Math.max(y + dy, 0), other.height - 1)
        const value = other.data[(ny * other.width + nx) * 4 + channel]
        min = Math.min(min, value)
        max = Math.max(max, value)
      }
    }
    const value = source.data[offset + channel]
    if (value < min - 16 || value > max + 16) return false
  }
  return true
}

export const changedPixelRatio = (before: PNG, after: PNG) => {
  let artworkPixels = 0
  let changedPixels = 0
  for (let y = 0; y < before.height; y += 1) {
    for (let x = 0; x < before.width; x += 1) {
      const offset = (y * before.width + x) * 4
      const isArtwork = [before, after].some((image) =>
        [0, 1, 2].some(
          (channel) =>
            Math.abs(
              image.data[offset + channel] - FLAT_PARITY_BACKGROUND[channel],
            ) > 16,
        ),
      )
      if (!isArtwork) continue
      artworkPixels += 1
      if (
        !nearbyMatch(before, after, x, y) ||
        !nearbyMatch(after, before, x, y)
      ) {
        changedPixels += 1
      }
    }
  }
  return artworkPixels === 0 ? 0 : changedPixels / artworkPixels
}
