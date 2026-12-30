import { Button, IconButton } from '@/components/ui/button'
import { MdFullscreen, MdFullscreenExit, MdSettings } from 'react-icons/md'
import { getViewMode } from '../controls/viewMode'
import { useBackButton } from '../hooks/useBackButton'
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
  rail,
}: {
  unread: number
  onOpenWhatsNew: () => void
  onSettings: () => void
  settingsOpen: boolean
  settingsRef: React.RefObject<HTMLButtonElement>
  isResizing: boolean
  setIsResizing: (value: boolean) => void
  /** A phone held sideways: the bar is a rail at the left, with these in it. */
  rail?: React.ReactNode
}) {
  const name = useBoundStore((s) => s.hexMap.name)
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const isPdfOpen = useBoundStore((s) => s.isPdfOpen)
  const setCameraMode = useBoundStore((s) => s.setCameraMode)
  const toggleIsCameraDisabled = useBoundStore((s) => s.toggleIsCameraDisabled)
  const togglePdf = useBoundStore((s) => s.toggleIsPdfOpen)
  const active = getViewMode(cameraMode, isPdfOpen)
  useBackButton(isPdfOpen, () => togglePdf(false))
  const { isFullscreen, toggleFullscreen } = useFullscreen()
  const canFullscreen =
    isDesktop ||
    typeof document.documentElement.requestFullscreen === 'function'
  const menu = (
    <MapMenu
      unread={unread}
      onOpenWhatsNew={onOpenWhatsNew}
      isResizing={isResizing}
      setIsResizing={setIsResizing}
    />
  )
  const viewSwitch = (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout
    <div
      role="group"
      aria-label="Map view"
      className="flex h-8 items-center rounded-lg border bg-background p-0.5"
    >
      {views.map(({ mode, label, name }) => (
        <Button
          key={mode}
          aria-label={name}
          title={name}
          aria-pressed={active === mode}
          className="relative z-10 min-h-11 min-w-11 rounded-md px-3 before:absolute before:inset-x-0 before:inset-y-2.5 before:-z-10 before:rounded-md before:content-[''] aria-pressed:before:bg-primary aria-pressed:text-primary-foreground"
          onClick={() => {
            if (active === mode) {
              return
            }
            if (mode === 'pdf') togglePdf(true)
            else {
              if (mode === '3d') toggleIsCameraDisabled(false)
              setCameraMode(mode === '2d' ? 'birdsEye' : 'free')
            }
          }}
        >
          {label}
        </Button>
      ))}
    </div>
  )
  const settings = (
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
  )
  const fullscreen = canFullscreen && (
    <IconButton
      className="land-fullscreen size-11 min-h-11 min-w-11"
      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
      title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
      onClick={toggleFullscreen}
    >
      {isFullscreen ? <MdFullscreenExit /> : <MdFullscreen />}
    </IconButton>
  )
  if (rail) {
    return (
      <header data-slot="app-bar" className="land-rail">
        {menu}
        {rail}
        {settings}
        <div className="land-views">{viewSwitch}</div>
        {fullscreen}
      </header>
    )
  }
  return (
    <header
      data-slot="app-bar"
      className="relative z-[1100] grid min-h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b bg-card px-2 text-foreground min-[600px]:min-h-16 min-[600px]:px-4"
    >
      <div className="flex min-w-0 items-center gap-2">
        {menu}
        <h1
          title="Name of this map"
          className="m-0 truncate text-base font-medium max-[599px]:sr-only"
        >
          {name || 'Hexoscape Map Editor'}
        </h1>
      </div>
      {viewSwitch}
      <div className="flex items-center justify-end">
        {settings}
        {fullscreen}
      </div>
    </header>
  )
}
