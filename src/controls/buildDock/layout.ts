/**
 * Phones get the one-row dock. A short desktop window keeps the desktop dock;
 * a phone turned sideways is short and touch-first.
 */
export const PHONE_DOCK_QUERY =
  '(width < 600px), ((height <= 500px) and (pointer: coarse))'
