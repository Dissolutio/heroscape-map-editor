export function sectorClip(center: number, count: number) {
  const half = 180 / count
  const points = [0, 1, 2, 3, 4].map((step) => {
    const angle = ((center - half + (step * half) / 2) * Math.PI) / 180
    return `${50 + 100 * Math.cos(angle)}% ${50 + 100 * Math.sin(angle)}%`
  })
  return `polygon(50% 50%, ${points.join(', ')})`
}

export function sectorCenters(
  baseAngle: number,
  count: number,
  cameraAngle = 0,
) {
  return Array.from({ length: count }, (_, index) => {
    const angle = baseAngle + (index * 360) / count + cameraAngle
    return ((angle % 360) + 360) % 360
  })
}
