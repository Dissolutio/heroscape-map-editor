import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react'
import type { InstancedMesh } from 'three'

/**
 * Render inside every Drei `<Instances>`. On unmount, React Three Fiber
 * detaches the instance attributes before it disposes the mesh, so three.js
 * never frees their GPU buffers. This disposes the mesh while they are still
 * attached.
 */
export function ReleaseInstanceBuffers({
  meshRef,
}: {
  meshRef: RefObject<InstancedMesh>
}) {
  const mesh = useRef<InstancedMesh | null>(null)
  // The parent's ref is not set yet when this child's layout effect runs.
  useEffect(() => {
    mesh.current = meshRef.current
  }, [meshRef])
  // Layout cleanup runs before the attributes are detached.
  useLayoutEffect(
    () => () => {
      mesh.current?.dispose()
    },
    [],
  )
  return null
}
