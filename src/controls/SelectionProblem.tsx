import { useMemo } from 'react'
import { MdVerticalAlignBottom } from 'react-icons/md'
import { includeCastleBaseWallPairs } from '../data/castleBaseWallPairing'
import { type DropFix, getDropFix } from '../data/dropFix'
import { includeFortressBannerPairs } from '../data/fortressBanner'
import type { PlacementPreviewProblem } from '../data/placementPreview'
import useBoundStore from '../store/store'
import {
  getConflictPeerNames,
  openConflictInspection,
} from '../world/conflictInspection'

/** What a tap on the selection's problem can do: inspect it, or drop the piece. */
export function useSelectionFix() {
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const hexMap = useBoundStore((s) => s.hexMap)
  const conflictedPieceUIDs = useBoundStore((s) => s.conflictedPieceUIDs)
  const unsupportedPieceUIDs = useBoundStore((s) => s.unsupportedPieceUIDs)
  const followLand = useBoundStore((s) => s.isOverlayPiecesFollowLand)
  const conflictedUID = [...selectedPieceIDs]
    .reverse()
    .find((uid) => conflictedPieceUIDs.includes(uid))
  const dropFix = useMemo(() => {
    // Only for one piece, and not for the pairs that move together
    const moving = includeFortressBannerPairs(
      includeCastleBaseWallPairs(
        boardPieces.filter(({ uid }) => selectedPieceIDs.includes(uid)),
        boardPieces,
      ),
      boardPieces,
    )
    if (moving.length !== 1) return null
    return getDropFix(
      {
        boardHexes,
        boardPieces,
        hexMap,
        setsUsed: hexMap.setsUsed,
        conflictedPieceUIDs,
      },
      moving[0],
      unsupportedPieceUIDs,
      followLand,
    )
  }, [
    boardHexes,
    boardPieces,
    conflictedPieceUIDs,
    followLand,
    hexMap,
    selectedPieceIDs,
    unsupportedPieceUIDs,
  ])
  return { conflictedUID, dropFix }
}

function applyDropFix({ moves, level }: DropFix) {
  const state = useBoundStore.getState()
  const isBirdsEye = state.cameraMode === 'birdsEye'
  state.movePieces({ moves, keepMovedOverlaysAtRequestedLevel: isBirdsEye })
  // Keep the piece in view, as the Down button does
  if (isBirdsEye) useBoundStore.getState().toggleViewingLevel(level)
}

/**
 * Why a selection is red or amber, the same wherever it is shown. A conflict
 * opens the view that slides the pieces apart; a floating piece that only has to
 * come down offers that.
 */
export function SelectionProblem({
  problem,
  conflictedUID,
  dropFix,
  isCount = false,
}: {
  problem: PlacementPreviewProblem
  /** The piece to inspect; none while a drag is showing its own problem. */
  conflictedUID?: string
  dropFix?: DropFix | null
  /** Keep a text like "2 conflicted" instead of naming the other pieces. */
  isCount?: boolean
}) {
  if (conflictedUID) {
    const peers = isCount ? [] : getConflictPeerNames(conflictedUID)
    const label = peers.length
      ? `Conflicted: ${peers.join(', ')}`
      : problem.text
    return (
      <button
        type="button"
        className="build-toolbox-conflicted build-toolbox-conflict-button"
        aria-label={`Inspect conflict. ${label}`}
        data-conflict-inspection-button=""
        onClick={() => openConflictInspection(conflictedUID)}
      >
        {label}
      </button>
    )
  }
  const text = (
    <span
      className={
        problem.kind === 'unsupported'
          ? 'build-toolbox-unsupported'
          : 'build-toolbox-conflicted'
      }
    >
      {problem.text}
    </span>
  )
  if (!dropFix) return text
  return (
    <button
      type="button"
      className="build-toolbox-drop-fix"
      title={problem.text}
      aria-label={`Drop to level ${dropFix.level}. ${problem.text}`}
      onClick={() => applyDropFix(dropFix)}
    >
      <span className="build-toolbox-unsupported">Unsupported</span>
      <span className="build-toolbox-drop-label">
        <MdVerticalAlignBottom aria-hidden="true" />
        Drop to level {dropFix.level}
      </span>
    </button>
  )
}
