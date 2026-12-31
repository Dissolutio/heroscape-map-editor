export async function compressMapData(jsonData: string): Promise<Blob | null> {
  if (typeof CompressionStream === 'undefined') return null

  try {
    const encodedData = new TextEncoder().encode(jsonData)
    const stream = new Blob([encodedData]).stream()
    const compressedReadableStream = stream.pipeThrough(
      new CompressionStream('gzip'),
    )
    return await new Response(compressedReadableStream).blob()
  } catch {
    return null
  }
}
