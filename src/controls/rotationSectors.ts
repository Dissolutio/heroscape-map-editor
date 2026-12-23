export function sectorClip(center: number, count: number) {
  const half = 180 / count
  const points = [0, 1, 2, 3, 4].map((step) => {
    const angle = ((center - half + (step * half) / 2) * Math.PI) / 180
    return `${50 + 100 * Math.cos(angle)}% ${50 + 100 * Math.sin(angle)}%`
  })
  return `polygon(50% 50%, ${points.join(', ')})`
}
