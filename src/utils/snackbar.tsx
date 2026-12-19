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

const isOptionsWithVariant = (
  value: unknown,
): value is OptionsWithMessage & { variant: 'warning' | 'error' } =>
  typeof value === 'object' &&
  value !== null &&
  'variant' in value &&
  (value.variant === 'warning' || value.variant === 'error')

const withPersistenceAndDismissal = (
  options: OptionsObject,
  closeSnackbar: ProviderContext['closeSnackbar'],
): OptionsObject => {
  if (options.variant !== 'warning' && options.variant !== 'error') {
    return options
  }

  return {
    ...options,
    anchorOrigin: { horizontal: 'left', vertical: 'bottom' },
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

export function createPersistentSnackbarEnqueuer(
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
    if (options) {
      const persistentOptions = withPersistenceAndDismissal(
        options,
        closeSnackbar,
      )
      if (persistentOptions === options) {
        return enqueue(messageOrOptions, options)
      }
      return enqueue(messageOrOptions, persistentOptions)
    }

    if (!isOptionsWithVariant(messageOrOptions)) {
      return enqueue(messageOrOptions)
    }

    return enqueue(withPersistenceAndDismissal(messageOrOptions, closeSnackbar))
  }

  return wrappedEnqueue as EnqueueSnackbar
}

export const enqueueSnackbar = createPersistentSnackbarEnqueuer(
  ((messageOrOptions, options) => {
    const enqueue = notistack.enqueueSnackbar
    if (typeof enqueue !== 'function') return ''
    if (options === undefined) return enqueue(messageOrOptions)
    return enqueue(messageOrOptions, options)
  }) as EnqueueSnackbar,
  (snackbarId) => {
    const close = notistack.closeSnackbar
    if (typeof close === 'function') close(snackbarId)
  },
)

export function useSnackbar() {
  const context = notistack.useSnackbar()
  const wrappedEnqueue = useMemo(
    () =>
      createPersistentSnackbarEnqueuer(
        context.enqueueSnackbar,
        context.closeSnackbar,
      ),
    [context.closeSnackbar, context.enqueueSnackbar],
  )

  return { ...context, enqueueSnackbar: wrappedEnqueue }
}
