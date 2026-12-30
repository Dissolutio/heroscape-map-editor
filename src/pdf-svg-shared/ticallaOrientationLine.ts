/** The Ticalla marker points toward the top vertex, clear of the height label. */
export function getTicallaOrientationLine(radius: number, borderWidth: number) {
  return {
    x1: 0,
    y1: -radius * 0.55,
    x2: 0,
    y2: -(radius - borderWidth),
  }
}
