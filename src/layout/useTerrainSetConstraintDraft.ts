import * as React from 'react'
import useBoundStore from '../store/store'
import type { PieceInventory, TerrainConstraintSource } from '../types'
import { getTerrainConstraintSourceForPicker } from '../utils/terrain-set-picker'

export type TerrainSetConstraintDraft = {
  setsUsed: string[]
  source: TerrainConstraintSource
  includeVCContent: boolean
  customConstraintInventory: PieceInventory
  customConstraintInventoryFileName: string
  hasPendingInventoryFile: boolean
}

type Args = {
  open: boolean
  initialSetsUsed: readonly string[]
}

export function useTerrainSetConstraintDraft({ open, initialSetsUsed }: Args) {
  const terrainConstraintSource = useBoundStore(
    (state) => state.terrainConstraintSource,
  )
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const customConstraintInventory = useBoundStore(
    (state) => state.customConstraintInventory,
  )
  const customConstraintInventoryFileName = useBoundStore(
    (state) => state.customConstraintInventoryFileName,
  )
  const updateTerrainConstraintSource = useBoundStore(
    (state) => state.updateTerrainConstraintSource,
  )
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )
  const updateCustomConstraintInventory = useBoundStore(
    (state) => state.updateCustomConstraintInventory,
  )
  const [draft, setDraft] = React.useState<TerrainSetConstraintDraft>({
    setsUsed: [],
    source: 'none',
    includeVCContent: false,
    customConstraintInventory: {},
    customConstraintInventoryFileName: '',
    hasPendingInventoryFile: false,
  })
  const wasOpen = React.useRef(false)

  React.useEffect(() => {
    if (!open) {
      wasOpen.current = false
      return
    }
    if (wasOpen.current) return
    wasOpen.current = true
    const setsUsed = [...initialSetsUsed]
    setDraft({
      setsUsed,
      source: getTerrainConstraintSourceForPicker(
        terrainConstraintSource,
        setsUsed,
      ),
      includeVCContent,
      customConstraintInventory,
      customConstraintInventoryFileName,
      hasPendingInventoryFile: false,
    })
  }, [
    open,
    initialSetsUsed,
    terrainConstraintSource,
    includeVCContent,
    customConstraintInventory,
    customConstraintInventoryFileName,
  ])

  const setSetsUsed = React.useCallback((setsUsed: string[]) => {
    setDraft((current) => ({
      ...current,
      setsUsed,
      source: getTerrainConstraintSourceForPicker(current.source, setsUsed),
    }))
  }, [])

  const setSource = React.useCallback((source: TerrainConstraintSource) => {
    setDraft((current) => ({
      ...current,
      source: getTerrainConstraintSourceForPicker(source, current.setsUsed),
    }))
  }, [])

  const setIncludeVCContent = React.useCallback((include: boolean) => {
    setDraft((current) => ({ ...current, includeVCContent: include }))
  }, [])

  const setInventoryFile = React.useCallback(
    (inventory: PieceInventory, fileName: string) => {
      setDraft((current) => ({
        ...current,
        source: 'inventoryFile',
        customConstraintInventory: inventory,
        customConstraintInventoryFileName: fileName,
        hasPendingInventoryFile: true,
      }))
    },
    [],
  )

  const commitSettings = React.useCallback(() => {
    updateTerrainConstraintSource(draft.source)
    toggleIncludeVCContent(draft.includeVCContent)
    if (draft.hasPendingInventoryFile) {
      updateCustomConstraintInventory({
        inventory: draft.customConstraintInventory,
        fileName: draft.customConstraintInventoryFileName,
      })
    }
  }, [
    draft,
    updateTerrainConstraintSource,
    toggleIncludeVCContent,
    updateCustomConstraintInventory,
  ])

  return {
    draft,
    setSetsUsed,
    setSource,
    setIncludeVCContent,
    setInventoryFile,
    commitSettings,
  }
}
