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

/**
 * One bar for each level with a piece on it, lowest first, without level 0.
 * `gap` marks a bar with empty levels right under it, as above a tall wall.
 */
export function getLevelBars(pieceLevels: Iterable<number>) {
  const levels = [...pieceLevels]
    .filter((level) => level > 0)
    .sort((a, b) => a - b)
  return getLevelStack(levels).map((level) => ({
    level,
    gap: level - (levels[levels.indexOf(level) - 1] ?? 0) > 1,
  }))
}
