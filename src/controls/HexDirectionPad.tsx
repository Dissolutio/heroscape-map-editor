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
  cameraRotation = 0,
  onHoldStart,
  onHoldEnd,
}: {
  label: string
  onMove: (direction: number) => void
  onPreviewMove: (direction: number) => void
  onClearPreview: () => void
  disabledDirections?: readonly number[]
  cameraRotation?: number
  onHoldStart?: (direction: number) => void
  onHoldEnd?: () => void
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout
    <div
      role="group"
      aria-label={label}
      className="grid w-max grid-cols-[repeat(4,48px)] grid-rows-[48px] gap-x-0.5 py-6"
      style={{ transform: `rotate(${cameraRotation}rad)` }}
    >
      {HEX_DIRECTION_BUTTONS.map(
        ({ direction, name, glyph, column, offset }) => {
          const buttonLabel = `${label} 1 hex ${name}`
          return (
            <Button
              key={direction}
              aria-label={buttonLabel}
              title={buttonLabel}
              disabled={disabledDirections?.includes(direction)}
              onClick={() => onMove(direction)}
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
              className="row-start-1 h-12 min-h-12 min-w-[48px] p-0 text-lg leading-none"
              style={{
                gridColumn: column,
                transform: `translateY(${offset * 100}%)`,
              }}
            >
              {glyph}
            </Button>
          )
        },
      )}
    </div>
  )
}
