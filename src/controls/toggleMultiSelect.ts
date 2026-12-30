import useBoundStore from '../store/store'
import { SELECT_PEN_MODE } from '../types'

/** Turning it off also drops the selection. */
export function toggleMultiSelect() {
  const store = useBoundStore.getState()
  const multi = store.isPhoneMultiSelect
  store.togglePenMode(SELECT_PEN_MODE, { preserveSelection: true })
  store.setIsPhoneMultiSelect(!multi)
  if (multi) store.setSelectedPieceIDs([])
}
