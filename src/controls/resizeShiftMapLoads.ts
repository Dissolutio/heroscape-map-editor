export function partitionResizeShiftMapLoads(loads: number, ownLoads: number) {
  const own = Math.min(loads, ownLoads)
  return {
    externalLoads: loads - own,
    ownLoads: ownLoads - own,
  }
}
