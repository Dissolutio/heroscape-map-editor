import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useMemo } from 'react'
import { ROUTES } from '../ROUTES'
import { PHONE_DOCK_QUERY } from '../controls/buildDock/layout'
import { makeQrCode } from '../data/qrCode'
import {
  buildShareUrlWithFallback,
  describeShareUrlRemoved,
} from '../data/shareUrl'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { isDesktop } from '../platform'
import useBoundStore from '../store/store'
import { DIALOGS } from './dialogNames'

/** Screen pixels per square that a phone camera reads easily. */
const SQUARE_PX = 4
const MIN_SIZE_PX = 320

export default function MapQrCodeDialog() {
  const isOpen = useBoundStore((s) => s.currentDialog) === DIALOGS.mapQrCode
  const toggleCurrentDialog = useBoundStore((s) => s.toggleCurrentDialog)
  const close = () => toggleCurrentDialog('')
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
      {isOpen && <MapQrCodeContent />}
    </Dialog>
  )
}

function MapQrCodeContent() {
  const isPhone = useMediaQuery(PHONE_DOCK_QUERY)
  const hexMap = useBoundStore((s) => s.hexMap)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const code = useMemo(() => {
    const share = buildShareUrlWithFallback({
      hexMap,
      boardPieces,
      // The desktop app's own address means nothing to a phone
      baseUrl: isDesktop
        ? `https://hexoscape.com${ROUTES.heroscapeHome}`
        : window.location.origin + window.location.pathname,
      keep: true,
    })
    if ('error' in share) return null
    return { ...makeQrCode(share.url), url: share.url, removed: share.removed }
  }, [boardPieces, hexMap])

  return (
    <DialogContent
      size="lg"
      fullScreen={isPhone}
      showCloseButton
      // On a phone held sideways the text stands beside the code
      className={isPhone ? 'landscape:flex-row' : 'w-fit'}
    >
      <DialogHeader
        className={
          isPhone ? 'pr-14 landscape:max-w-64 landscape:pr-0' : 'pr-14'
        }
      >
        <DialogTitle>{hexMap.name || 'Map'}</DialogTitle>
        <DialogDescription>
          {code
            ? "Scan this with a phone's camera. The map opens there and is kept in its My maps."
            : 'This map is too big for a QR code. Download the map file and send that instead.'}
        </DialogDescription>
        {code && code.removed.length > 0 && (
          <p className="m-0 max-w-md text-sm text-warning">
            {`Your map was too big for a link, so the code leaves out ${describeShareUrlRemoved(code.removed)}. Download the map file to take everything.`}
          </p>
        )}
      </DialogHeader>
      {code && (
        <DialogBody className="flex items-center justify-center">
          <svg
            role="img"
            aria-label="QR code of this map"
            data-testid="map-qr-code"
            data-url={code.url}
            viewBox={`0 0 ${code.size} ${code.size}`}
            shapeRendering="crispEdges"
            // Always dark on white, also in the dark theme: scanners expect it
            className={`aspect-square h-auto max-w-full rounded-md bg-white text-black ${isPhone ? 'max-h-full landscape:max-h-[calc(100dvh-2rem)]' : 'max-h-[calc(100dvh-10rem)]'}`}
            style={{
              width: isPhone
                ? '100%'
                : Math.max(MIN_SIZE_PX, code.size * SQUARE_PX),
            }}
          >
            <path d={code.path} fill="currentColor" />
          </svg>
        </DialogBody>
      )}
    </DialogContent>
  )
}
