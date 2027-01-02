/**
 * A move rebuilds the whole board, so every hex and piece comes back as a new
 * object. These hand back the previous object wherever its values did not
 * change, so that components comparing by identity skip it.
 */
import { isEqual } from 'lodash'
import type { BoardHexes, BoardPieces } from '../types'

function isSameShallow(a: object, b: object) {
  const keys = Object.keys(a) as (keyof typeof a)[]
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && Object.is(a[key], b[key]))
  )
}

export function keepUnchangedHexes(
  previous: BoardHexes,
  next: BoardHexes,
): BoardHexes {
  const result: BoardHexes = {}
  for (const id in next) {
    const before = previous[id]
    result[id] = before && isSameShallow(before, next[id]) ? before : next[id]
  }
  return result
}

export function keepUnchangedPieces(
  previous: BoardPieces,
  next: BoardPieces,
): BoardPieces {
  const previousByUID = new Map(previous.map((piece) => [piece.uid, piece]))
  return next.map((piece) => {
    const before = previousByUID.get(piece.uid)
    return before && isEqual(before, piece) ? before : piece
  })
}

/** For the uid lists: the previous array when it lists the same uids. */
export function keepUnchangedList(previous: string[], next: string[]) {
  return previous.length === next.length &&
    previous.every((value, index) => value === next[index])
    ? previous
    : next
}
