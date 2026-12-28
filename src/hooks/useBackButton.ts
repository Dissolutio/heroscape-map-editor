import { useEffect } from 'react'
import { createBackStack } from '../utils/backStack'
import { useStableCallback } from './useStableCallback'

let backStack: ReturnType<typeof createBackStack> | undefined

/** While `isOpen`, the browser's Back button calls `close`. */
export function useBackButton(isOpen: boolean, close: () => void) {
  const stableClose = useStableCallback(close)
  useEffect(() => {
    if (!isOpen) return
    backStack ??= createBackStack(window)
    return backStack.add(stableClose)
  }, [isOpen, stableClose])
}
