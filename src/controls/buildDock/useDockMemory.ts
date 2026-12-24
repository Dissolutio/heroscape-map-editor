import { useState } from 'react'

/** A dock choice that is still there after a reload. */
export function useDockMemory(key: string, initial: string) {
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) ?? initial
    } catch {
      return initial
    }
  })
  const save = (next: string) => {
    setValue(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      return
    }
  }
  return [value, save] as const
}
