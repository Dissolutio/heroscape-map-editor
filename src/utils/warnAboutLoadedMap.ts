import { Button } from '@/components/ui/button'
import { type ProviderContext, closeSnackbar } from 'notistack'
import type { JsonMapLoadResult } from '../data/buildupMap'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import { getFluidStackWarning, getTallestFluidStack } from './fluidStacks'
import { getDroppedPiecesWarning } from './map-utils'
import { notifyMustRead } from './notifyMustRead'

type EnqueueSnackbar = ProviderContext['enqueueSnackbar']

/**
 * The warnings shown after a map loads: pieces this version did not
 * recognize (dropped), unsupported pieces, and tall fluid stacks.
 */
export function warnAboutLoadedMap(
  enqueueSnackbar: EnqueueSnackbar,
  map: JsonMapLoadResult,
  dismissSnackbar?: ProviderContext['closeSnackbar'],
) {
  const summaryMessages: string[] = []
  let hasMustReadContent = false
  if (map.dimensionsAdjusted) {
    const close = dismissSnackbar ?? closeSnackbar
    if (typeof close === 'function') close('map-dimensions-adjusted')
    summaryMessages.push(
      'Hexoscape has adjusted your map dimensions to fit all pieces',
    )
    hasMustReadContent = true
  }
  if (map.mergedSeatedBaseCount > 0) {
    summaryMessages.push(
      `Merged ${map.mergedSeatedBaseCount} hand-placed bases into the outcrops, glaciers or hives sitting on them.`,
    )
    hasMustReadContent = true
  }
  const droppedMessage = getDroppedPiecesWarning(map.droppedPieces)
  if (droppedMessage) {
    console.warn('Dropped pieces on load', map.droppedPieces)
    summaryMessages.push(droppedMessage)
    hasMustReadContent = true
  }
  if (map.droppedObjectiveMarkers?.length) {
    summaryMessages.push(
      map.hexMap.shape === 'infinite'
        ? `Skipped ${map.droppedObjectiveMarkers.length} objective marker${map.droppedObjectiveMarkers.length === 1 ? '' : 's'} beyond the safe coordinate limit for infinite maps.`
        : `Skipped ${map.droppedObjectiveMarkers.length} objective marker${map.droppedObjectiveMarkers.length === 1 ? '' : 's'} too far from the map.`,
    )
    hasMustReadContent = true
  }
  const unsupportedCount = getUnsupportedPieceUIDs(map).length
  if (unsupportedCount > 0) {
    summaryMessages.push(
      `${unsupportedCount} piece${unsupportedCount === 1 ? '' : 's'} ${unsupportedCount === 1 ? "isn't" : "aren't"} held up. ${unsupportedCount === 1 ? "It's" : "They're"} marked in amber.`,
    )
  }
  const fluidStackMessage = getFluidStackWarning(
    getTallestFluidStack(map.boardHexes),
  )
  if (fluidStackMessage) {
    summaryMessages.push(fluidStackMessage)
  }
  if (summaryMessages.length) {
    const message = summaryMessages.join(' ')
    if (hasMustReadContent) {
      notifyMustRead(enqueueSnackbar, message, 'warning', 'map-load-summary')
    } else {
      enqueueSnackbar(message, {
        variant: 'info',
        autoHideDuration: 10000,
      })
    }
  }
}

/** One warning if a straight run of stacked fluid tiles is too tall. */
export function warnIfTallFluidStack(
  enqueueSnackbar: EnqueueSnackbar,
  runLength: number,
) {
  const message = getFluidStackWarning(runLength)
  if (!message) return
  enqueueSnackbar(message, { variant: 'warning', autoHideDuration: 10000 })
}
