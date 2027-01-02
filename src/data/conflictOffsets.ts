export type ConflictBounds = {
  uid: string
  x: number
  z: number
  radius: number
  bottom: number
  top: number
}

export type ConflictOffset = { x: number; y: number; z: number }

const GAP = 0.25

/** Place the focus and its peers in a deterministic order, keeping clear of
 * every footprint already placed. The bounds enclose each piece's footprint. */
export function getConflictOffsets(
  focus: ConflictBounds,
  others: readonly ConflictBounds[],
  touchesTable = false,
): Map<string, ConflictOffset> {
  const ordered = [...others].sort((a, b) => a.uid.localeCompare(b.uid))
  const offsets = new Map<string, ConflictOffset>()
  const root = {
    x: 0,
    y: touchesTable ? Math.max(0, -focus.bottom) + GAP : 0,
    z: 0,
  }
  offsets.set(focus.uid, root)
  const placed = [focus]
  ordered.forEach((piece, index) => {
    const dx = piece.x - focus.x
    const dz = piece.z - focus.z
    const distance = Math.hypot(dx, dz)
    const angle =
      distance > 0.001
        ? Math.atan2(dz, dx)
        : (index * Math.PI * 2) / ordered.length
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    let shift = 0
    // Each circle forbids one interval along the ray. Advance to the end of
    // any interval containing the candidate and check the intervals again.
    const intervals = placed
      .flatMap((other) => {
        const px = other.x - piece.x
        const pz = other.z - piece.z
        const projection = px * x + pz * z
        const perpendicular = px * z - pz * x
        const radius = piece.radius + other.radius + GAP
        if (Math.abs(perpendicular) >= radius) return []
        const reach = Math.sqrt(radius * radius - perpendicular * perpendicular)
        return [{ start: projection - reach, end: projection + reach }]
      })
      .sort((a, b) => a.start - b.start)
    for (const interval of intervals) {
      if (shift > interval.start && shift < interval.end) shift = interval.end
    }
    const nested =
      distance + Math.min(piece.radius, focus.radius) <=
      Math.max(piece.radius, focus.radius) + GAP
    const lift = nested ? Math.max(GAP, focus.top - piece.bottom + GAP) : 0
    const offset = { x: x * shift, y: lift, z: z * shift }
    offsets.set(piece.uid, offset)
    placed.push({ ...piece, x: piece.x + offset.x, z: piece.z + offset.z })
  })
  // Keep a two-piece spread centred at the collision.
  if (ordered.length === 1) {
    const other = offsets.get(ordered[0].uid)
    if (other) {
      root.x = -other.x / 2
      root.z = -other.z / 2
      other.x /= 2
      other.z /= 2
    }
  }
  return offsets
}
