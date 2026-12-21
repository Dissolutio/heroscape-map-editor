// Measured glacier-three heights distinguish rotations sharing a footprint.
// Each tuple is [q, row, height] relative to the printed top-left cell.
export const threeHexHeightPatterns = [
  [
    [0, 0, 5],
    [1, 0, 9],
    [0, 1, 7],
  ],
  [
    [0, 0, 5],
    [0, 1, 9],
    [-1, 1, 7],
  ],
  [
    [1, 0, 5],
    [0, 1, 9],
    [0, 0, 7],
  ],
  [
    [0, 1, 5],
    [-1, 1, 9],
    [0, 0, 7],
  ],
  [
    [0, 1, 5],
    [0, 0, 9],
    [1, 0, 7],
  ],
  [
    [-1, 1, 5],
    [0, 0, 9],
    [0, 1, 7],
  ],
]
