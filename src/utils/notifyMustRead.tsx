import { Button } from '@/components/ui/button'
import {
  type ProviderContext,
  type SnackbarKey,
  type VariantType,
  closeSnackbar,
} from 'notistack'

type EnqueueSnackbar = ProviderContext['enqueueSnackbar']

const currentByKind = new Map<
  string,
  { key: SnackbarKey; message: string; enqueueSnackbar: EnqueueSnackbar }
>()
let notificationSequence = 0

export function notifyMustRead(
  enqueueSnackbar: EnqueueSnackbar,
  message: string,
  variant: VariantType,
  kind: string,
  options: {
    hideIconVariant?: boolean
    action?: { label: string; onClick: () => void }
    onDismiss?: () => void
  } = {},
) {
  const current = currentByKind.get(kind)
  if (
    current?.message === message &&
    current.enqueueSnackbar === enqueueSnackbar
  ) {
    return
  }
  if (current && typeof closeSnackbar === 'function') {
    closeSnackbar(current.key)
  }

  const key = `must-read-${kind}-${++notificationSequence}`
  currentByKind.set(kind, { key, message, enqueueSnackbar })
  enqueueSnackbar({
    message,
    variant,
    persist: true,
    key,
    preventDuplicate: true,
    ...(options.hideIconVariant ? { hideIconVariant: true } : {}),
    action: (snackbarKey) => (
      <>
        {options.action && (
          <Button
            variant="plain"
            onClick={() => {
              if (typeof closeSnackbar === 'function')
                closeSnackbar(snackbarKey)
              options.action?.onClick()
            }}
          >
            {options.action.label}
          </Button>
        )}
        <Button
          variant="plain"
          aria-label="Dismiss"
          onClick={() => {
            if (typeof closeSnackbar === 'function') closeSnackbar(snackbarKey)
            options.onDismiss?.()
          }}
        >
          Dismiss
        </Button>
      </>
    ),
    onClose: (_event, _reason, snackbarKey) => {
      if (currentByKind.get(kind)?.key === snackbarKey) {
        currentByKind.delete(kind)
      }
    },
  })
}
