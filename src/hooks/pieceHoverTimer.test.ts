import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getSelectionMenuHoveredPieceID,
  setSelectionMenuHoveredPieceID,
} from '../selection/selectionMenuPointer'
import useBoundStore from '../store/store'
import {
  cancelPieceHoverClear,
  schedulePieceHoverClear,
} from './pieceHoverTimer'

afterEach(() => {
  cancelPieceHoverClear()
  vi.useRealTimers()
  useBoundStore.setState({ hoveredPieceID: '' })
  setSelectionMenuHoveredPieceID('')
})

describe('piece hover clearing', () => {
  it('clears both hovered piece values after the hover delay', () => {
    vi.useFakeTimers()
    useBoundStore.setState({ hoveredPieceID: 'wall' })
    setSelectionMenuHoveredPieceID('wall')

    schedulePieceHoverClear()
    vi.advanceTimersByTime(49)
    expect(useBoundStore.getState().hoveredPieceID).toBe('wall')
    expect(getSelectionMenuHoveredPieceID()).toBe('wall')

    vi.advanceTimersByTime(1)
    expect(useBoundStore.getState().hoveredPieceID).toBe('')
    expect(getSelectionMenuHoveredPieceID()).toBe('')
  })

  it('does not clear a newer hover and is cancelled by re-entering', () => {
    vi.useFakeTimers()
    useBoundStore.setState({ hoveredPieceID: 'wall' })
    setSelectionMenuHoveredPieceID('wall')

    schedulePieceHoverClear()
    useBoundStore.setState({ hoveredPieceID: 'base' })
    setSelectionMenuHoveredPieceID('base')
    vi.advanceTimersByTime(50)
    expect(useBoundStore.getState().hoveredPieceID).toBe('base')
    expect(getSelectionMenuHoveredPieceID()).toBe('base')

    schedulePieceHoverClear()
    cancelPieceHoverClear()
    vi.advanceTimersByTime(50)
    expect(useBoundStore.getState().hoveredPieceID).toBe('base')
  })

  it('clears only the menu hover that was left', () => {
    vi.useFakeTimers()
    useBoundStore.setState({ hoveredPieceID: 'wall' })
    setSelectionMenuHoveredPieceID('wall')

    schedulePieceHoverClear()
    useBoundStore.setState({ hoveredPieceID: 'base' })
    vi.advanceTimersByTime(50)

    expect(useBoundStore.getState().hoveredPieceID).toBe('base')
    expect(getSelectionMenuHoveredPieceID()).toBe('')
  })
})
