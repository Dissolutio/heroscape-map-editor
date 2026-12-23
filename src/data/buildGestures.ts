export type Sample = { x: number; y: number; t: number }
export type Tap = Sample & { id: string }
export function doubleTap(a: Tap | undefined, b: Tap) {
  return (
    !!a &&
    a.id === b.id &&
    b.t - a.t >= 0 &&
    b.t - a.t <= 350 &&
    Math.hypot(a.x - b.x, a.y - b.y) <= 24
  )
}
export function flickDown(a: Sample | undefined, b: Sample) {
  if (!a) return false
  const dt = b.t - a.t,
    dy = b.y - a.y
  return (
    dt > 0 &&
    dt <= 120 &&
    dy >= 45 &&
    dy > Math.abs(b.x - a.x) * 1.4 &&
    dy / dt > 1.15
  )
}
export function visitHex(seen: ReadonlySet<string>, q: number, r: number) {
  const key = q + ',' + r
  return seen.has(key) ? null : key
}
export function sample(e: PointerEvent) {
  return { x: e.clientX, y: e.clientY, t: e.timeStamp }
}
