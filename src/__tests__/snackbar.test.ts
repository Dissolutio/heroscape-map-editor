import { isValidElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ProviderContext } from 'notistack'
import { createPersistentSnackbarEnqueuer } from '../utils/snackbar'

describe('persistent snackbar policy', () => {
  it('keeps warning messages visible and provides a working Dismiss action', () => {
    const enqueueSnackbar = vi.fn((_options: unknown) => 'warning-id')
    const closeSnackbar = vi.fn()
    const enqueue = createPersistentSnackbarEnqueuer(
      enqueueSnackbar as unknown as ProviderContext['enqueueSnackbar'],
      closeSnackbar,
    )

    enqueue({ message: 'Dropped pieces', variant: 'warning' })

    const options = enqueueSnackbar.mock.calls[0][0] as {
      action: (key: string) => unknown
      persist: true
    } & { message: string }
    expect(options).toMatchObject({
      message: 'Dropped pieces',
      persist: true,
      anchorOrigin: { horizontal: 'left', vertical: 'bottom' },
    })

    const dismissAction = options.action('warning-id')
    if (
      !isValidElement<{
        children: unknown[]
      }>(dismissAction)
    )
      throw new Error('Expected snackbar actions')
    expect(dismissAction.props.children).toHaveLength(2)
    const dismissButton = dismissAction.props.children[1]
    if (
      !isValidElement<{
        'aria-label'?: string
        children?: unknown
        onClick?: () => void
      }>(dismissButton)
    )
      throw new Error('Expected Dismiss button')
    expect(dismissButton.props).toMatchObject({
      'aria-label': 'Dismiss',
      children: 'Dismiss',
    })
    dismissButton.props.onClick?.()
    expect(closeSnackbar).toHaveBeenCalledWith('warning-id')
  })

  it('leaves routine confirmations on the provider auto-hide duration', () => {
    const enqueueSnackbar = vi.fn((_options: unknown) => 'success-id')
    const enqueue = createPersistentSnackbarEnqueuer(
      enqueueSnackbar as unknown as ProviderContext['enqueueSnackbar'],
      vi.fn(),
    )
    const options = { message: 'Map saved', variant: 'success' as const }

    enqueue(options)

    expect(enqueueSnackbar).toHaveBeenCalledWith(options)
  })

  it('keeps existing actions alongside the Dismiss button', () => {
    const enqueueSnackbar = vi.fn((_options: unknown) => 'warning-id')
    const existingAction = vi.fn(() => 'Try again')
    const enqueue = createPersistentSnackbarEnqueuer(
      enqueueSnackbar as unknown as ProviderContext['enqueueSnackbar'],
      vi.fn(),
    )

    enqueue({
      message: 'Import warning',
      variant: 'warning',
      action: existingAction,
    })

    const options = enqueueSnackbar.mock.calls[0][0] as {
      action: (key: string) => {
        props: { children: unknown[] }
      }
    }
    const action = options.action('warning-id')
    expect(existingAction).toHaveBeenCalledWith('warning-id')
    expect(action.props.children[0]).toBe('Try again')
    expect(isValidElement(action.props.children[1])).toBe(true)
  })
})
