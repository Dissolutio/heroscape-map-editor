export type ConflictContact = {
  cell: string
  bottom: number
  top: number
}

export type ReportConflict = (
  firstUID: string,
  secondUID: string | null,
  contact: ConflictContact,
) => void

export function hexConflictContact(
  { q, r, s }: { q: number; r: number; s: number },
  bottom: number,
  top = bottom + 1,
): ConflictContact {
  return { cell: `hex:${q},${r},${s}`, bottom, top }
}

export function intersectConflictContact(
  cell: ConflictContact,
  other: Pick<ConflictContact, 'bottom' | 'top'>,
): ConflictContact {
  return {
    cell: cell.cell,
    bottom: Math.max(cell.bottom, other.bottom),
    top: Math.min(cell.top, other.top),
  }
}
