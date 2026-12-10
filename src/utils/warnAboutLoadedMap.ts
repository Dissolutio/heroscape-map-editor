import { Button } from '@/components/ui/button'
import {
  type ProviderContext,
  type SnackbarKey,
  closeSnackbar,
} from 'notistack'
import { createElement } from 'react'
import type { JsonMapLoadResult } from '../data/buildupMap'
import { getFluidStackWarning, getTallestFluidStack } from './fluidStacks'
import { getDroppedPiecesWarning } from './map-utils'

type EnqueueSnackbar = ProviderContext['enqueueSnackbar']

/**
 * The warnings shown after a map loads: pieces this version did not
 * recognize (dropped), and fluid stacks taller than the tiles really line up.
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
