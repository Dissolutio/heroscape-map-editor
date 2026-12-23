import { Button } from '@/components/ui/button'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useConvertMapShape } from '../hooks/useConvertMapShape'
import useBoundStore from '../store/store'
import type { MapShape } from '../data/convertMapShape'

const shapeLabels: Record<MapShape, string> = {
  infinite: 'Infinite',
  rectangle: 'Rectangle',
  hexagon: 'Hexagon',
}

const conversionLabels: Record<MapShape, string> = {
  infinite: 'Convert to infinite',
  rectangle: 'Convert to rectangle map',
  hexagon: 'Convert to hexagon map',
}

export function MapShapeControls() {
  const shape = useBoundStore((state) => state.hexMap.shape)
  const convertMap = useConvertMapShape()
  const targets: MapShape[] =
    shape === 'infinite'
      ? ['rectangle', 'hexagon']
      : shape === 'rectangle'
        ? ['hexagon', 'infinite']
        : ['rectangle', 'infinite']
  const shapeLabel =
    shape === 'infinite'
      ? 'Infinite'
      : shape === 'hexagon'
        ? 'Hexagon'
        : 'Rectangle'

  return (
    <section
      aria-label="Map shape"
      className="flex flex-wrap items-center gap-2 px-2 py-1"
    >
      <p className="shrink-0 text-sm">
        Shape: <span className="font-medium">{shapeLabel}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {targets.map((target) => {
          const button = (
            <Button
              key={target}
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              aria-label={conversionLabels[target]}
              onClick={() => convertMap(target)}
            >
              {shapeLabels[target]}
            </Button>
          )
          return target !== 'infinite' && shape !== 'infinite' ? (
            <SimpleTooltip
              key={target}
              describeChild
              title="Changes only the empty table under your map. Pieces stay where they are."
            >
              {button}
            </SimpleTooltip>
          ) : (
            button
          )
        })}
      </div>
    </section>
  )
}
