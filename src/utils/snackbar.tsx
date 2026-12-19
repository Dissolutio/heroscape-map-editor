import { useMemo } from 'react'
import * as notistack from 'notistack'
import type {
  OptionsObject,
  ProviderContext,
  SnackbarKey,
  SnackbarMessage,
} from 'notistack'
import { Button } from '@/components/ui/button'

type EnqueueSnackbar = ProviderContext['enqueueSnackbar']

type OptionsWithMessage = OptionsObject & { message?: SnackbarMessage }

const isOptionsWithMessage = (value: unknown): value is OptionsWithMessage =>
  typeof value === 'object' &&
  value !== null &&
  ('message' in value || 'variant' in value)

const withPersistenceAndDismissal = (
  options: OptionsObject,
  closeSnackbar: ProviderContext['closeSnackbar'],
): OptionsObject => {
  return {
    ...options,
    anchorOrigin: { horizontal: 'right', vertical: 'top' },
    className: ['important-snackbar', options.className]
      .filter(Boolean)
      .join(' '),
    persist: true,
    action: (snackbarId: SnackbarKey) => (
      <>
        {typeof options.action === 'function'
          ? options.action(snackbarId)
          : options.action}
        <Button
          variant="plain"
          aria-label="Dismiss"
          onClick={() => closeSnackbar(snackbarId)}
        >
          Dismiss
        </Button>
      </>
    ),
  }
}

export function createImportantSnackbarEnqueuer(
  enqueueSnackbar: EnqueueSnackbar,
  closeSnackbar: ProviderContext['closeSnackbar'],
): EnqueueSnackbar {
  const enqueue = enqueueSnackbar as (
    messageOrOptions: SnackbarMessage | OptionsWithMessage,
    options?: OptionsObject,
  ) => SnackbarKey

  const wrappedEnqueue = (
    messageOrOptions: SnackbarMessage | OptionsWithMessage,
    options?: OptionsObject,
  ) => {
    const importantOptions = withPersistenceAndDismissal(
      options ??
        (isOptionsWithMessage(messageOrOptions)
          ? messageOrOptions
          : { message: messageOrOptions }),
      closeSnackbar,
    )
    if (options) return enqueue(messageOrOptions, importantOptions)
    return enqueue(importantOptions)
  }

  return wrappedEnqueue as EnqueueSnackbar
}

const globalEnqueueSnackbar = ((messageOrOptions, options) => {
  const enqueue = notistack.enqueueSnackbar
  if (typeof enqueue !== 'function') return ''
  if (options === undefined) return enqueue(messageOrOptions)
  return enqueue(messageOrOptions, options)
}) as EnqueueSnackbar

const globalCloseSnackbar: ProviderContext['closeSnackbar'] = (snackbarId) => {
  const close = notistack.closeSnackbar
  if (typeof close === 'function') close(snackbarId)
}

export const enqueueSnackbar = globalEnqueueSnackbar

export const enqueueImportantSnackbar = createImportantSnackbarEnqueuer(
  globalEnqueueSnackbar,
  globalCloseSnackbar,
)

export function useSnackbar() {
  return notistack.useSnackbar()
}

export function useImportantSnackbar() {
  const context = notistack.useSnackbar()
  const enqueueImportant = useMemo(
    () =>
      createImportantSnackbarEnqueuer(
        context.enqueueSnackbar,
        context.closeSnackbar,
      ),
    [context.closeSnackbar, context.enqueueSnackbar],
  )

  return { ...context, enqueueImportantSnackbar: enqueueImportant }
}
