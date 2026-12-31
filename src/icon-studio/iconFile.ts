/** 64 CSS pixels on a phone with a pixel ratio of 3. */
export const ICON_SIZE = 192
const MAX_BYTES = 8 * 1024
/** Finely detailed plants need a lower quality to stay under the limit. */
const QUALITIES = [0.75, 0.65, 0.55, 0.45, 0.35, 0.25, 0.15, 0.05]

/** The exact file the build writes for this picture. */
export async function encodeIcon(image: ImageData): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  canvas.getContext('2d')?.putImageData(image, 0, 0)
  let blob: Blob | null = null
  for (const quality of QUALITIES) {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality),
    )
    if (blob && blob.size <= MAX_BYTES) break
  }
  if (!blob) throw new Error('The browser could not encode the picture')
  if (blob.size > MAX_BYTES)
    throw new Error('The picture could not be encoded within 8 KB')
  return blob
}

export async function blobToBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
}
