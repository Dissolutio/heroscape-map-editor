export const HOLD_MS = 450
export const HOLD_SLOP_PX = 10
/** How long the bubble stays once the finger is lifted. */
export const LINGER_MS = 1200

const EDGE = 8
const ABOVE_FINGER = 40
const BELOW_FINGER = 28

/** What a button's long press says: its title, then its tooltip, then name. */
export function pickTipText({
  title,
  tooltip,
  label,
}: {
  title?: string | null
  tooltip?: string | null
  label?: string | null
}) {
  return title?.trim() || tooltip?.trim() || label?.trim() || ''
}

/** Above the finger, or below it at the top edge, and inside the screen. */
export function placeTip(
  finger: { x: number; y: number },
  bubble: { width: number; height: number },
  screen: { width: number; height: number },
) {
  const within = (value: number, size: number, space: number) =>
    Math.max(EDGE, Math.min(value, space - size - EDGE))
  const above = finger.y - ABOVE_FINGER - bubble.height
  return {
    left: within(finger.x - bubble.width / 2, bubble.width, screen.width),
    top: within(
      above >= EDGE ? above : finger.y + BELOW_FINGER,
      bubble.height,
      screen.height,
    ),
  }
}
