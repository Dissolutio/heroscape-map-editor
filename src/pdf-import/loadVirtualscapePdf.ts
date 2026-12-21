import { GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import buildupVSFileMap, { trimVirtualscapeMap } from '../data/buildupMap'
import { readVirtualscapePdf } from './readVirtualscapePdf'

// Tells authors and readers the map came from a PDF and should be checked.
export const PDF_CONVERSION_NOTE =
  'Converted from a VirtualScape PDF. Check it against the original.'

export async function loadVirtualscapePdf(file: File) {
  GlobalWorkerOptions.workerSrc = workerUrl
  const {
    tiles,
    name,
    author,
    notes,
    ambiguous,
    unexplained,
    droppedStartOverlays,
  } = await readVirtualscapePdf(
    new Uint8Array(await file.arrayBuffer()),
    file.name,
  )
  const loadedMap = trimVirtualscapeMap(
    buildupVSFileMap(
      tiles,
      name,
      author,
      [PDF_CONVERSION_NOTE, notes].filter(Boolean).join('\n'),
    ),
  )
  if (!loadedMap.boardPieces.length) {
    throw new Error('This PDF did not produce a supported map.')
  }
  return { loadedMap, ambiguous, unexplained, droppedStartOverlays }
}
