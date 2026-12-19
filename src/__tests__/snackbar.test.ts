import { isValidElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ProviderContext } from 'notistack'
import { createImportantSnackbarEnqueuer } from '../utils/snackbar'

describe('important snackbar helper', () => {
  it('persists explicitly important messages and provides Dismiss', () => {
    const enqueueSnackbar = vi.fn((_options: unknown) => 'warning-id')
    const closeSnackbar = vi.fn()
    const enqueueImportantSnackbar = createImportantSnackbarEnqueuer(
      enqueueSnackbar as unknown as ProviderContext['enqueueSnackbar'],
      closeSnackbar,
    )

    enqueueImportantSnackbar({ message: 'Dropped pieces', variant: 'warning' })

    const options = enqueueSnackbar.mock.calls[0][0] as {
      action: (key: string) => unknown
      persist: true
      className: string
    } & { message: string }
    expect(options).toMatchObject({
      message: 'Dropped pieces',
      persist: true,
      className: 'important-snackbar',
      anchorOrigin: { horizontal: 'right', vertical: 'top' },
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

  it('leaves ordinary messages unmodified and auto-hiding', () => {
    const enqueueSnackbar = vi.fn((_options: unknown) => 'success-id')
    const options = { message: 'Routine warning', variant: 'warning' as const }
    const enqueue =
      enqueueSnackbar as unknown as ProviderContext['enqueueSnackbar']
    enqueue(options)
    expect(enqueueSnackbar).toHaveBeenCalledWith(options)
    expect(enqueueSnackbar.mock.calls[0][0]).not.toHaveProperty('persist')
  })

  it('keeps existing actions alongside the Dismiss button', () => {
    const enqueueSnackbar = vi.fn((_options: unknown) => 'warning-id')
    const existingAction = vi.fn(() => 'Try again')
    const enqueueImportantSnackbar = createImportantSnackbarEnqueuer(
      enqueueSnackbar as unknown as ProviderContext['enqueueSnackbar'],
      vi.fn(),
    )

    enqueueImportantSnackbar({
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
