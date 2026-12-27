import { useCallback, useRef } from 'react'

/**
 * One function identity for a component's lifetime that always calls the
 * callback from the latest render. For event handlers passed to memoized
 * children. Do not call it during render.
 */
export function useStableCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
) {
  const ref = useRef(callback)
  ref.current = callback
  return useCallback((...args: Args) => ref.current(...args), [])
}
