import { Button, IconButton } from '@/components/ui/button'
import { MdFullscreen, MdFullscreenExit, MdSettings } from 'react-icons/md'
import { getViewMode } from '../controls/viewMode'
import { useFullscreen } from '../hooks/useFullscreen'
import { isDesktop } from '../platform'
import useBoundStore from '../store/store'
import { MapMenu } from './MapMenu'

const views = [
  { mode: '2d', label: '2D', name: 'View 2D Map' },
  { mode: '3d', label: '3D', name: 'View 3D Map' },
  { mode: 'pdf', label: 'Print', name: 'View pdf build instructions' },
] as const

export function HeaderNav({
  unread,
  onOpenWhatsNew,
  onSettings,
  settingsRef,
  settingsOpen,
  isResizing,
  setIsResizing,
}: {
  unread: number
  onOpenWhatsNew: () => void
  onSettings: () => void
  settingsOpen: boolean
  settingsRef: React.RefObject<HTMLButtonElement>
  isResizing: boolean
  setIsResizing: (value: boolean) => void
}) {
  const name = useBoundStore((s) => s.hexMap.name)
  const isPdfOpen = useBoundStore((s) => s.isPdfOpen)
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const togglePdf = useBoundStore((s) => s.toggleIsPdfOpen)
  const toggle2D = useBoundStore((s) => s.toggleIs2DOpen)
  const active = getViewMode(is2DOpen, isPdfOpen)
  const { isFullscreen, toggleFullscreen } = useFullscreen()
  const canFullscreen =
    isDesktop ||
    typeof document.documentElement.requestFullscreen === 'function'
  return (
    <header
      data-slot="app-bar"
      className="relative z-[1100] grid min-h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b bg-card px-2 text-foreground min-[600px]:min-h-16 min-[600px]:px-4"
    >
      <div className="flex min-w-0 items-center gap-2">
        <MapMenu
          unread={unread}
          onOpenWhatsNew={onOpenWhatsNew}
          isResizing={isResizing}
          setIsResizing={setIsResizing}
        />
        <h1
          title="Name of this map"
          className="m-0 truncate text-base font-medium max-[599px]:sr-only"
        >
          {name || 'Hexoscape Map Editor'}
        </h1>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout */}
      <div
        role="group"
        aria-label="Map view"
        className="flex rounded-lg border bg-background p-0.5"
      >
        {views.map(({ mode, label, name }) => (
          <Button
            key={mode}
            aria-label={name}
            title={name}
            aria-pressed={active === mode}
            className="min-h-10 min-w-11 rounded-md px-3 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            onClick={() => {
              if (active === mode) return
              if (mode === 'pdf') togglePdf(true)
              else toggle2D(mode === '2d')
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="flex items-center justify-end">
        <IconButton
          ref={settingsRef}
          aria-controls="editor-settings"
          aria-expanded={settingsOpen}
          aria-label="Settings"
          title="Settings"
          onClick={onSettings}
        >
          <MdSettings />
        </IconButton>
        {canFullscreen && (
          <IconButton
            className="size-11 min-h-11 min-w-11"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <MdFullscreenExit /> : <MdFullscreen />}
          </IconButton>
        )}
      </div>
    </header>
  )
}
