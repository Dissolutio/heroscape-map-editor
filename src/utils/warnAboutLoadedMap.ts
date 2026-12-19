import type { ProviderContext } from 'notistack'
import type { JsonMapLoadResult } from '../data/buildupMap'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import { getFluidStackWarning, getTallestFluidStack } from './fluidStacks'
import { getDroppedPiecesWarning } from './map-utils'

type EnqueueSnackbar = ProviderContext['enqueueSnackbar']

/**
 * The warnings shown after a map loads: pieces this version did not
 * recognize (dropped), unsupported pieces, and tall fluid stacks.
 */
export function warnAboutLoadedMap(
  enqueueSnackbar: EnqueueSnackbar,
  map: JsonMapLoadResult,
  enqueueImportantSnackbar: EnqueueSnackbar = enqueueSnackbar,
) {
  if (map.mergedSeatedBaseCount > 0) {
    enqueueSnackbar({
      message: `Merged ${map.mergedSeatedBaseCount} hand-placed bases into the outcrops, glaciers or hives sitting on them.`,
      variant: 'info',
    })
  }
  const droppedMessage = getDroppedPiecesWarning(map.droppedPieces)
  if (droppedMessage) {
    console.warn('Dropped pieces on load', map.droppedPieces)
    enqueueImportantSnackbar({
      message: droppedMessage,
      variant: 'warning',
    })
  }
  if (map.droppedObjectiveMarkers?.length) {
    enqueueImportantSnackbar({
      message: `Skipped ${map.droppedObjectiveMarkers.length} objective marker${map.droppedObjectiveMarkers.length === 1 ? '' : 's'} too far from the map.`,
      variant: 'warning',
    })
  }
  const unsupportedCount = getUnsupportedPieceUIDs(map).length
  if (unsupportedCount > 0) {
    enqueueImportantSnackbar({
      message: `${unsupportedCount} piece${unsupportedCount === 1 ? '' : 's'} ${unsupportedCount === 1 ? "isn't" : "aren't"} held up. ${unsupportedCount === 1 ? "It's" : "They're"} marked in amber.`,
      variant: 'warning',
    })
  }
  warnIfTallFluidStack(enqueueSnackbar, getTallestFluidStack(map.boardHexes))
}

/** One warning if a straight run of stacked fluid tiles is too tall. */
export function warnIfTallFluidStack(
  enqueueSnackbar: EnqueueSnackbar,
  runLength: number,
) {
  const message = getFluidStackWarning(runLength)
  if (!message) return
  enqueueSnackbar({ message, variant: 'warning' })
}
