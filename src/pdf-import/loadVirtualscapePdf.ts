import { GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import buildupVSFileMap, { trimVirtualscapeMap } from '../data/buildupMap'
import { readVirtualscapePdf } from './readVirtualscapePdf'

export async function loadVirtualscapePdf(file: File) {
  GlobalWorkerOptions.workerSrc = workerUrl
  const { tiles, name, author, notes, ambiguous, unexplained } =
    await readVirtualscapePdf(
      new Uint8Array(await file.arrayBuffer()),
      file.name,
    )
  const loadedMap = trimVirtualscapeMap(
    buildupVSFileMap(tiles, name, author, notes),
  )
  if (!loadedMap.boardPieces.length) {
    throw new Error('This PDF did not produce a supported map.')
  }
  return { loadedMap, ambiguous, unexplained }
}
