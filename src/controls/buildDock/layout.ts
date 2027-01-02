/**
 * Phones get the one-row dock. A short desktop window keeps the desktop dock;
 * a phone turned sideways is short and touch-first.
 */
export const PHONE_DOCK_QUERY =
  '(width < 600px), ((height <= 500px) and (pointer: coarse))'
/** A phone held sideways. The same query is in landscape/landscape.css. */
export const PHONE_LANDSCAPE_QUERY =
  '(orientation: landscape) and (width >= 480px) and (height <= 500px) and (pointer: coarse)'
