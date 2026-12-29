import { Button } from '@/components/ui/button'

export const HEX_DIRECTION_BUTTONS = [
  { direction: 4, name: 'north-west', glyph: '↖', column: 2, offset: -0.75 },
  { direction: 5, name: 'north-east', glyph: '↗', column: 3, offset: -0.75 },
  { direction: 3, name: 'west', glyph: '←', column: 1, offset: 0 },
  { direction: 0, name: 'east', glyph: '→', column: 4, offset: 0 },
  { direction: 2, name: 'south-west', glyph: '↙', column: 2, offset: 0.75 },
  { direction: 1, name: 'south-east', glyph: '↘', column: 3, offset: 0.75 },
] as const

export function HexDirectionPad({
  label,
  onMove,
  onPreviewMove,
  onClearPreview,
  disabledDirections,
  isRing = false,
  isSmall = false,
  compactPhone = false,
  onHoldStart,
  onHoldEnd,
}: {
  label: string
  onMove: (direction: number) => void
  onPreviewMove: (direction: number) => void
  onClearPreview: () => void
  disabledDirections?: readonly number[]
  /** Big round buttons in a circle, for thumbs. */
  isRing?: boolean
  /** The same circle for a mouse, in the selected piece panel. */
  isSmall?: boolean
  compactPhone?: boolean
  onHoldStart?: (direction: number) => void
  onHoldEnd?: () => void
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout
    <div
      role="group"
      aria-label={label}
      className={
        isRing
          ? `hex-direction-ring${isSmall ? ' hex-direction-ring--small' : ''}`
          : compactPhone
            ? 'hex-direction-pad--phone'
            : 'grid w-max grid-cols-[repeat(4,48px)] grid-rows-[48px] gap-x-0.5 py-6'
      }
      // Set by FollowCameraTurn, where the pad follows the camera.
      style={
        compactPhone
          ? undefined
          : { transform: 'rotate(var(--camera-turn, 0rad))' }
      }
    >
      {HEX_DIRECTION_BUTTONS.map(
        ({ direction, name, glyph, column, offset }) => {
          const buttonLabel = `${label} 1 hex ${name}`
          return (
            <Button
              key={direction}
              aria-label={buttonLabel}
              title={buttonLabel}
              // holding one repeats the step
              data-no-touch-tip={onHoldStart ? '' : undefined}
              disabled={disabledDirections?.includes(direction)}
              onClick={(event) => {
                // A press already moved it; this is for the keyboard.
                if (!onHoldStart || event.detail === 0) onMove(direction)
              }}
              onMouseEnter={() => onPreviewMove(direction)}
              onMouseLeave={onClearPreview}
              onFocus={() => onPreviewMove(direction)}
              onBlur={onClearPreview}
              onPointerDown={(event) => {
                if (!onHoldStart) return
                event.preventDefault()
                event.currentTarget.setPointerCapture(event.pointerId)
                onHoldStart(direction)
              }}
              onPointerUp={() => onHoldEnd?.()}
              onPointerCancel={() => onHoldEnd?.()}
              onLostPointerCapture={() => onHoldEnd?.()}
              className={
                isRing
                  ? undefined
                  : 'row-start-1 h-12 min-h-12 min-w-[48px] p-0 text-lg leading-none'
              }
              style={
                isRing
                  ? // Directions run clockwise from east, 60 degrees apart.
                    {
                      transform: `rotate(${direction * 60}deg) translateX(var(--ring-radius)) rotate(${direction * -60}deg)`,
                    }
                  : compactPhone
                    ? undefined
                    : {
                        gridColumn: column,
                        transform: `translateY(${offset * 100}%)`,
                      }
              }
            >
              {glyph}
            </Button>
          )
        },
      )}
    </div>
  )
}
