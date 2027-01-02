import { useRef } from 'react'
import { INSTANCE_LIMIT } from '../../utils/constants'

const MIN_INSTANCE_CAPACITY = 1024

/** Room for `count` instances, doubling as needed and never shrinking. */
export function growInstanceCapacity(current: number, count: number) {
  let capacity = Math.max(current, MIN_INSTANCE_CAPACITY)
  while (capacity < count) capacity *= 2
  return Math.min(capacity, INSTANCE_LIMIT)
}

/**
 * Drei's `<Instances>` allocates and uploads `limit` instances when it mounts,
 * used or not, and ignores later changes. Pass this as both `limit` and `key`,
 * so the buffers match the map and are rebuilt only when it outgrows them.
 */
export function useInstanceCapacity(count: number) {
  const capacity = useRef(0)
  capacity.current = growInstanceCapacity(capacity.current, count)
  return capacity.current
}
