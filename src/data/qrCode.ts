import qrcode from 'qrcode-generator'

/** The empty border a scanner needs, in squares. */
export const QR_QUIET_ZONE = 4

/**
 * A QR code as an SVG path of 1 x 1 squares, `size` squares wide with its
 * border. Lowest error correction: a screen isn't damaged, and fewer, bigger
 * squares are easier to scan.
 */
export function makeQrCode(text: string) {
  const code = qrcode(0, 'L')
  code.addData(text, 'Byte')
  code.make()
  const count = code.getModuleCount()
  let path = ''
  for (let row = 0; row < count; row++) {
    for (let start = 0; start < count; start++) {
      if (!code.isDark(row, start)) continue
      let end = start
      while (end < count && code.isDark(row, end)) end++
      path += `M${start + QR_QUIET_ZONE} ${row + QR_QUIET_ZONE}h${end - start}v1H${start + QR_QUIET_ZONE}z`
      start = end
    }
  }
  return { path, size: count + 2 * QR_QUIET_ZONE }
}
