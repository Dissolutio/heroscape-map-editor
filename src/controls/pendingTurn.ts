/** The board stays committed while a turn is presented. No renderer dependencies. */
export type PendingTurn = {
  steps: number
  isCurrent: () => boolean
  commit: () => void
}
let pending: PendingTurn | undefined
let committing = false
const boundaries = new Set<() => void>()
const cancellations = new Set<() => void>()

export function getPendingTurn() {
  if (pending && !pending.isCurrent()) cancelPendingTurn()
  return pending
}

export function setPendingTurn(turn: PendingTurn) {
  pending = turn
}

export function isCommittingTurn() {
  return committing
}

export function cancelPendingTurn() {
  pending = undefined
  for (const cancel of cancellations) cancel()
  for (const listener of boundaries) listener()
}

export function onTurnCancelled(cancel: () => void) {
  cancellations.add(cancel)
  return () => {
    cancellations.delete(cancel)
  }
}

export function onTurnBoundary(listener: () => void) {
  boundaries.add(listener)
  return () => {
    boundaries.delete(listener)
  }
}

/** Clear before calling user code: store subscribers may reenter this function. */
export function commitPendingTurn() {
  if (committing) return
  const turn = getPendingTurn()
  pending = undefined
  if (!turn) return
  committing = true
  try {
    turn.commit()
  } finally {
    committing = false
  }
}

/** Every command that consumes the board uses this same boundary. */
export function finishPendingTurn({ preserveUndoGroup = false } = {}) {
  if (committing) return
  commitPendingTurn()
  if (!preserveUndoGroup) for (const listener of boundaries) listener()
}
