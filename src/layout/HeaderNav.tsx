import { IconButton } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import React from 'react'
import { FcPrint } from 'react-icons/fc'
import {
  MdFeedback,
  MdFullscreen,
  MdFullscreenExit,
  MdNewReleases,
} from 'react-icons/md'
import { Hexes2DIcon, World3DIcon } from '../assets/EditedGameIcons'
import { getViewMode, type ViewMode } from '../controls/viewMode'
import useBoundStore from '../store/store'
import { useFullscreen } from '../hooks/useFullscreen'
import { lazyWithRetry } from '../utils/lazyWithRetry'
import { useMuiMediaQuery } from './useMuiMediaQuery'
import { FeedbackDialog } from './FeedbackDialog'

const ReactPdfDownloadLink = lazyWithRetry(() =>
  import('../pdf-map/ReactPdfDownloadLink').then((module) => ({
    default: module.ReactPdfDownloadLink,
  })),
)

export function HeaderNav({ onOpenWhatsNew }: { onOpenWhatsNew: () => void }) {
  // AppBar height is 64px when screen > 600px
  // AppBar height is 56px when screen < 600px
  const hexMap = useBoundStore((s) => s.hexMap)
  const isPdfOpen = useBoundStore((s) => s.isPdfOpen)
  const toggleIsPdfOpen = useBoundStore((s) => s.toggleIsPdfOpen)
  const toggleIs2DOpen = useBoundStore((s) => s.toggleIs2DOpen)
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const viewMode = getViewMode(is2DOpen, isPdfOpen)
  const { isSmallScreenWidth, isMediumScreenWidth } = useMuiMediaQuery()
  const { isFullscreen, toggleFullscreen } = useFullscreen()
  const [isFeedbackOpen, setIsFeedbackOpen] = React.useState(false)
  const handleViewModeChange = (nextView: ViewMode) => {
    if (nextView === 'pdf') {
      toggleIsPdfOpen(true)
    } else {
      toggleIs2DOpen(nextView === '2d')
    }
  }
  const viewButtons: ViewMode[] = (['2d', '3d', 'pdf'] as const).filter(
    (mode) => mode !== viewMode && (!isSmallScreenWidth || mode !== 'pdf'),
  )
  // Icon button size and spacing by screen width.
  const iconButtonClass = cn(
    isSmallScreenWidth
      ? 'mr-0 size-8 text-lg'
      : isMediumScreenWidth
        ? 'mr-2 size-10 text-2xl'
        : 'mr-4 size-12 text-[1.75rem]',
  )
  const fontSizeHeaderMapName =
    isSmallScreenWidth && hexMap.name.length > 32
      ? '0.6em'
      : isSmallScreenWidth
        ? '0.9em'
        : hexMap.name.length > 32
          ? '0.8em'
          : '1em'

  return (
    <header
      data-slot="app-bar"
      className="relative z-[1100] flex shrink-0 bg-[#272727] text-foreground shadow-md"
    >
      <div className="flex min-h-14 w-full items-center px-4 sm:min-h-16 sm:px-6">
        <h1
          title="Name of this map"
          className="m-0 min-w-0 grow truncate p-0 font-medium text-xl leading-relaxed"
          style={{ fontSize: fontSizeHeaderMapName }}
        >
          {hexMap.name || 'Hexoscape Map Editor'}
        </h1>

        {viewButtons.map((mode) => {
          const title =
            mode === '2d'
              ? 'View 2D Map'
              : mode === '3d'
                ? 'View 3D Map'
                : 'View pdf build instructions'
          return (
            <IconButton
              key={mode}
              aria-label={title}
              title={title}
              className={iconButtonClass}
              onClick={() => handleViewModeChange(mode)}
            >
              {mode === '2d' ? (
                <Hexes2DIcon title={title} />
              ) : mode === '3d' ? (
                <World3DIcon title={title} />
              ) : (
                <FcPrint />
              )}
            </IconButton>
          )
        })}

        <IconButton
          aria-label="Feedback"
          title="Feedback"
          className={iconButtonClass}
          onClick={() => setIsFeedbackOpen(true)}
        >
          <MdFeedback />
        </IconButton>
        <IconButton
          aria-label="What's new"
          title="What's new"
          className={iconButtonClass}
          onClick={onOpenWhatsNew}
        >
          <MdNewReleases />
        </IconButton>
        <IconButton
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className={iconButtonClass}
          onClick={() => toggleFullscreen()}
        >
          {isFullscreen ? <MdFullscreenExit /> : <MdFullscreen />}
        </IconButton>
        {/* MOBILE: No render pdf, does not seem to work on mobile, direct download on button click instead */}
        {isSmallScreenWidth && (
          <React.Suspense fallback={null}>
            <ReactPdfDownloadLink>
              <IconButton
                size="sm"
                className="text-lg"
                title={'Download pdf build instructions'}
                aria-label={'Download pdf build instructions'}
              >
                <FcPrint />
              </IconButton>
            </ReactPdfDownloadLink>
          </React.Suspense>
        )}
      </div>
      <FeedbackDialog
        open={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
      />
    </header>
  )
}
