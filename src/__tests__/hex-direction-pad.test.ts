import {
  Children,
  isValidElement,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { describe, expect, it, vi } from 'vitest'
import { HexDirectionPad } from '../controls/HexDirectionPad'

describe('HexDirectionPad', () => {
  it('renders six cardinal buttons and dispatches their direction indexes', () => {
    const onMove = vi.fn()
    const pad = HexDirectionPad({
      label: 'Move all pieces',
      onMove,
      onPreviewMove: vi.fn(),
      onClearPreview: vi.fn(),
    })
    const buttons = Children.toArray(pad.props.children).map((child) => {
      if (
        !isValidElement<{
          'aria-label': string
          disabled?: boolean
          onClick: (event: MouseEvent<HTMLButtonElement>) => void
        }>(child)
      ) {
        throw new Error('test setup: expected a direction-pad button')
      }
      return child
    })

    expect(buttons.map((button) => button.props['aria-label'])).toEqual([
      'Move all pieces 1 hex north-west',
      'Move all pieces 1 hex north-east',
      'Move all pieces 1 hex west',
      'Move all pieces 1 hex east',
      'Move all pieces 1 hex south-west',
      'Move all pieces 1 hex south-east',
    ])

    for (const button of buttons) {
      button.props.onClick({} as MouseEvent<HTMLButtonElement>)
    }

    expect(onMove.mock.calls).toEqual([[4], [5], [3], [0], [2], [1]])
  })

  it('disables directions that cannot be moved', () => {
    const pad = HexDirectionPad({
      label: 'Move selected piece',
      onMove: vi.fn(),
      onPreviewMove: vi.fn(),
      onClearPreview: vi.fn(),
      disabledDirections: [4, 2],
    })
    const buttons = Children.toArray(pad.props.children)

    expect(
      buttons.map((button) => {
        if (!isValidElement<{ disabled?: boolean }>(button)) {
          throw new Error('test setup: expected a direction button')
        }
        return button.props.disabled ?? false
      }),
    ).toEqual([true, false, false, false, true, false])
  })

  it('supports held directions and keeps phone targets at least 48px', () => {
    const onHoldStart = vi.fn()
    const onHoldEnd = vi.fn()
    const onMove = vi.fn()
    const pad = HexDirectionPad({
      label: 'Move selected piece',
      onMove,
      onPreviewMove: vi.fn(),
      onClearPreview: vi.fn(),
      onHoldStart,
      onHoldEnd,
    })
    const buttons = Children.toArray(pad.props.children)
    const first = buttons[0]
    if (
      !isValidElement<{
        className: string
        onClick: (event: MouseEvent<HTMLButtonElement>) => void
        onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void
        onPointerUp: () => void
      }>(first)
    ) {
      throw new Error('test setup: expected a direction button')
    }

    expect(first.props.className).toContain('min-h-12')
    expect(pad.props.style).toEqual({
      transform: 'rotate(var(--camera-turn, 0rad))',
    })
    const setPointerCapture = vi.fn()
    const preventDefault = vi.fn()
    first.props.onPointerDown({
      currentTarget: { setPointerCapture },
      pointerId: 12,
      pointerType: 'touch',
      preventDefault,
    } as unknown as PointerEvent<HTMLButtonElement>)
    first.props.onPointerUp()

    expect(preventDefault).toHaveBeenCalled()
    expect(setPointerCapture).toHaveBeenCalledWith(12)
    expect(onHoldStart).toHaveBeenCalledWith(4, true)
    expect(onHoldEnd).toHaveBeenCalledOnce()

    // The click after a press must not move it a second time.
    first.props.onClick({ detail: 1 } as MouseEvent<HTMLButtonElement>)
    expect(onMove).not.toHaveBeenCalled()
    // The keyboard has no press.
    first.props.onClick({ detail: 0 } as MouseEvent<HTMLButtonElement>)
    expect(onMove).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('previews a step for a mouse, not for a finger', () => {
    const onPreviewMove = vi.fn()
    const pad = HexDirectionPad({
      label: 'Move selected piece',
      onMove: vi.fn(),
      onPreviewMove,
      onClearPreview: vi.fn(),
    })
    const first = Children.toArray(pad.props.children)[0]
    if (
      !isValidElement<{
        onPointerEnter: (event: PointerEvent<HTMLButtonElement>) => void
      }>(first)
    ) {
      throw new Error('test setup: expected a direction button')
    }
    const enter = (pointerType: string) =>
      first.props.onPointerEnter({
        pointerType,
      } as PointerEvent<HTMLButtonElement>)
    enter('touch')
    expect(onPreviewMove).not.toHaveBeenCalled()
    enter('mouse')
    expect(onPreviewMove).toHaveBeenCalledExactlyOnceWith(4)
  })
})
