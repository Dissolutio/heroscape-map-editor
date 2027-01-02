import { useEffect, useMemo, useRef, useState } from 'react'
import {
  MdAdd,
  MdRemove,
  MdFitScreen,
  MdFullscreen,
  MdFullscreenExit,
} from 'react-icons/md'
import { IconButton } from '../components/ui/button'
import { cubeToPixel } from '../utils/hex-utils'
import {
  virtualscapeTileColors,
  terrainCapColors,
} from '../world/maphex/hexColors'
import type { Report } from './report'

import { MovementLayer, RouteLines, type MovementView } from './MovementPanel'
import type { Route } from './movement'
import type { ThreatView } from './ThreatPanel'
import { ThreatLegend, ThreatLayer, type PickMode } from './ThreatLayer'

const home = { scale: 1, x: 0, y: 0 }
const tile = 'M0 -1 .866 -.5 .866 .5 0 1 -.866 .5 -.866 -.5Z'

function geometry(report: Report) {
  const markers = report.zones.flatMap((zone) =>
    zone.starts.map((piece) => ({
      piece,
      label: zone.name.replace('Player ', ''),
      zone: zone.id,
      name: zone.name,
    })),
  )
  for (const glyph of report.glyphs) markers.push({ ...glyph, zone: '' })
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  function position(p: Parameters<typeof cubeToPixel>[0]) {
    const { x, y } = cubeToPixel(p)
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
    return { x, y }
  }
  const tiles = report.tiles.map((h) => {
    const { x, y } = position(h)
    return (
      <path
        key={h.id}
        d={tile}
        transform={`translate(${x} ${y})`}
        fill={
          terrainCapColors[h.terrain] ??
          virtualscapeTileColors[h.terrain] ??
          '#899493'
        }
      />
    )
  })
  // Fan coincident symbols across the cell so each placement remains selectable.
  const stacks = new Map<string, typeof markers>()
  for (const m of markers) {
    const { q, r } = m.piece.pieceCoords
    const key = `${q},${r}`
    const stack = stacks.get(key) ?? []
    stack.push(m)
    stacks.set(key, stack)
  }
  const points = [...stacks.values()].flatMap((stack) => {
    const { x, y } = position(stack[0].piece.pieceCoords)
    return stack.map((m, i) => ({
      ...m,
      x: x + 1.6 * ((i + 0.5) / stack.length - 0.5),
      y,
      size: 1 / stack.length,
    }))
  })
  return {
    tiles,
    points,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    w: maxX - minX + 3,
    h: maxY - minY + 3,
  }
}

type Props = {
  movement?: MovementView
  routes: Route[]
  threatView?: ThreatView
  report: Report
  highlighted: Set<string>
  select: (uid: string, zone: string) => void
  expanded: boolean
  expand: () => void
  caption: string
}
export function AnalysisMap({
  movement,
  routes,
  threatView,
  report,
  highlighted,
  select,
  expanded,
  expand,
  caption,
}: Props) {
  const { tiles, points, cx, cy, w, h } = useMemo(
    () => geometry(report),
    [report],
  )
  const [mode, setMode] = useState<PickMode>('target')
  // Changing a profile control (including Show worst attack) ends a pending pick.
  const threatResult = threatView?.result
  useEffect(() => {
    if (threatResult) setMode('target')
  }, [threatResult])
  const [view, setView] = useState(home)
  const drag = useRef<{
    x: number
    y: number
    start: typeof home
    moved: boolean
  } | null>(null)
  function zoom(factor: number) {
    setView((v) => ({
      ...v,
      scale: Math.min(32, Math.max(1, v.scale * factor)),
    }))
  }
  const width = w / view.scale,
    height = h / view.scale
  if (!tiles.length && !points.length)
    return <p className="m-auto p-6">Place terrain to preview the map.</p>
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-1">
        <span className="mr-auto text-sm font-semibold">Map preview</span>
        <IconButton aria-label="Zoom out" onClick={() => zoom(1 / 1.5)}>
          <MdRemove />
        </IconButton>
        <IconButton aria-label="Zoom in" onClick={() => zoom(1.5)}>
          <MdAdd />
        </IconButton>
        <IconButton aria-label="Fit map" onClick={() => setView(home)}>
          <MdFitScreen />
        </IconButton>
        <IconButton
          aria-label={expanded ? 'Restore report' : 'Expand map'}
          onClick={expand}
        >
          {expanded ? <MdFullscreenExit /> : <MdFullscreen />}
        </IconButton>
      </div>
      {threatView && (
        <p className="text-xs">
          {threatView.settings.sight ? (
            <>
              <strong>
                {threatView.sight?.pending
                  ? 'Sight check running'
                  : 'Line of sight estimated'}
              </strong>{' '}
              ·{' '}
              {threatView.sight?.pending
                ? 'The map shows range-only results until the check completes.'
                : 'Uses generic figures and simplified obstacle shapes.'}{' '}
              {threatView.settings.terrain
                ? 'Terrain movement enabled.'
                : 'Movement is range-only.'}{' '}
              Engagement and exact hit zones are not modeled.
            </>
          ) : threatView.settings.terrain ? (
            <>
              <strong>Terrain movement</strong> · Ignores edge barriers,
              engagement, base fit and line of sight.
            </>
          ) : (
            <>
              <strong>Range only</strong> · Ignores paths, height, obstacles,
              engagement, base fit and line of sight.
            </>
          )}
        </p>
      )}
      {/* biome-ignore lint/a11y/useSemanticElements: A fieldset cannot provide an SVG viewport. */}
      <svg
        aria-label="Analysis map"
        role="group"
        className="min-h-0 w-full flex-1 touch-none select-none rounded-lg border border-border bg-muted/50 cursor-grab active:cursor-grabbing"
        viewBox={[
          cx + view.x - width / 2,
          cy + view.y - height / 2,
          width,
          height,
        ].join(' ')}
        onWheel={(e) => zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
        onPointerDown={(e) => {
          if (!e.isPrimary) return
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            start: view,
            moved: false,
          }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !e.isPrimary || !e.buttons) return
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y
          if (!d.moved && Math.hypot(dx, dy) < 5) return
          d.moved = true
          e.currentTarget.setPointerCapture(e.pointerId)
          const scale = e.currentTarget.getScreenCTM()?.a ?? 1
          setView({
            ...d.start,
            x: d.start.x - dx / scale,
            y: d.start.y - dy / scale,
          })
        }}
      >
        <g stroke="white" strokeWidth=".04" opacity=".65">
          {tiles}
        </g>
        {movement ? (
          <MovementLayer
            view={movement}
            dragged={() => !!drag.current?.moved}
          />
        ) : threatView ? (
          <ThreatLayer
            view={threatView}
            mode={mode}
            dragged={() => !!drag.current?.moved}
          />
        ) : (
          points.map(({ piece, label, zone, name, x, y, size }) => {
            const active = highlighted.has(piece.uid)
            const title =
              (zone ? name : `Glyph ${label} · ${name}`) +
              ' at ' +
              piece.pieceCoords.q +
              ', ' +
              piece.pieceCoords.r +
              ' · level ' +
              piece.altitude
            return (
              // biome-ignore lint/a11y/useSemanticElements: HTML buttons cannot be placed inside SVG.
              <g
                key={piece.uid}
                role="button"
                aria-label={title}
                aria-pressed={active}
                tabIndex={0}
                transform={`translate(${x} ${y}) scale(${size})`}
                className="cursor-pointer outline-offset-2 hover:brightness-125"
                opacity={highlighted.size && !active ? 0.48 : 1}
                onClick={(e) => {
                  if (!e.detail || !drag.current?.moved) select(piece.uid, zone)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    select(piece.uid, zone)
                  }
                }}
              >
                <title>{title}</title>
                {active && (
                  <circle
                    r=".88"
                    fill="white"
                    stroke="#122437"
                    strokeWidth=".11"
                  />
                )}
                {zone ? (
                  <circle
                    r=".61"
                    fill={virtualscapeTileColors[zone]}
                    stroke="#182333"
                    strokeWidth=".09"
                  />
                ) : (
                  <path
                    d={tile}
                    transform="scale(.78)"
                    fill="#20283b"
                    stroke="#ffd264"
                    strokeWidth=".13"
                  />
                )}
                <text
                  textAnchor="middle"
                  y=".25"
                  fill={zone ? 'white' : '#ffe38a'}
                  stroke="#131c2e"
                  strokeWidth=".13"
                  paintOrder="stroke"
                  fontSize={label.length > 1 ? '.59' : '.8'}
                  fontWeight="bold"
                >
                  {label}
                </text>
              </g>
            )
          })
        )}
        <RouteLines routes={routes} />
      </svg>
      {threatView ? (
        <ThreatLegend view={threatView} mode={mode} setMode={setMode} />
      ) : (
        <p className="min-h-10 text-sm" aria-live="polite">
          {movement
            ? movement.destination
              ? movement.paths?.has(movement.destination)
                ? 'Route in yellow. Solid and dashed lines alternate each turn.'
                : 'Unreachable with this profile.'
              : movement.origin
                ? 'Select a destination. Numbers show arrival turns. × means unreachable.'
                : 'Pick a starting space.'
            : caption}
        </p>
      )}
    </div>
  )
}
