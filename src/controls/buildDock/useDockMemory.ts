import { useEffect, useState } from 'react'

const CHANGED = 'dock-memory'

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** A dock choice that is still there after a reload, the same wherever shown. */
export function useDockMemory(key: string, initial: string) {
  const [value, setValue] = useState(() => read(key) ?? initial)
  useEffect(() => {
    const onChange = (event: Event) => {
      const { detail } = event as CustomEvent<{ key: string; value?: string }>
      if (detail.key === key) setValue(detail.value ?? initial)
    }
    window.addEventListener(CHANGED, onChange)
    return () => window.removeEventListener(CHANGED, onChange)
  }, [key, initial])
  const save = (next: string) => {
    setValue(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      // The choice still holds until the page closes.
    }
    window.dispatchEvent(
      new CustomEvent(CHANGED, { detail: { key, value: next } }),
    )
  }
  return [value, save] as const
}

export function forgetDockMemory(keys: readonly string[]) {
  for (const key of keys) {
    try {
      localStorage.removeItem(key)
    } catch {
      // Nothing was stored.
    }
    window.dispatchEvent(new CustomEvent(CHANGED, { detail: { key } }))
  }
}
