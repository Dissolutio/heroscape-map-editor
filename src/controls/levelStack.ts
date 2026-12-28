/** Keep the stack compact even for very tall maps, retaining both ends. */
export function getLevelStack(levels: number[], limit = 12): number[] {
  if (limit <= 0) return []
  if (levels.length <= limit) return levels
  if (limit === 1) return [levels[levels.length - 1]]
  return Array.from(
    { length: limit },
    (_, i) => levels[Math.round((i * (levels.length - 1)) / (limit - 1))],
  )
}

/** Shares of the control's width. The empty level above the map is widest. */
const WIDEST_PIECE_BAR = 0.85
const EMPTIEST_BAR_SHARE = 0.4

/** Square root, so that quiet levels don't all look empty. */
export function getLevelBarWidth(count: number, fullest: number): number {
  const fill = fullest > 0 ? Math.sqrt(Math.min(count / fullest, 1)) : 0
  return (
    WIDEST_PIECE_BAR * (EMPTIEST_BAR_SHARE + (1 - EMPTIEST_BAR_SHARE) * fill)
  )
}

/**
 * One bar for each level of the stack. A piece on a level the stack leaves out
 * counts toward the nearest one on the map.
 */
export function getLevelBars(
  stack: number[],
  pieceLevels: Iterable<number>,
  topLevel: number,
) {
  const counts = new Map(stack.map((level) => [level, 0]))
  const onMap = stack.filter((level) => level <= topLevel)
  const targets = onMap.length ? onMap : stack
  for (const pieceLevel of pieceLevels) {
    if (!targets.length) break
    const level = counts.has(pieceLevel)
      ? pieceLevel
      : targets.reduce((best, next) =>
          Math.abs(next - pieceLevel) < Math.abs(best - pieceLevel)
            ? next
            : best,
        )
    counts.set(level, (counts.get(level) ?? 0) + 1)
  }
  const fullest = Math.max(0, ...counts.values())
  return stack.map((level) => {
    const count = counts.get(level) ?? 0
    const isAboveMap = count === 0 && level > topLevel
    return {
      level,
      count,
      isAboveMap,
      width: isAboveMap ? 1 : getLevelBarWidth(count, fullest),
    }
  })
}
