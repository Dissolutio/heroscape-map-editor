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
