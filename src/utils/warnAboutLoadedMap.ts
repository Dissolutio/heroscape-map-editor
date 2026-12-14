import { Button } from '@/components/ui/button'
import {
  type ProviderContext,
  type SnackbarKey,
  closeSnackbar,
} from 'notistack'
import { createElement } from 'react'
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
    enqueueSnackbar({
      message: droppedMessage,
      variant: 'warning',
      autoHideDuration: 10000,
    })
  }
  if (map.droppedObjectiveMarkers?.length) {
    enqueueSnackbar({
      message: `Skipped ${map.droppedObjectiveMarkers.length} objective marker${map.droppedObjectiveMarkers.length === 1 ? '' : 's'} too far from the map.`,
      variant: 'warning',
      autoHideDuration: 10000,
    })
  }
  const unsupportedCount = getUnsupportedPieceUIDs(map).length
  if (unsupportedCount > 0) {
    enqueueSnackbar({
      message: `${unsupportedCount} piece${unsupportedCount === 1 ? '' : 's'} ${unsupportedCount === 1 ? "isn't" : "aren't"} held up. ${unsupportedCount === 1 ? "It's" : "They're"} marked in amber.`,
      variant: 'warning',
      autoHideDuration: 10000,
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
  enqueueSnackbar({
    message,
    variant: 'warning',
    action: (snackbarId: SnackbarKey) =>
      createElement(
        Button,
        { onClick: () => closeSnackbar(snackbarId) },
        'Dismiss',
      ),
    autoHideDuration: null,
  })
}
